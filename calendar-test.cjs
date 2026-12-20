let moveRequest,
  moveStatus = 204;
const assert = require("node:assert/strict");
const fs = require("node:fs");
const calls = [];
const Stub = class {};
const requestUrl = async (opts) => {
  const u = new URL(opts.url);
  calls.push({ method: opts.method, path: u.pathname });
  if (u.pathname.endsWith("/move")) {
    moveRequest = opts;
    return { status: moveStatus };
  }
  if (opts.method !== "GET") return { status: 204 };
  if (u.pathname.endsWith("calendarList"))
    return {
      status: 200,
      json: {
        items: [
          {
            id: "private",
            primary: true,
            accessRole: "owner",
            backgroundColor: "#112233",
          },
          {
            id: "team@example.test",
            summary: "Team",
            backgroundColor: "#445566",
            accessRole: "owner",
          },
          { id: "shared", accessRole: "reader" },
        ],
      },
    };
  const date = new Date();
  date.setHours(10, 0, 0, 0);
  return {
    status: 200,
    json: {
      items: [
        {
          id: "same",
          etag: "abc",
          summary: "event",
          start: { dateTime: date.toISOString() },
          end: { dateTime: new Date(+date + 3600000).toISOString() },
        },
      ],
    },
  };
};
const Cloud = new Function(
  "require",
  "module",
  fs.readFileSync("main.js", "utf8") + ";return Cloud",
)(
  (name) =>
    name === "crypto"
      ? require(name)
      : {
          Plugin: Stub,
          Modal: Stub,
          ItemView: Stub,
          MarkdownRenderChild: Stub,
          PluginSettingTab: Stub,
          requestUrl,
        },
  {},
);
(async () => {
  const c = new Cloud({});
  c.session = { until: Infinity, multi: true };
  await c.pull();
  assert.equal(c.calendars.length, 2);
  assert.equal(c.items.length, 1);
  assert.equal(c.items[0].hue, "#112233");
  c.calendars[1].enabled = true;
  await c.pull();
  assert.equal(c.items.length, 2);
  const event = c.items[1];
  assert.equal(event.hue, "#445566");
  await c.write({ ...event, id: null, etag: null });
  await c.write(event);
  await c.write(event, true);
  const path = "/calendar/v3/calendars/team%40example.test/events";
  assert.deepEqual(
    calls.filter((x) => x.method !== "GET"),
    [
      { method: "POST", path },
      { method: "PATCH", path: path + "/same" },
      { method: "DELETE", path: path + "/same" },
    ],
  );
  c.calendars[1].enabled = false;
  await assert.rejects(c.write(event, true));
  assert(!calls.some((x) => x.path.includes("shared")));
  console.log("Calendar isolation PASS");
  const values = new Map();
  const plugin = {
    app: {
      loadLocalStorage: (k) => values.get(k),
      saveLocalStorage: (k, v) => values.set(k, v),
    },
  };
  const next = new Cloud(plugin);
  next.session = { until: Infinity, multi: true, shared: true };
  await next.pull();
  const [main, own, foreign] = next.calendars;
  assert(foreign.readOnly);
  assert(!foreign.enabled);
  const original = next.items[0];
  await assert.rejects(next.move(original, foreign.id));
  await assert.rejects(next.move(original, main.id));
  await assert.rejects(next.move({ ...original, etag: "changed" }, own.id));
  await assert.rejects(next.move({ ...original, locked: true }, own.id));
  const before = calls.length;
  await next.move(original, own.id);
  assert(own.enabled);
  assert.deepEqual(
    calls.slice(before).filter((x) => x.method !== "GET"),
    [
      {
        method: "POST",
        path: "/calendar/v3/calendars/primary/events/same/move",
      },
    ],
  );
  assert.equal(moveRequest.headers["If-Match"], original.etag);
  assert.equal(
    new URL(moveRequest.url).searchParams.get("destination"),
    own.id,
  );
  assert(!moveRequest.body);
  moveStatus = 412;
  await assert.rejects(
    next.move(
      next.items.find((x) => x.calendar === own.id),
      main.id,
    ),
    /雲端已變更/,
  );
  assert.equal(
    new URL(moveRequest.url).searchParams.get("destination"),
    "private",
  );
  moveStatus = 204;
  next.change(own, false);
  console.log("Move destination, read-only and conflict checks PASS");
  next.change(main, false);
  next.change(foreign, true, "#123456");
  await next.pull();
  assert.equal(next.items.length, 1);
  assert(next.items[0].locked);
  assert.equal(next.items[0].hue, "#123456");
  await assert.rejects(next.write({ ...next.items[0], locked: false }, true));
  await assert.rejects(
    next.write({ ...next.items[0], locked: false, id: null }),
  );
  assert(!calls.some((x) => x.path.includes("shared") && x.method !== "GET"));
  assert(
    [...values.keys()].every(
      (k) => !k.includes("shared") && !k.includes("private"),
    ),
  );
  const reload = new Cloud(plugin);
  reload.session = { until: Infinity, multi: true, shared: true };
  await reload.pull();
  assert(!reload.calendars[0].enabled);
  assert.equal(reload.items[0].calendar, "shared");
  assert.equal(reload.items[0].hue, "#123456");
  reload.change(reload.calendars[2], false);
  await reload.pull();
  assert.equal(reload.items.length, 0);
  console.log("Persistence and shared calendar write protection PASS");
})();
