const { Plugin, ItemView, Modal, Notice, setIcon } = require("obsidian");
const TYPE = "dolce-calendar",
  DIR = "Dolce Events",
  N = 77,
  MID = 35;
const pad = (n) => String(n).padStart(2, "0");
const key = (d) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
const at = (s) => new Date(s + "T12:00:00");
const day = (d, n) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const time = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(3);
const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const colors = ["松綠", "靛藍", "杏橙", "玫瑰"];
const title = (e) => time(e.a) + " – " + time(e.b) + "  " + e.t;
function btn(el, label, fn, icon) {
  const b = el.createEl("button", {
    text: icon ? "" : label,
    attr: { "aria-label": label, title: label, type: "button" },
  });
  if (icon) setIcon(b, icon);
  b.onclick = fn;
  return b;
}
// 只讀取專用資料夾中有固定識別行的事件，保留其餘筆記內容
function line(e) {
  return (
    "Dolce: " + e.d + " " + time(e.a) + "-" + time(e.b) + " " + e.c + " " + e.t
  );
}
function parse(text, file) {
  const m =
    /^Dolce: (\d{4}-\d\d-\d\d) (\d\d:[0-5]\d)-(\d\d:[0-5]\d) ([0-3]) ([^\r\n]+)(?=\r?\n|$)/.exec(
      text,
    );
  if (!m) return;
  const e = {
    file,
    d: m[1],
    a: mins(m[2]),
    b: mins(m[3]),
    c: +m[4],
    t: m[5],
    raw: m[0],
  };
  if (key(at(e.d)) === e.d && e.a < e.b && e.b <= 1440) return e;
}
const { requestUrl, MarkdownRenderChild } = require("obsidian");
const base = "https://www.googleapis.com/calendar/v3";
const primary = () => ({
  id: "primary",
  name: "主日曆",
  color: "#6654df",
  enabled: true,
});
function remote(x) {
  if (x.status === "cancelled" || (x.eventType && x.eventType !== "default"))
    return;
  const allDay = !!x.start?.date;
  if (allDay ? !x.end?.date : !x.start?.dateTime || !x.end?.dateTime) return;
  const start = allDay ? at(x.start.date) : new Date(x.start.dateTime);
  const finish = allDay ? at(x.end.date) : new Date(x.end.dateTime);
  if (!(finish > start)) return;
  const d = key(start),
    a = allDay ? 0 : start.getHours() * 60 + start.getMinutes();
  // Google 的全天結束日為不含當日，編輯器則顯示最後一天。
  const b = allDay
    ? 1440
    : finish.getHours() * 60 + finish.getMinutes() || 1440;
  const last = key(b === 1440 ? day(finish, -1) : finish);
  const locked = !!(
    x.recurringEventId ||
    x.recurrence ||
    x.attendees?.length ||
    x.attendeesOmitted ||
    x.locked ||
    x.organizer?.self === false ||
    start.getSeconds() ||
    finish.getSeconds() ||
    start.getMilliseconds() ||
    finish.getMilliseconds() ||
    start.getTimezoneOffset() !== finish.getTimezoneOffset() ||
    (last === d && b <= a)
  );
  return {
    id: x.id,
    etag: x.etag,
    d,
    a,
    b,
    last: last === d ? undefined : last,
    allDay,
    t: x.summary || "無標題",
    c: 1,
    google: true,
    locked,
  };
}
const OFFICIAL = {
  client_id:
    "397155376529-83fjcmef51htl71hdv3b22c7chr17vko.apps.googleusercontent.com",
  endpoint: "https://dolce-calendar-auth.norason-dolce.workers.dev/token",
};
const KEY = "dolce-calendar-google-oauth";
function valid(data) {
  return (
    typeof data?.client_id === "string" &&
    /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(data.client_id) &&
    typeof data.client_secret === "string" &&
    /^[a-zA-Z0-9_-]+$/.test(data.client_secret)
  );
}
class GoogleSettings extends require("obsidian").PluginSettingTab {
  display() {
    this.refresh = () => {
      this.containerEl.empty();
      this.containerEl.createEl("h2", { text: "Google Calendar" });
      this.cloud.form(this.containerEl.createDiv());
      this.containerEl.createEl("a", {
        text: "☕ 請我喝杯咖啡",
        attr: {
          href: "https://portaly.cc/norason/support",
          target: "_blank",
          rel: "noopener noreferrer",
        },
      });
    };
    this.refresh();
  }
  hide() {
    this.refresh = null;
    this.containerEl.empty();
  }
}
class Cloud {
  constructor(plugin) {
    this.plugin = plugin;
    this.local = { name: "本機 Markdown", enabled: true, local: true };
    this.restoreChoice(this.local);
    this.items = [];
    this.calendars = [primary()];
    this.views = new Set();
    this.status = "連接 Google";
  }
  // 本機只保存顯示選擇，不寫入帳號、日曆名稱或授權資料。
  prefKey(cal) {
    if (cal.local) return "dolce-calendar-local";
    const owner = this.session?.account;
    if (!owner && this.session?.multi) return null;
    const id = JSON.stringify([owner || "primary-only", cal.id]);
    return (
      "dolce-calendar-" +
      require("crypto").createHash("sha256").update(id).digest("hex")
    );
  }
  restoreChoice(cal) {
    cal.originalColor = cal.color;
    const k = this.prefKey(cal);
    if (!k) return;
    try {
      const pref = this.plugin.app?.loadLocalStorage(k);
      if (typeof pref?.enabled === "boolean") cal.enabled = pref.enabled;
      if (!cal.local && /^#[0-9a-f]{6}$/i.test(pref?.color))
        cal.color = pref.color;
    } catch {}
  }
  saveChoice(cal) {
    const k = this.prefKey(cal);
    if (!k) return;
    try {
      this.plugin.app?.saveLocalStorage(k, {
        enabled: cal.enabled,
        color: cal.color === cal.originalColor ? null : cal.color,
      });
    } catch {
      new Notice("無法儲存日曆偏好，變更僅本次有效。");
    }
  }
  updateChoices() {
    for (const v of this.views) {
      if (v.sources && !v.side.hidden) this.choices(v.sources);
      if ((v.cols || v.monthMode) && !v.dragging) v.paint();
    }
    this.render();
  }
  change(cal, enabled, color) {
    if (cal !== this.local && !this.calendars.includes(cal)) return;
    const changed = enabled !== cal.enabled;
    cal.enabled = enabled;
    if (color && /^#[0-9a-f]{6}$/i.test(color)) cal.color = color;
    this.saveChoice(cal);
    if (!cal.local) {
      this.items = this.items.filter((e) => e.calendar !== cal.id || enabled);
      for (const e of this.items) if (e.calendar === cal.id) e.hue = cal.color;
    }
    this.updateChoices();
    if (changed && !cal.local) {
      this.show("Google · 更新中");
      this.pull();
    }
  }
  choices(el) {
    el.empty();
    const head = el.createDiv("dp-head");
    head.createEl("strong", { text: "我的日曆" });
    if (this.session)
      btn(
        head,
        "刷新日曆清單",
        () => {
          this.session.loaded = false;
          this.pull();
        },
        "refresh-cw",
      );
    const rowFor = (cal) => {
      const row = el.createDiv("dp-calendar");
      const label = row.createEl("label");
      const check = label.createEl("input", {
        attr: { type: "checkbox", "aria-label": cal.name },
      });
      check.checked = cal.enabled;
      check.onchange = () => this.change(cal, check.checked);
      const name = label.createSpan({ text: cal.name });
      name.title = cal.name;
      if (cal.readOnly) row.createEl("small", { text: "唯讀" });
      if (cal.local) return;
      const color = row.createEl("input", {
        attr: {
          type: "color",
          "aria-label": cal.name + " 顏色",
          title: "變更本機顯示顏色",
        },
      });
      color.value = cal.color;
      color.onchange = () => this.change(cal, cal.enabled, color.value);
      if (cal.color !== cal.originalColor)
        btn(
          row,
          "還原 " + cal.name + " 顏色",
          () => this.change(cal, cal.enabled, cal.originalColor),
          "rotate-ccw",
        );
    };
    rowFor(this.local);
    if (!this.session) {
      btn(el, "連接 Google", () => this.dialog()).addClass("dp-connect");
      return;
    }
    for (const cal of this.calendars.filter((c) => !c.readOnly)) rowFor(cal);
    const shared = this.calendars.filter((c) => c.readOnly);
    if (shared.length) el.createEl("strong", { text: "共用與訂閱" });
    shared.forEach(rowFor);
    if (!this.session.shared)
      el.createEl("small", {
        text: "要讀取共用日曆，請在設定中重新連線並勾選共用與訂閱。",
      });
    if (!this.local.enabled && !this.calendars.some((c) => c.enabled))
      el.createEl("small", { text: "所有日曆已隱藏，勾選即可顯示。" });
  }
  show(msg) {
    const changed = this.status !== msg;
    this.status = msg;
    if (changed) this.render();
    for (const v of this.views) {
      v.cloudBtn.textContent = msg;
      if ((v.cols || v.monthMode) && !v.dragging) v.paint();
    }
  }
  clear() {
    this.failure = "";
    this.pending = null;
    this.server?.close();
    this.server = null;
    this.session = null;
    this.items = [];
    this.calendars = [primary()];
    this.show("連接 Google");
    this.updateChoices();
  }
  restore() {
    try {
      const raw = this.plugin.app.secretStorage?.getSecret(KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (
        !(data.managed
          ? OFFICIAL && data.client_id === OFFICIAL.client_id
          : valid(data)) ||
        !data.refresh
      )
        throw Error();
      this.session = { ...data, remember: true, until: 0 };
      this.show("Google · 連線中");
      this.pull();
    } catch {
      new Notice("無法還原 Google 連線，請在 Dolce Calendar 設定重新授權");
    }
  }
  disconnect() {
    try {
      const store = this.plugin.app.secretStorage;
      if (store?.getSecret(KEY)) store.setSecret(KEY, "");
      if (store?.getSecret(KEY)) throw Error();
    } catch {
      new Notice("無法清除授權，請在 Obsidian 秘密儲存空間中移除 " + KEY, 9000);
    }
    this.clear();
    this.render();
  }
  render() {
    this.tab?.refresh?.();
    this.modalRefresh?.();
  }
  dialog() {
    const m = new Modal(this.plugin.app);
    m.setTitle("Google Calendar");
    this.modalRefresh = () => this.form(m.contentEl);
    m.onClose = () => {
      this.modalRefresh = null;
      m.contentEl.empty();
    };
    m.open();
    this.modalRefresh();
  }
  form(r) {
    r.empty();
    r.addClass("dc-auth");
    if (this.failure)
      r.createEl("p", { text: this.failure, attr: { role: "alert" } });
    if (this.session) {
      r.createEl("p", {
        text:
          this.status +
          " · 已載入 " +
          this.items.length +
          " 筆 · 所選日曆每分鐘更新。Google 行程變更會直接寫回。",
      });
      r.createEl("p", {
        text: this.session.remember ? "已記住此裝置的連線" : "僅本次使用",
      });
      this.choices(r.createDiv("dp-sources"));
      btn(r, "立即同步", () => this.pull());
      btn(r, "中斷並清除連線", () => this.disconnect());
      return;
    }
    if (this.server || this.pending) {
      r.createEl("p", {
        text: "請在瀏覽器完成 Google 授權，再回到 Obsidian。",
      });
      btn(r, "取消連線", () => {
        this.clear();
        this.render();
      });
      return;
    }
    const multi = r
      .createEl("label", {
        text: "多日曆 · 讀取日曆清單並選擇自己的日曆",
      })
      .createEl("input", { attr: { type: "checkbox" } });
    const shared = r
      .createEl("label", {
        text: "共用與訂閱 · 額外授權唯讀存取所有可見日曆的行程",
      })
      .createEl("input", { attr: { type: "checkbox" } });
    shared.onchange = () => {
      if (shared.checked) multi.checked = true;
    };
    multi.onchange = () => {
      if (!multi.checked) shared.checked = false;
    };
    if (OFFICIAL) {
      r.createEl("p", {
        text: "在瀏覽器選擇帳號並授權主日曆。Dolce 授權服務會代為交換及更新權杖，行程直接與 Google 同步。",
      });
      const keep = r
        .createEl("label", { text: "使用 Obsidian Secret Storage 記住連線" })
        .createEl("input", { attr: { type: "checkbox" } });
      keep.checked = !!this.plugin.app.secretStorage;
      keep.disabled = !keep.checked;
      const help = r.createEl("p", { attr: { role: "status" } });
      r.createEl("p", { text: "共用登入目前限 Google 測試名單。其他使用者可使用進階設定自備 OAuth，或只用本機行事曆。" });
      r.createEl("a", { text: "隱私與資料使用說明", href: "https://github.com/NORASON666/dolce-calendar/blob/main/PRIVACY.md" });
      const start = btn(r, "連接 Google 日曆", async () => {
        start.disabled = true;
        help.textContent = "正在確認授權服務狀態…";
        let timer;
        try {
          const response = await Promise.race([
            requestUrl({
              url: new URL("/health", OFFICIAL.endpoint).href,
              throw: false,
            }),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(Error()), 8000);
            }),
          ]);
          if (!start.isConnected || this.pending || this.server || this.session)
            return;
          if (response.status !== 204) {
            help.textContent =
              "Dolce 授權服務尚未就緒。請稍後重試，或展開進階設定使用自己的 OAuth 憑證。";
            return;
          }
          this.connect(
            {
              client_id: OFFICIAL.client_id,
              managed: true,
              multi: multi.checked,
              shared: shared.checked,
            },
            keep.checked,
          );
        } catch {
          help.textContent = "無法連到授權服務，請檢查網路後重試。";
        } finally {
          clearTimeout(timer);
          start.disabled = false;
        }
      });
      start.addClass("mod-cta");
      r = r.createEl("details");
      r.createEl("summary", { text: "進階 · 自備 OAuth 用戶端" });
    }
    r.createEl("p", {
      text: "使用 Google 桌面應用程式的 OAuth 憑證。請勿輸入 Gmail 密碼。",
    });
    const guide = r.createEl("details");
    guide.createEl("summary", { text: "第一次使用？取得憑證" });
    for (const [label, url] of [
      [
        "1 · 選擇專案，啟用 Calendar API",
        "https://console.cloud.google.com/apis/library/calendar-json.googleapis.com",
      ],
      [
        "2 · 設定同意畫面，測試模式加入自己的帳號",
        "https://console.cloud.google.com/auth/audience",
      ],
      [
        "3 · 建立「桌面應用程式」用戶端",
        "https://console.cloud.google.com/auth/clients",
      ],
    ])
      guide.createEl("a", {
        text: label,
        attr: { href: url, target: "_blank", rel: "noopener noreferrer" },
      });
    const field = (text, type) =>
      r.createEl("label", { text }).createEl("input", {
        attr: { type, autocomplete: "off", spellcheck: "false" },
      });
    const id = field("Client ID", "text"),
      secret = field("Client Secret", "password");
    const file = field("或匯入桌面版 JSON 自動填寫", "file");
    file.accept = ".json";
    const remember = field("記住此裝置的連線", "checkbox");
    remember.disabled = !this.plugin.app.secretStorage;
    r.createEl("small", {
      text: remember.disabled
        ? "更新至 Obsidian 1.11.4 以上可記住連線。"
        : "勾選後以 Obsidian Secret Storage 儲存用戶端憑證及更新權杖。同一儲存庫的其他外掛也可能讀取。",
    });
    const error = r.createEl("p", { attr: { role: "alert" } });
    function fill(text) {
      try {
        const data = JSON.parse(text).installed;
        if (!valid(data)) throw Error();
        id.value = data.client_id;
        secret.value = data.client_secret;
        error.empty();
      } catch {
        id.value = secret.value = "";
        error.textContent = "請使用桌面版 OAuth JSON。";
      }
    }
    id.onpaste = (e) => {
      const text = e.clipboardData.getData("text").trim();
      if (text.startsWith("{")) {
        e.preventDefault();
        fill(text);
      }
    };
    file.onchange = async () => {
      try {
        if (file.files[0]) fill(await file.files[0].text());
      } catch {
        error.textContent = "讀取失敗，請改用貼上。";
      } finally {
        file.value = "";
      }
    };
    btn(r, "使用 Google 帳號授權", () => {
      const data = {
        client_id: id.value.trim(),
        client_secret: secret.value.trim(),
      };
      if (!valid(data)) {
        error.textContent =
          "請確認 Client ID 和 Client Secret，或匯入桌面版 JSON。";
        return;
      }
      id.value = secret.value = "";
      this.connect(
        { ...data, multi: multi.checked, shared: shared.checked },
        remember.checked,
      );
    }).addClass("mod-cta");
  }
  connect(
    {
      client_id,
      client_secret,
      managed = false,
      multi = false,
      shared = false,
    },
    remember = false,
  ) {
    this.clear();
    const crypto = require("crypto"),
      random = () => crypto.randomBytes(32).toString("base64url"),
      state = random(),
      verifier = random();
    const server = (this.server = require("http").createServer(
      async (req, res) => {
        if (req.method !== "GET" || !req.url?.startsWith("/?")) {
          res.writeHead(400);
          res.end("Invalid callback.");
          return;
        }
        const url = new URL("http://127.0.0.1" + req.url);
        if (
          server === this.server &&
          url.searchParams.get("state") === state &&
          url.searchParams.has("error")
        ) {
          res.end("Authorization cancelled.");
          this.clear();
          this.render();
          new Notice("Google 授權已取消");
          return;
        }
        if (
          url.searchParams.get("state") !== state ||
          !url.searchParams.get("code") ||
          server !== this.server
        ) {
          res.writeHead(400);
          res.end();
          return;
        }
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        server.close();
        this.server = null;
        const s = (this.pending = {
          client_id,
          client_secret,
          remember,
          managed,
          multi,
          shared,
        });
        try {
          await this.token(s, {
            grant_type: "authorization_code",
            code: url.searchParams.get("code"),
            redirect_uri,
            code_verifier: verifier,
          });
          if (this.pending !== s) {
            res.end("本次授權已取消。");
            return;
          }
          this.pending = null;
          this.session = s;
          if (remember) {
            try {
              if (!s.refresh) throw Error();
              this.plugin.app.secretStorage.setSecret(
                KEY,
                JSON.stringify({
                  client_id,
                  client_secret,
                  managed,
                  multi,
                  shared,
                  refresh: s.refresh,
                }),
              );
            } catch {
              s.remember = false;
              new Notice("連線僅限本次，無法記住授權");
            }
          }
          this.show("Google · 連線中");
          res.end("Google 授權成功。請回到 Obsidian 確認主日曆同步狀態。");
          this.pull();
        } catch (err) {
          const reason =
            err.message === "401"
              ? "Google 拒絕應用程式憑證（invalid_client）。請聯絡維護者或使用進階設定。"
              : err.message === "422"
                ? "授權碼已失效，請重新連線。"
                : "未完成授權，請回到 Obsidian 重試。";
          res.end(reason);
          if (this.pending === s) {
            this.clear();
            this.failure = reason;
            this.show("Google · 未連線");
            this.render();
            new Notice(reason, 10000);
          }
        }
      },
    ));
    let redirect_uri;
    this.render();
    server.on("error", () => {
      if (this.server === server) {
        this.clear();
        this.render();
        new Notice("無法開啟本機授權連線");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      redirect_uri = "http://127.0.0.1:" + server.address().port + "/";
      window.open(
        "https://accounts.google.com/o/oauth2/v2/auth?" +
          new URLSearchParams({
            client_id,
            redirect_uri,
            state,
            response_type: "code",
            scope:
              "https://www.googleapis.com/auth/calendar.events.owned" +
              (multi
                ? " https://www.googleapis.com/auth/calendar.calendarlist.readonly" +
                  (shared
                    ? " https://www.googleapis.com/auth/calendar.events.readonly"
                    : "")
                : ""),
            access_type: "offline",
            prompt: "consent",
            code_challenge_method: "S256",
            code_challenge: crypto
              .createHash("sha256")
              .update(verifier)
              .digest("base64url"),
          }),
      );
    });
    setTimeout(() => {
      if (this.server === server) {
        this.clear();
        this.render();
        new Notice("Google 授權逾時，請重試");
      }
    }, 180000);
  }
  async token(s, fields) {
    const result = await requestUrl({
      throw: false,
      url: s.managed
        ? OFFICIAL.endpoint
        : "https://oauth2.googleapis.com/token",
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: new URLSearchParams({
        client_id: s.client_id,
        ...(s.managed ? {} : { client_secret: s.client_secret }),
        ...fields,
      }).toString(),
    });
    if (result.status >= 300) throw Error(String(result.status));
    const data = result.json;
    if (!data.access_token) throw Error();
    s.access = data.access_token;
    s.refresh = data.refresh_token || s.refresh;
    s.until = Date.now() + (data.expires_in - 60) * 1000;
  }
  async api(s, path, method = "GET", body, etag, calendar = "primary") {
    if (!s || this.session !== s) throw Error();
    if (Date.now() > s.until) {
      s.refreshing ??= this.token(s, {
        grant_type: "refresh_token",
        refresh_token: s.refresh,
      }).finally(() => { delete s.refreshing; });
      await s.refreshing;
    }
    if (this.session !== s) throw Error();
    const res = await requestUrl({
      url:
        base +
        (calendar === null
          ? "/users/me/calendarList"
          : "/calendars/" + encodeURIComponent(calendar) + "/events") +
        path,
      method,
      headers: {
        Authorization: "Bearer " + s.access,
        ...(etag ? { "If-Match": etag } : {}),
      },
      ...(body
        ? { contentType: "application/json", body: JSON.stringify(body) }
        : {}),
      throw: false,
    });
    if (res.status >= 300) throw Error(String(res.status));
    return res.status === 204 ? null : res.json;
  }
  async pull() {
    const s = this.session;
    if (!s) return;
    const ticket = (s.ticket = (s.ticket || 0) + 1);
    try {
      const now = new Date(),
        rows = [];
      let partial = false;
      if (!s.multi && !s.loaded) {
        this.restoreChoice(this.calendars[0]);
        s.loaded = true;
        this.updateChoices();
      }
      if (s.multi && (!s.loaded || Date.now() > (s.reloadAt || Infinity))) {
        const calendars = [primary()];
        let token;
        try {
          do {
            const q = new URLSearchParams({
              minAccessRole: s.shared ? "reader" : "owner",
              showHidden: "true",
              maxResults: "250",
              ...(token ? { pageToken: token } : {}),
            });
            const data = await this.api(s, "?" + q, "GET", null, null, null);
            for (const item of data.items || []) {
              if (
                !item.id ||
                !(
                  item.accessRole === "owner" ||
                  (s.shared && ["reader", "writer"].includes(item.accessRole))
                ) ||
                item.deleted
              )
                continue;
              const cal = {
                id: item.primary ? "primary" : item.id,
                name: item.summaryOverride || item.summary || "Google",
                color: /^#[0-9a-f]{6}$/i.test(item.backgroundColor)
                  ? item.backgroundColor
                  : "#566fd8",
                enabled: !!item.primary,
                readOnly: item.accessRole !== "owner",
                account: item.primary ? item.id : undefined,
              };
              if (item.primary) calendars[0] = cal;
              else calendars.push(cal);
            }
            token = data.nextPageToken;
          } while (token);
          if (s !== this.session || s.ticket !== ticket) return;
          s.reloadAt = Date.now() + 900000;
          s.account = calendars[0].account;
          for (const cal of calendars) this.restoreChoice(cal);
          this.calendars = calendars;
          this.items = this.items.filter((e) =>
            calendars.some((c) => c.id === e.calendar && c.enabled),
          );
          this.updateChoices();
          s.loaded = true;
          this.render();
        } catch {
          partial = true;
        }
      }
      for (const cal of this.calendars.filter((c) => c.enabled)) {
        const offset = rows.length;
        try {
          let pageToken;
          do {
            const q = new URLSearchParams({
              timeMin: day(now, -90).toISOString(),
              timeMax: day(now, 366).toISOString(),
              singleEvents: "true",
              maxResults: "1000",
              ...(pageToken ? { pageToken } : {}),
            });
            const data = await this.api(s, "?" + q, "GET", null, null, cal.id);
            if (this.session !== s || ticket !== s.ticket) return;
            for (const x of data.items || []) {
              const e = remote(x);
              if (e)
                rows.push({
                  ...e,
                  locked: !!cal.readOnly || e.locked,
                  calendar: cal.id,
                  calendarName: cal.name,
                  hue: cal.color,
                });
            }
            pageToken = data.nextPageToken;
          } while (pageToken);
        } catch (err) {
          rows.length = offset;
          if (s !== this.session || ticket !== s.ticket) return;
          if (err.message === "401" || err.message === "422") throw err;
          partial = true;
          if (
            s === this.session &&
            err.message !== "403" &&
            err.message !== "404"
          )
            rows.push(
              ...this.items
                .filter((e) => e.calendar === cal.id)
                .map((e) => ({ ...e, locked: true })),
            );
        }
      }
      if (this.session === s && ticket === s.ticket) {
        this.items = rows.map((e) => {
          e.hue =
            this.calendars.find((c) => c.id === e.calendar)?.color || e.hue;
          return e;
        });
        this.show(
          partial
            ? "Google · 部分日曆未更新"
            : "Google ✓ · " + rows.length + " 筆",
        );
      }
    } catch (err) {
      if (this.session === s && ticket === s.ticket)
        this.show(
          err.message === "403"
            ? "Google · 日曆權限不足"
            : err.message === "401" || err.message === "422"
              ? "Google · 需重新授權"
              : "Google · 同步失敗",
        );
    }
  }
  // 使用 Google 原生移動，保留原有的描述、提醒和附件。
  async move(e, destination) {
    const session = this.session;
    const from = this.calendars.find((c) => c.id === e.calendar);
    const to = this.calendars.find((c) => c.id === destination);
    if (
      !session ||
      !e.google ||
      !e.id ||
      !e.etag ||
      e.locked ||
      !from?.enabled ||
      from.readOnly ||
      !to ||
      to.readOnly ||
      from === to
    )
      throw Error("請選擇另一個自有日曆");
    const current = this.items.find(
      (x) => x.calendar === e.calendar && x.id === e.id,
    );
    if (!current || current.locked || current.etag !== e.etag)
      throw Error("行程已更新，請重新開啟");
    const query = new URLSearchParams({ destination: to.account || to.id });
    try {
      await this.api(
        session,
        "/" + encodeURIComponent(e.id) + "/move?" + query,
        "POST",
        undefined,
        e.etag,
        from.id,
      );
    } catch (err) {
      if (this.session === session) await this.pull();
      throw Error(
        {
          412: "雲端已變更，請重新開啟行程",
          403: "Google 未允許這次移動，請確認兩個日曆的權限",
          409: "目的日曆已有相同行程",
          404: "找不到原行程，請重新整理",
        }[err.message] || "無法確認移動結果，請先查看 Google 日曆",
      );
    }
    if (this.session !== session) return;
    this.items = this.items.filter(
      (x) => x.calendar !== e.calendar || x.id !== e.id,
    );
    const target = this.calendars.find((c) => c.id === destination);
    if (target && !target.enabled) {
      target.enabled = true;
      this.saveChoice(target);
    }
    this.updateChoices();
    await this.pull();
  }
  async write(e, remove = false) {
    if (
      !this.calendars.some(
        (c) => c.id === (e.calendar || "primary") && c.enabled && !c.readOnly,
      ) ||
      e.locked ||
      !this.session ||
      (e.id && !e.etag) ||
      e.d <= key(day(new Date(), -90)) ||
      e.d >= key(day(new Date(), 366))
    )
      throw Error("唯讀或超出同步範圍");
    const last = e.last || e.d;
    if (
      last < e.d ||
      last >= key(day(new Date(), 366)) ||
      (last === e.d && e.b <= e.a)
    )
      throw Error("請確認行程日期和時間");
    const stamp = (m, date) => {
      const d = at(date);
      d.setHours(0, m, 0, 0);
      if (d.getHours() * 60 + d.getMinutes() !== m % 1440)
        throw Error("此時段不存在");
      return { dateTime: d.toISOString() };
    };
    const body = remove
      ? null
      : {
          summary: e.t,
          start: e.allDay ? { date: e.d } : stamp(e.a, e.d),
          end: e.allDay ? { date: key(day(at(last), 1)) } : stamp(e.b, last),
        };
    try {
      await this.api(
        this.session,
        e.id ? "/" + encodeURIComponent(e.id) : "",
        remove ? "DELETE" : e.id ? "PATCH" : "POST",
        body,
        e.etag,
        e.calendar || "primary",
      );
    } catch (err) {
      await this.pull();
      throw Error(
        err.message === "412"
          ? "雲端已變更，請重新確認"
          : "寫入未確認，請檢查 Google 日曆",
      );
    }
    await this.pull();
  }
}

class Edit extends Modal {
  constructor(v, e) {
    super(v.app);
    this.v = v;
    this.e = e;
  }
  onOpen() {
    const { contentEl: r, e } = this;
    r.addClass("dc-edit");
    if (e.google && e.locked)
      r.createEl("small", { text: e.calendarName || "Google Calendar" });
    if (e.locked) {
      this.setTitle(e.t);
      r.createEl("p", {
        text:
          e.d +
          (e.last ? " 至 " + e.last : "") +
          " · " +
          (e.allDay ? "全天" : title(e)) +
          " · Google 唯讀",
      });
      return;
    }
    this.setTitle(e.file || e.google ? "編輯行程" : "新增行程");
    function field(label, type, value) {
      const l = r.createEl("label", { text: label }),
        a = l.createEl("input", { attr: { type } });
      a.value = value;
      return a;
    }
    const t = field("行程名稱", "text", e.t),
      d = field("日期", "date", e.d),
      a = field("開始", "time", time(e.a)),
      b = field("結束（00:00 代表午夜）", "time", time(e.b % 1440));
    const last = field("最後一天（含當日）", "date", e.last || e.d);
    const all = field("全天", "checkbox", "");
    all.checked = !!e.allDay;
    all.parentElement.addClass("dc-all-day");
    d.onchange = () => {
      if (last.value < d.value || (last.value === e.d && !e.last))
        last.value = d.value;
    };
    const c = r.createEl("label", { text: "色彩" }).createEl("select");
    colors.forEach((x, i) =>
      c.createEl("option", { text: x, attr: { value: i } }),
    );
    c.value = e.c;
    const source = r
      .createEl("label", { text: "Google 日曆" })
      .createEl("select");
    for (const cal of this.v.cloud.calendars.filter(
      (c) => (e.google || c.enabled) && !c.readOnly,
    ))
      source.createEl("option", {
        text: cal.name + (cal.enabled ? "" : "（已隱藏）"),
        attr: { value: cal.id },
      });
    if (e.calendar) source.value = e.calendar;
    source.disabled = !!e.google && source.options.length < 2;
    source.setAttribute("aria-label", "Google 日曆");
    const hint = r.createEl("div", {
      cls: "dc-move",
      attr: { role: "status" },
    });
    hint.hidden = !e.google;
    if (e.google) {
      c.parentElement.hidden = true;
      r.prepend(source.parentElement, hint);
      if (source.disabled)
        hint.setText("沒有其他可移入的自有日曆。請確認已授權多日曆。");
      else hint.hidden = true;
    }
    const target = r.createEl("label", { text: "儲存位置" }).createEl("select");
    target.createEl("option", {
      text: "本機 Markdown",
      attr: { value: "local" },
    });
    if (e.google || (this.v.cloud.session && source.options.length))
      target.createEl("option", {
        text: "Google Calendar",
        attr: { value: "google" },
      });
    target.value = e.google ? "google" : "local";
    target.disabled = !!(e.file || e.google);
    if (e.google) target.parentElement.hidden = true;
    target.onchange = () => {
      const cloud = target.value === "google";
      c.disabled = cloud;
      source.parentElement.hidden = !cloud;
      last.parentElement.hidden = all.parentElement.hidden = !cloud;
      a.disabled = b.disabled = cloud && all.checked;
      if (!cloud) {
        last.value = d.value;
        all.checked = false;
      }
    };
    all.onchange = target.onchange;
    target.onchange();
    let link = e.link;
    const links = r.createDiv("dp-links");
    const drawLinks = () => {
      links.empty();
      if (e.file) {
        const refs = this.app.metadataCache.getFileCache(e.file)?.links || [];
        for (const ref of refs) {
          const file = this.app.metadataCache.getFirstLinkpathDest(
            ref.link,
            e.file.path,
          );
          if (file)
            btn(links, "↗ " + file.basename, () => {
              this.close();
              this.app.workspace.getLeaf("tab").openFile(file);
            });
        }
      }
      btn(links, link ? "關聯 · " + link.basename : "關聯既有筆記", () => {
        const app = this.app;
        new (class extends require("obsidian").FuzzySuggestModal {
          getItems() {
            return app.vault.getMarkdownFiles().filter((f) => f !== e.file);
          }
          getItemText(f) {
            return f.path;
          }
          onChooseItem(f) {
            link = f;
            drawLinks();
          }
        })(app).open();
      });
      if (link)
        btn(
          links,
          "移除待加入的連結",
          () => {
            link = null;
            drawLinks();
          },
          "x",
        );
    };
    if (!e.google) drawLinks();
    const change = target.onchange;
    target.onchange = () => {
      change();
      links.hidden = target.value !== "local";
    };
    target.onchange();
    const actions = r.createDiv("dc-actions");
    let removeBtn;
    if (e.google) {
      const del = (removeBtn = btn(actions, "從 Google 刪除", async () => {
        if (del.textContent !== "確認刪除？") {
          del.textContent = "確認刪除？";
          return;
        }
        del.disabled = true;
        try {
          if (editingSession !== this.v.cloud.session)
            throw Error("請重新開啟行程");
          save.disabled = true;
          source.disabled = true;
          await this.v.cloud.write(e, true);
          this.close();
        } catch (err) {
          new Notice(err.message);
          del.disabled = false;
          save.disabled = false;
          source.disabled = source.options.length < 2;
        }
      }));
    }
    if (e.file) {
      btn(actions, "開啟筆記", () => {
        this.close();
        this.app.workspace.getLeaf("tab").openFile(e.file);
      });
      const del = btn(actions, "移至垃圾桶", async () => {
        if (del.textContent !== "確定移除？") {
          del.textContent = "確定移除？";
          return;
        }
        try {
          if ((await this.app.vault.read(e.file)) !== e.original)
            throw Error("筆記已變更，請重新開啟");
          await this.app.fileManager.trashFile(e.file);
          this.close();
          this.v.loadEvents();
        } catch (err) {
          new Notice(err.message);
        }
      });
    }
    const editingSession = this.v.cloud.session;
    const fields = [t, d, a, b, last, all];
    const original = fields.map((f) => (f === all ? f.checked : f.value));
    const moving = () => e.google && source.value !== e.calendar;
    const dirty = () =>
      fields.some((f, i) => (f === all ? f.checked : f.value) !== original[i]);
    const refreshMove = () => {
      if (!e.google || source.options.length < 2) return;
      const dest = this.v.cloud.calendars.find((x) => x.id === source.value);
      hint.hidden = !moving();
      if (moving())
        hint.setText(
          dirty()
            ? "要同時修改內容，請先切回原日曆儲存，再移動。"
            : (e.calendarName || "原日曆") +
                " → " +
                dest?.name +
                "。目的日曆的共用者可能看見行程。" +
                (dest?.enabled ? "" : "移動後會顯示目的日曆。"),
        );
      save.setText(moving() ? "確認移動" : "儲存");
      save.disabled = moving() && dirty();
      removeBtn.hidden = moving();
      removeBtn.setText("從 Google 刪除");
    };
    const save = btn(actions, "儲存", async () => {
      if (
        target.value === "google" &&
        (!source.value || editingSession !== this.v.cloud.session)
      )
        return new Notice("請重新選擇可寫入的日曆");
      if (moving()) {
        if (dirty()) return;
        save.disabled = source.disabled = true;
        for (const field of fields) field.disabled = true;
        try {
          await this.v.cloud.move(e, source.value);
          this.close();
          new Notice(
            "已移動至 " +
              source.selectedOptions[0].textContent.replace(/（已隱藏）$/, ""),
          );
        } catch (err) {
          new Notice(err.message);
          for (const field of fields) field.disabled = false;
          source.disabled = false;
          target.onchange();
          refreshMove();
        }
        return;
      }
      if (
        !t.value.trim() ||
        !d.value ||
        !a.value ||
        !b.value ||
        (target.value === "google" && (!last.value || last.value < d.value)) ||
        (!all.checked &&
          (target.value !== "google" || last.value === d.value) &&
          mins(a.value) >= (mins(b.value) || 1440))
      )
        return new Notice("請確認名稱、日期和起訖時間");
      save.disabled = true;
      if (
        await this.v.save({
          ...e,
          link: target.value === "local" ? link : null,
          t: t.value.trim(),
          d: d.value,
          a: all.checked ? 0 : mins(a.value),
          b: all.checked ? 1440 : mins(b.value) || 1440,
          allDay: all.checked,
          last:
            target.value === "google" && last.value !== d.value
              ? last.value
              : undefined,
          google: target.value === "google",
          calendar:
            target.value === "google" ? e.calendar || source.value : undefined,
          c: +c.value,
        })
      ) {
        this.close();
        this.v.go(at(d.value));
        this.v.sc.scrollTop = Math.max(
          0,
          (mins(a.value) * this.v.h) / 60 - 110,
        );
      }
      save.disabled = false;
    });
    save.addClass("mod-cta");
    source.onchange = refreshMove;
    for (const f of fields) f.addEventListener("input", refreshMove);
    t.onkeydown = (x) => {
      if (x.key === "Enter" && !x.isComposing && !moving()) save.click();
    };
    t.focus();
  }
}
function decorate(el, e) {
  if (e.hue) el.style.setProperty("--dp-color", e.hue);
  if (e.google) {
    el.addClass("dp-google");
    el.title = (e.calendarName || "Google") + " · " + title(e);
  }
}
const WithCalendar = (Base) =>
  class extends Base {
    setMode(mode, anchor) {
      if (!this.monthMode) this.savedY = this.sc.scrollTop;
      this.monthMode = mode === "month";
      this.sel.value = mode;
      this.box.hidden = this.monthMode;
      this.monthGrid.hidden = !this.monthMode;
      this.initialPosition = false;
      this.go(anchor);
      if (!this.monthMode) this.sc.scrollTop = this.savedY ?? 7 * this.h;
    }
    slide(n) {
      if (this.monthMode)
        this.go(
          new Date(this.first.getFullYear(), this.first.getMonth() + n, 1, 12),
        );
      else this.shift(n * this.n);
    }
    calendarGrid(root, month, mini) {
      root.empty();
      const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
      const start = day(first, -(first.getDay() + 6) % 7);
      const today = key(new Date());
      const events = [
        ...(this.cloud.local.enabled ? this.events : []),
        ...this.cloud.items,
      ].sort((a, b) => a.a - b.a);
      for (const w of "一二三四五六日")
        root.createSpan({ cls: "dp-weekday", text: w });
      for (let i = 0; i < 42; i++) {
        const dt = day(start, i),
          d = key(dt);
        const cell = root.createDiv("dp-cell");
        cell.toggleClass("dp-dim", dt.getMonth() !== month.getMonth());
        cell.toggleClass("dp-today", d === today);
        const date = btn(cell, String(dt.getDate()), () => {
          if (mini) this.go(dt);
          else this.setMode("1", dt);
          if (this.contentEl.clientWidth < 820) this.side.hidden = true;
        });
        date.setAttribute("aria-label", d);
        const items = events.filter((e) => e.d <= d && (e.last || e.d) >= d);
        if (mini) {
          cell.toggleClass("dp-dot", items.length > 0);
          continue;
        }
        this.dropZone(cell, d);
        btn(cell, "新增 " + d, () => this.edit(d, 600), "plus").addClass(
          "dp-plus",
        );
        for (const e of items) {
          const event = btn(
            cell,
            (e.allDay ? "全天" : e.d < d ? "→" : time(e.a)) + " " + e.t,
            () => new Edit(this, e).open(),
          );
          event.className = "dp-chip dc-c" + e.c;
          decorate(event, e);
        }
      }
    }
    drawMonth() {
      this.caption.textContent =
        this.first.getFullYear() + " 年 " + (this.first.getMonth() + 1) + " 月";
      this.calendarGrid(this.monthGrid, this.first, false);
    }
    drawMini() {
      if (!this.side || this.side.hidden) return;
      const m = this.miniDate;
      this.miniTitle.textContent =
        m.getFullYear() + " / " + pad(m.getMonth() + 1);
      this.calendarGrid(this.mini, m, true);
    }
    sidebar() {
      const s = this.side;
      const top = s.createDiv("dp-head");
      const move = (n) => {
        this.miniDate = new Date(
          this.miniDate.getFullYear(),
          this.miniDate.getMonth() + n,
          1,
          12,
        );
        this.drawMini();
      };
      btn(top, "上個月", () => move(-1), "chevron-left");
      this.miniTitle = top.createEl("strong");
      btn(top, "下個月", () => move(1), "chevron-right");
      this.mini = s.createDiv("dp-mini");
      this.sources = s.createDiv("dp-sources");
      const heading = s.createDiv("dp-head");
      heading.createEl("strong", { text: "待辦排程" });
      btn(heading, "重新整理待辦", () => this.tasks(), "refresh-cw");
      s.createEl("small", {
        text: "拖到日期或時段，也可點選排程。原待辦會保留。",
      });
      this.query = s.createEl("input", {
        attr: {
          type: "search",
          placeholder: "搜尋待辦或筆記",
          "aria-label": "搜尋待辦或筆記",
        },
      });
      this.taskList = s.createDiv();
      this.query.oninput = () => this.showTasks();
    }
    async tasks() {
      const request = (this.taskRequest = Symbol());
      const rows = [];
      this.taskList.setText("正在讀取待辦…");
      const { vault, metadataCache } = this.app;
      for (const file of vault.getMarkdownFiles()) {
        if (
          request !== this.taskRequest ||
          this.side.hidden ||
          !this.side.isConnected
        )
          return;
        if (file.path.startsWith(DIR + "/")) continue;
        const pending = metadataCache
          .getFileCache(file)
          ?.listItems?.filter((i) => i.task === " ");
        if (!pending?.length) continue;
        try {
          const lines = (await vault.cachedRead(file)).split(/\r?\n/);
          for (const i of pending) {
            const text = lines[i.position.start.line]
              ?.match(/\[ \]\s+(.+)/)?.[1]
              ?.trim();
            if (text) rows.push({ file, text });
          }
        } catch {}
      }
      if (request !== this.taskRequest) return;
      this.rows = rows;
      this.showTasks();
    }
    showTasks() {
      const q = this.query.value.trim().toLowerCase();
      const list = this.taskList;
      list.empty();
      const matches = (this.rows || []).filter((x) =>
        (x.text + " " + x.file.path).toLowerCase().includes(q),
      );
      if (!matches.length) list.setText("沒有符合的待辦");
      let index = 0;
      const more = () => {
        for (const task of matches.slice(index, index + 60)) {
          const b = btn(list, task.text, () =>
            this.schedule(task, key(this.first), 600),
          );
          b.addClass("dp-task");
          b.createEl("small", { text: task.file.basename });
          b.draggable = true;
          b.ondragstart = (x) => {
            this.task = task;
            x.dataTransfer.setData("application/x-dolce-task", "1");
            x.dataTransfer.effectAllowed = "copy";
          };
          b.ondragend = () => {
            this.task = null;
          };
        }
        index += 60;
        if (index < matches.length) {
          const next = btn(list, "更多待辦", () => {
            next.remove();
            more();
          });
        }
      };
      more();
    }
    schedule(task, d, a) {
      new Edit(this, {
        d,
        a,
        b: Math.min(a + 60, 1440),
        t: task.text,
        c: 0,
        link: task.file,
      }).open();
    }
    dropZone(el, d) {
      el.ondragover = (x) => {
        if (this.task) {
          x.preventDefault();
          x.stopPropagation();
          x.dataTransfer.dropEffect = "copy";
          el.addClass("dp-over");
        }
      };
      el.ondragleave = () => el.removeClass("dp-over");
      el.ondrop = (x) => {
        if (!this.task) return;
        x.preventDefault();
        x.stopPropagation();
        el.removeClass("dp-over");
        const a = this.monthMode
          ? 600
          : clamp(
              Math.floor(
                ((x.clientY - el.getBoundingClientRect().top) * 4) / this.h,
              ) * 15,
              0,
              1425,
            );
        this.schedule(this.task, d, a);
        this.task = null;
      };
    }
    getViewType() {
      return TYPE;
    }
    getDisplayText() {
      return "Dolce Calendar";
    }
    getIcon() {
      return "calendar-days";
    }
    async onOpen() {
      const root = this.contentEl;
      root.empty();
      root.addClass("dc-root");
      this.h = 76;
      this.events = [];
      this.seq = 0;
      this.first = day(new Date(), -2);
      const bar = root.createDiv("dc-bar");
      bar.createSpan({ cls: "dc-logo", text: "Dolce" });
      this.cloudBtn = btn(bar, this.cloud.status, () => this.cloud.dialog());
      this.cloud.views.add(this);
      this.register(() => this.cloud.views.delete(this));
      btn(
        bar,
        "月曆與待辦",
        () => {
          this.side.hidden = !this.side.hidden;
          if (!this.side.hidden) {
            this.cloud.choices(this.sources);
            this.miniDate = this.first;
            this.drawMini();
            this.tasks();
          }
        },
        "panel-left",
      ).addClass("dp-toggle");
      this.caption = bar.createEl("strong");
      btn(bar, "今天", () =>
        this.go(
          this.monthMode
            ? new Date()
            : day(new Date(), -Math.floor(this.n / 3)),
        ),
      );
      btn(bar, "上一頁", () => this.slide(-1), "chevron-left");
      btn(bar, "下一頁", () => this.slide(1), "chevron-right");
      const sel = bar.createEl("select", {
        attr: { "aria-label": "顯示天數" },
      });
      for (const n of [7, 5, 3, 1])
        sel.createEl("option", {
          text: n === 7 ? "週" : n === 1 ? "日" : n + " 天",
          attr: { value: n },
        });
      sel.createEl("option", { text: "月", attr: { value: "month" } });
      this.sel = sel;
      sel.onchange = () => {
        const anchor = this.monthMode
          ? this.first
          : day(this.first, Math.floor(this.n / 3));
        this.setMode(
          sel.value,
          sel.value === "month"
            ? anchor
            : day(anchor, -Math.floor(+sel.value / 3)),
        );
      };
      btn(bar, "縮小時間軸", () => this.zoom(-12), "minus");
      btn(bar, "放大時間軸", () => this.zoom(12), "plus");
      btn(bar, "＋ 新增", () => this.edit(key(new Date()), 600)).addClass(
        "dc-add",
      );
      const body = root.createDiv("dp-body");
      this.side = body.createDiv("dp-side");
      this.side.hidden = true;
      this.sidebar();
      this.monthGrid = body.createDiv("dp-month");
      this.monthGrid.hidden = true;
      const box = (this.box = body.createDiv("dc-box")),
        rail = box.createDiv("dc-rail");
      rail.createDiv({ cls: "dc-zone", text: "本地" });
      this.hours = rail.createDiv("dc-hours");
      const sc = (this.sc = box.createDiv("dc-scroll"));
      this.grid = sc.createDiv("dc-grid");
      // 雲端庫還原分頁時可能先以零寬或未套用樣式的狀態啟動。
      this.initialPosition = true;
      for (const event of ["wheel", "pointerdown", "keydown"])
        this.registerDomEvent(
          sc,
          event,
          () => {
            this.initialPosition = false;
          },
          { passive: true },
        );
      this.registerDomEvent(sc, "scroll", () => this.sync(), { passive: true });
      this.registerDomEvent(sc, "keydown", (e) => {
        if (e.target !== sc) return;
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          this.shift(e.key === "ArrowLeft" ? -1 : 1);
        }
      });
      sc.tabIndex = 0;
      sc.setAttribute("aria-label", "日期時間軸，左右鍵切換日期");
      const ro = new ResizeObserver(() => {
        if (!sc.clientWidth) this.width = 0;
        else if (sc.clientWidth !== this.width) this.layout();
        else if (this.initialPosition) this.sync();
      });
      ro.observe(sc);
      ro.observe(this.grid);
      const settle = () => {
        if (!this.initialPosition || !sc.clientWidth) return;
        if (this.width !== sc.clientWidth) this.layout();
        else this.sync();
      };
      this.registerEvent(this.app.workspace.on("layout-change", settle));
      this.registerEvent(this.app.workspace.on("active-leaf-change", settle));
      const ready = window.setTimeout(settle, 1000);
      this.register(() => window.clearTimeout(ready));
      this.register(() => ro.disconnect());
      const vault = this.app.vault;
      for (const k of ["create", "modify", "delete", "rename"])
        this.registerEvent(
          vault.on(k, (f, old) => {
            if (
              [f.path, old].some(
                (x) =>
                  typeof x === "string" &&
                  (x.startsWith(DIR + "/") || x === DIR),
              )
            )
              this.loadEvents();
          }),
        );
      this.registerInterval(window.setInterval(() => this.now(), 30000));
      await this.loadEvents();
      if (sc.clientWidth) this.layout();
      if (this.initialPosition) sc.scrollTop = 7 * this.h;
    }
    async loadEvents() {
      const gen = ++this.seq,
        v = this.app.vault,
        folder = v.getAbstractFileByPath(DIR);
      const files = (folder?.children || []).filter(
        (f) => f.extension === "md",
      );
      const events = await Promise.all(
        files.map(async (file) => {
          try {
            const s = await v.cachedRead(file),
              e = parse(s, file);
            return e && { ...e, original: s };
          } catch {
            return null;
          }
        }),
      );
      if (gen !== this.seq) return;
      this.events = events.filter(Boolean);
      if ((this.cols || this.monthMode) && !this.dragging) this.paint();
    }
    async save(e) {
      const v = this.app.vault;
      try {
        if (e.google) {
          await this.cloud.write(e);
          return true;
        }
        const path = e.file?.path || DIR + "/" + crypto.randomUUID() + ".md";
        const suffix = e.link
          ? "\n" +
            this.app.fileManager.generateMarkdownLink(e.link, path) +
            "\n"
          : "";
        if (e.file)
          await v.process(e.file, (s) => {
            if (parse(s, e.file)?.raw !== e.raw)
              throw Error("行程已變更，請重新開啟");
            return line(e) + s.slice(e.raw.length) + suffix;
          });
        else {
          if (!v.getAbstractFileByPath(DIR)) await v.createFolder(DIR);
          await v.create(path, line(e) + "\n\n# 備註\n" + suffix);
        }
        await this.loadEvents();
        return true;
      } catch (err) {
        new Notice(err.message);
        await this.loadEvents();
        return false;
      }
    }
    edit(d, a, b = Math.min(a + 60, 1440)) {
      new Edit(this, { d, a, b, t: "", c: 0 }).open();
    }
    zoom(z) {
      const y = this.sc.scrollTop / this.h;
      this.h = clamp(this.h + z, 40, 136);
      this.layout();
      this.sc.scrollTop = y * this.h;
    }
    shift(n) {
      this.initialPosition = false;
      this.sc.scrollLeft += n * this.w;
    }
    go(d) {
      this.miniDate = d;
      this.drawMini();
      this.initialPosition = false;
      this.first = d;
      this.layout();
    }
    layout() {
      if (this.monthMode) {
        this.drawMonth();
        return;
      }
      const sc = this.sc;
      if (!sc.clientWidth) return;
      this.width = sc.clientWidth;
      if (this.initialPosition)
        sc.win.requestAnimationFrame(() => {
          if (this.initialPosition) this.sync();
        });
      this.n = Math.min(
        +this.sel.value,
        Math.max(1, Math.floor(this.width / 120)),
      );
      if (this.initialPosition)
        this.first = day(new Date(), -Math.floor(this.n / 3));
      this.w = this.width / this.n;
      this.start = day(this.first, -MID);
      const g = this.grid;
      g.empty();
      this.hours.empty();
      this.cols = [];
      g.style.width = N * this.w + "px";
      g.style.gridTemplateColumns = "repeat(" + N + "," + this.w + "px)";
      const header = g.createDiv("dc-head");
      header.style.gridColumn = "1/-1";
      header.style.gridTemplateColumns = g.style.gridTemplateColumns;
      for (let j = 0; j < 24; j++) {
        const l = this.hours.createDiv({ text: time(j * 60) });
        l.style.height = this.h + "px";
      }
      for (let j = 0; j < N; j++) {
        const date = day(this.start, j),
          d = key(date),
          h = header.createDiv("dc-date");
        h.createSpan({ text: "週" + "日一二三四五六"[date.getDay()] });
        h.createEl("b", { text: String(date.getDate()) });
        const col = g.createDiv("dc-day");
        col.dataset.date = d;
        this.dropZone(col, d);
        col.style.height = 24 * this.h + "px";
        col.style.backgroundSize = "100% " + this.h + "px";
        if ([0, 6].includes(date.getDay())) col.addClass("dc-weekend");
        col.onpointerdown = (x) => this.drag(x, col);
        this.cols.push({ col, d, h });
      }
      sc.scrollLeft = MID * this.w;
      if (this.initialPosition) sc.scrollTop = 7 * this.h;
      this.sync();
      this.paint();
    }
    sync() {
      if (this.monthMode) return;
      if (
        !this.sc.clientWidth ||
        !this.w ||
        this.sc.scrollWidth <= this.sc.clientWidth
      )
        return;
      if (
        this.initialPosition &&
        (Math.abs(this.sc.scrollLeft - MID * this.w) > 1 || !this.sc.scrollTop)
      ) {
        this.sc.scrollLeft = MID * this.w;
        this.sc.scrollTop = 7 * this.h;
        if (!this.sc.scrollLeft) return;
      }
      this.hours.style.transform = "translateY(" + -this.sc.scrollTop + "px)";
      if (!this.w) return;
      const j = Math.round(this.sc.scrollLeft / this.w);
      this.first = day(this.start, j);
      if (
        !this.side.hidden &&
        key(this.first).slice(0, 7) !== key(this.miniDate).slice(0, 7)
      ) {
        this.miniDate = this.first;
        this.drawMini();
      }
      const end = day(this.first, this.n - 1);
      this.caption.textContent =
        this.first.getFullYear() +
        " 年 " +
        (this.first.getMonth() + 1) +
        " 月" +
        (end.getMonth() === this.first.getMonth()
          ? ""
          : " – " + (end.getMonth() + 1) + " 月");
      clearTimeout(this.timer);
      if (j < 9 || j > N - 14)
        this.timer = setTimeout(() => {
          if (!this.dragging) this.layout();
        }, 240);
    }
    now() {
      const dt = new Date();
      for (const { col, h, d } of this.cols || []) {
        const yes = d === key(dt);
        h.toggleClass("dc-today", yes);
        col.querySelector(".dc-now")?.remove();
        if (yes)
          col.createDiv("dc-now").style.top =
            (dt.getHours() + dt.getMinutes() / 60) * this.h + "px";
      }
    }
    paint() {
      this.drawMini();
      if (this.monthMode) {
        this.drawMonth();
        return;
      }
      const groups = new Map(),
        ranges = [];
      for (const e of [
        ...(this.cloud.local.enabled ? this.events : []),
        ...this.cloud.items,
      ]) {
        if (e.last || e.allDay) {
          ranges.push(e);
          continue;
        }
        if (!groups.has(e.d)) groups.set(e.d, []);
        groups.get(e.d).push(e);
      }
      for (const { col, d, h } of this.cols) {
        col.empty();
        h.querySelector(".dc-ranges")?.remove();
        const spans = ranges.filter((e) => e.d <= d && (e.last || e.d) >= d);
        h.toggleClass("dc-spanning", !!spans.length);
        if (spans.length) {
          const label = (e) =>
            (e.allDay
              ? "全天"
              : e.d === d
                ? time(e.a) + " →"
                : e.last === d
                  ? "→ " + time(e.b)
                  : "跨日") +
            " · " +
            e.t;
          const edit = (e) => new Edit(this, e).open();
          btn(
            h,
            (spans.length > 1 ? spans.length + " 筆 · " : "") + label(spans[0]),
            () => {
              if (spans.length === 1) return edit(spans[0]);
              const m = new Modal(this.app);
              m.setTitle(d);
              for (const e of spans)
                btn(m.contentEl, label(e), () => {
                  m.close();
                  edit(e);
                }).addClass("dc-range-item");
              m.open();
            },
          ).addClass("dc-ranges");
          decorate(h.querySelector(".dc-ranges"), spans[0]);
        }
        const list = (groups.get(d) || []).sort(
          (a, b) => a.a - b.a || b.b - a.b,
        );
        let group = [],
          until = 0;
        const flush = () => {
          const lanes = [];
          for (const e of group) {
            let lane = lanes.findIndex((end) => end <= e.a);
            if (lane < 0) lane = lanes.length;
            lanes[lane] = e.b;
            e.lane = lane;
          }
          for (const e of group) {
            const el = btn(col, title(e), (x) => {
              if (!x.detail) new Edit(this, e).open();
            });
            el.empty();
            el.className = "dc-event dc-c" + e.c;
            decorate(el, e);
            if (((e.b - e.a) * this.h) / 60 < 45) el.addClass("dc-short");
            el.createEl("strong", { text: (e.google ? "G · " : "") + e.t });
            el.createSpan({ text: time(e.a) + " – " + time(e.b) });
            el.createDiv("dc-handle");
            Object.assign(el.style, {
              top: (e.a * this.h) / 60 + "px",
              height: Math.max(12, ((e.b - e.a) * this.h) / 60 - 2) + "px",
              left: "calc(" + (100 * e.lane) / lanes.length + "% + 2px)",
              width: "calc(" + 100 / lanes.length + "% - 4px)",
            });
            el.onpointerdown = (x) => this.drag(x, col, e);
          }
          group = [];
        };
        for (const e of list) {
          if (e.a >= until) flush();
          group.push(e);
          until = Math.max(until, e.b);
        }
        flush();
      }
      this.now();
    }
    drag(x, col, e) {
      if (x.button !== 0 || this.dragging) return;
      x.stopPropagation();
      x.preventDefault();
      if (e?.locked) {
        new Edit(this, e).open();
        return;
      }
      this.dragging = true;
      const el = x.currentTarget,
        resize = x.target.hasClass("dc-handle"),
        rect = col.getBoundingClientRect(),
        snap = (y) => Math.round((y * 4) / this.h) * 15;
      const a0 = clamp(snap(x.clientY - rect.top), 0, 1425),
        g = this.grid,
        ghost = g.createDiv("dc-ghost");
      let moved = false,
        d = col.dataset.date,
        a = a0,
        b = Math.min(1440, a + 60);
      el.setPointerCapture(x.pointerId);
      el.onpointermove = (y) => {
        if (
          !moved &&
          Math.hypot(y.clientX - x.clientX, y.clientY - x.clientY) < 5
        )
          return;
        moved = true;
        const j = clamp(
          Math.floor((y.clientX - g.getBoundingClientRect().left) / this.w),
          0,
          N - 1,
        );
        const delta = snap(
          y.clientY - x.clientY + rect.top - col.getBoundingClientRect().top,
        );
        if (e && !resize) {
          d = this.cols[j].d;
          a = clamp(e.a + delta, 0, 1440 - (e.b - e.a));
          b = a + e.b - e.a;
        } else if (e) {
          a = e.a;
          b = clamp(e.b + delta, a + 15, 1440);
        } else {
          a = clamp(a0 + Math.min(0, delta), 0, 1425);
          b = clamp(a0 + Math.max(0, delta), a + 15, 1440);
        }
        const target = this.cols.find((c) => c.d === d).col;
        Object.assign(ghost.style, {
          display: "block",
          left: target.offsetLeft + "px",
          top: target.offsetTop + (a * this.h) / 60 + "px",
          width: this.w + "px",
          height: ((b - a) * this.h) / 60 + "px",
        });
        ghost.textContent = time(a) + " – " + time(b);
      };
      const end = () => {
        el.onpointermove =
          el.onpointerup =
          el.onpointercancel =
          el.onlostpointercapture =
            null;
        ghost.remove();
        this.dragging = false;
      };
      el.onpointercancel = el.onlostpointercapture = end;
      el.onpointerup = () => {
        end();
        if (!e) this.edit(d, a, b);
        else if (!moved) new Edit(this, e).open();
        else this.save({ ...e, d, a, b });
      };
    }
    async onClose() {
      clearTimeout(this.timer);
      this.seq++;
    }
  };
class Calendar extends WithCalendar(ItemView) {}
class Inline extends WithCalendar(MarkdownRenderChild) {
  onload() {
    this.onOpen();
  }
  onunload() {
    this.onClose();
  }
}
module.exports = class DolceCalendar extends Plugin {
  onload() {
    const cloud = new Cloud(this);
    cloud.tab = Object.assign(new GoogleSettings(this.app, this), { cloud });
    this.addSettingTab(cloud.tab);
    cloud.restore();
    this.register(() => cloud.clear());
    this.registerInterval(window.setInterval(() => cloud.pull(), 60000));
    this.registerView(TYPE, (leaf) =>
      Object.assign(new Calendar(leaf), { cloud }),
    );
    this.registerMarkdownCodeBlockProcessor(TYPE, (_, el, ctx) => {
      const root = el.createDiv("dc-inline view-content");
      ctx.addChild(
        Object.assign(new Inline(root), {
          app: this.app,
          contentEl: root,
          cloud,
        }),
      );
    });
    this.addCommand({
      id: "insert",
      name: "插入互動週曆",
      editorCallback: (editor) =>
        editor.replaceSelection("\n~~~dolce-calendar\n~~~\n"),
    });
    this.addCommand({
      id: "google",
      name: "Google Calendar 連線",
      callback: () => cloud.dialog(),
    });

    const open = async () => {
      const w = this.app.workspace;
      let l = w.getLeavesOfType(TYPE)[0];
      if (!l) {
        l = w.getLeaf("tab");
        await l.setViewState({ type: TYPE, active: true });
      }
      await w.revealLeaf(l);
    };
    this.addRibbonIcon("calendar-days", "開啟 Dolce Calendar", open);
    this.addCommand({ id: "open", name: "開啟週曆", callback: open });
  }
};
