const assert = require("node:assert/strict");
const fs = require("node:fs");
const calls = [];
const Stub = class {};
const requestUrl = async (opts) => {
  const u = new URL(opts.url);
  calls.push({ method: opts.method, path: u.pathname });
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
  () => ({
    Plugin: Stub,
    Modal: Stub,
    ItemView: Stub,
    MarkdownRenderChild: Stub,
    PluginSettingTab: Stub,
    requestUrl,
  }),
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
})();
