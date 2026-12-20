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
const base = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
function remote(x) {
  if (
    !x.start?.dateTime ||
    !x.end?.dateTime ||
    x.status === "cancelled" ||
    (x.eventType && x.eventType !== "default")
  )
    return;
  const s = new Date(x.start.dateTime),
    f = new Date(x.end.dateTime),
    d = key(s),
    a = s.getHours() * 60 + s.getMinutes(),
    b =
      key(f) === d
        ? f.getHours() * 60 + f.getMinutes()
        : key(f) === key(day(s, 1)) && !f.getHours() && !f.getMinutes()
          ? 1440
          : 0;
  if (b <= a) return;
  return {
    id: x.id,
    etag: x.etag,
    d,
    a,
    b,
    t: x.summary || "無標題",
    c: 1,
    google: true,
    locked: !!(
      x.recurringEventId ||
      x.attendees?.length ||
      x.locked ||
      x.organizer?.self === false ||
      s.getSeconds() ||
      f.getSeconds()
    ),
  };
}
class Cloud {
  constructor(plugin) {
    this.plugin = plugin;
    this.items = [];
    this.views = new Set();
    this.status = "連接 Google";
  }
  show(msg) {
    this.status = msg;
    for (const v of this.views) {
      v.cloudBtn.textContent = msg;
      if (v.cols && !v.dragging) v.paint();
    }
  }
  clear() {
    this.server?.close();
    this.server = null;
    this.session = null;
    this.items = [];
    this.show("連接 Google");
  }
  dialog() {
    const m = new Modal(this.plugin.app),
      r = m.contentEl;
    m.setTitle("Google Calendar");
    if (this.session) {
      r.createEl("p", {
        text: "主日曆 · 每分鐘更新。編輯 Google 行程會立即寫回 Google。",
      });
      btn(r, "立即同步", () => {
        m.close();
        this.pull();
      });
      btn(r, "中斷連線", () => {
        this.clear();
        m.close();
      });
    } else {
      r.createEl("p", {
        text: "選擇自己的 Google Desktop OAuth JSON，再於瀏覽器授權。憑證僅存於記憶體，重開後需重新連線。本機筆記不會上傳。",
      });
      const input = r.createEl("input", {
        attr: { type: "file", accept: ".json" },
      });
      input.onchange = async () => {
        try {
          const { installed } = JSON.parse(await input.files[0].text());
          if (
            !installed?.client_id?.endsWith(".apps.googleusercontent.com") ||
            !installed.client_secret
          )
            throw Error();
          m.close();
          this.connect(installed);
        } catch {
          new Notice("請選擇桌面版 OAuth 用戶端 JSON");
        }
      };
    }
    m.open();
  }
  connect({ client_id, client_secret }) {
    this.clear();
    const crypto = require("crypto"),
      random = () => crypto.randomBytes(32).toString("base64url"),
      state = random(),
      verifier = random();
    const server = (this.server = require("http").createServer(
      async (req, res) => {
        const url = new URL(req.url, "http://127.0.0.1");
        if (
          url.searchParams.get("state") !== state ||
          !url.searchParams.get("code") ||
          server !== this.server
        ) {
          res.writeHead(400);
          res.end();
          return;
        }
        res.end("Return to Dolce Calendar.");
        server.close();
        this.server = null;
        const s = (this.session = { client_id, client_secret });
        try {
          await this.token(s, {
            grant_type: "authorization_code",
            code: url.searchParams.get("code"),
            redirect_uri,
            code_verifier: verifier,
          });
          if (this.session === s) this.pull();
        } catch {
          if (this.session === s) {
            this.clear();
            new Notice("Google 授權失敗");
          }
        }
      },
    ));
    let redirect_uri;
    server.on("error", () => new Notice("無法開啟本機授權連線"));
    server.listen(0, "127.0.0.1", () => {
      redirect_uri = "http://127.0.0.1:" + server.address().port + "/";
      window.open(
        "https://accounts.google.com/o/oauth2/v2/auth?" +
          new URLSearchParams({
            client_id,
            redirect_uri,
            state,
            response_type: "code",
            scope: "https://www.googleapis.com/auth/calendar.events.owned",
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
      if (this.server === server) server.close();
    }, 180000);
  }
  async token(s, fields) {
    const data = (
      await requestUrl({
        url: "https://oauth2.googleapis.com/token",
        method: "POST",
        contentType: "application/x-www-form-urlencoded",
        body: new URLSearchParams({
          client_id: s.client_id,
          client_secret: s.client_secret,
          ...fields,
        }).toString(),
      })
    ).json;
    s.access = data.access_token;
    s.refresh = data.refresh_token || s.refresh;
    s.until = Date.now() + (data.expires_in - 60) * 1000;
  }
  async api(s, path, method = "GET", body, etag) {
    if (!s || this.session !== s) throw Error();
    if (Date.now() > s.until)
      await this.token(s, {
        grant_type: "refresh_token",
        refresh_token: s.refresh,
      });
    if (this.session !== s) throw Error();
    const res = await requestUrl({
      url: base + path,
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
      let pageToken;
      do {
        const q = new URLSearchParams({
          timeMin: day(now, -90).toISOString(),
          timeMax: day(now, 366).toISOString(),
          singleEvents: "true",
          maxResults: "1000",
          ...(pageToken ? { pageToken } : {}),
        });
        const data = await this.api(s, "?" + q);
        rows.push(...data.items.map(remote).filter(Boolean));
        pageToken = data.nextPageToken;
      } while (pageToken);
      if (this.session === s && ticket === s.ticket) {
        this.items = rows;
        this.show("Google ✓");
      }
    } catch {
      if (this.session === s && ticket === s.ticket)
        this.show("Google · 同步失敗");
    }
  }
  async write(e, remove = false) {
    if (
      e.locked ||
      !this.session ||
      (e.id && !e.etag) ||
      e.d <= key(day(new Date(), -90)) ||
      e.d >= key(day(new Date(), 366))
    )
      throw Error("唯讀或超出同步範圍");
    const stamp = (m) => {
      const d = at(e.d);
      d.setHours(0, m, 0, 0);
      if (d.getHours() * 60 + d.getMinutes() !== m % 1440)
        throw Error("此時段不存在");
      return { dateTime: d.toISOString() };
    };
    const body = remove
      ? null
      : { summary: e.t, start: stamp(e.a), end: stamp(e.b) };
    try {
      await this.api(
        this.session,
        e.id ? "/" + encodeURIComponent(e.id) : "",
        remove ? "DELETE" : e.id ? "PATCH" : "POST",
        body,
        e.etag,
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
    if (e.locked) {
      this.setTitle(e.t);
      r.createEl("p", { text: e.d + " · " + title(e) + " · Google 唯讀" });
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
    const c = r.createEl("label", { text: "色彩" }).createEl("select");
    colors.forEach((x, i) =>
      c.createEl("option", { text: x, attr: { value: i } }),
    );
    c.value = e.c;
    const target = r.createEl("label", { text: "儲存位置" }).createEl("select");
    target.createEl("option", {
      text: "本機 Markdown",
      attr: { value: "local" },
    });
    if (e.google || this.v.cloud.session)
      target.createEl("option", {
        text: "Google 主日曆",
        attr: { value: "google" },
      });
    target.value = e.google ? "google" : "local";
    target.disabled = !!(e.file || e.google);
    target.onchange = () => {
      c.disabled = target.value === "google";
    };
    target.onchange();
    const actions = r.createDiv("dc-actions");
    if (e.google) {
      const del = btn(actions, "從 Google 刪除", async () => {
        if (del.textContent !== "確認刪除？") {
          del.textContent = "確認刪除？";
          return;
        }
        del.disabled = true;
        try {
          await this.v.cloud.write(e, true);
          this.close();
        } catch (err) {
          new Notice(err.message);
          del.disabled = false;
        }
      });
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
          await this.app.vault.trash(e.file, false);
          this.close();
          this.v.loadEvents();
        } catch (err) {
          new Notice(err.message);
        }
      });
    }
    const save = btn(actions, "儲存", async () => {
      if (
        !t.value.trim() ||
        !d.value ||
        !a.value ||
        !b.value ||
        mins(a.value) >= (mins(b.value) || 1440)
      )
        return new Notice("請填入名稱及有效的同日時間");
      save.disabled = true;
      if (
        await this.v.save({
          ...e,
          t: t.value.trim(),
          d: d.value,
          a: mins(a.value),
          b: mins(b.value) || 1440,
          google: target.value === "google",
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
    t.onkeydown = (x) => {
      if (x.key === "Enter" && !x.isComposing) save.click();
    };
    t.focus();
  }
}
const WithCalendar = (Base) =>
  class extends Base {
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
      this.caption = bar.createEl("strong");
      btn(bar, "今天", () => this.go(day(new Date(), -Math.floor(this.n / 3))));
      btn(bar, "上一頁", () => this.shift(-this.n), "chevron-left");
      btn(bar, "下一頁", () => this.shift(this.n), "chevron-right");
      const sel = bar.createEl("select", {
        attr: { "aria-label": "顯示天數" },
      });
      for (const n of [7, 5, 3, 1])
        sel.createEl("option", { text: n + " 天", attr: { value: n } });
      this.sel = sel;
      sel.onchange = () => this.layout();
      btn(bar, "縮小時間軸", () => this.zoom(-12), "minus");
      btn(bar, "放大時間軸", () => this.zoom(12), "plus");
      btn(bar, "＋ 新增", () => this.edit(key(new Date()), 600)).addClass(
        "dc-add",
      );
      const box = root.createDiv("dc-box"),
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
      if (this.cols && !this.dragging) this.paint();
    }
    async save(e) {
      const v = this.app.vault;
      try {
        if (e.google) {
          await this.cloud.write(e);
          return true;
        }
        if (e.file)
          await v.process(e.file, (s) => {
            if (parse(s, e.file)?.raw !== e.raw)
              throw Error("行程已變更，請重新開啟");
            return line(e) + s.slice(e.raw.length);
          });
        else {
          if (!v.getAbstractFileByPath(DIR)) await v.createFolder(DIR);
          await v.create(
            DIR + "/" + crypto.randomUUID() + ".md",
            line(e) + "\n\n# 備註\n",
          );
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
      this.initialPosition = false;
      this.first = d;
      this.layout();
    }
    layout() {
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
      for (const { col, d } of this.cols) {
        col.empty();
        const list = this.events
          .concat(this.cloud.items)
          .filter((e) => e.d === d)
          .sort((a, b) => a.a - b.a || b.b - a.b);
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
