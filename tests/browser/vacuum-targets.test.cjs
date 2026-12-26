const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const test = require("node:test");
const { JSDOM } = require("jsdom");

const web = resolve(__dirname, "../../web");
const html = readFileSync(resolve(web, "index.html"), "utf8");
const app = readFileSync(resolve(web, "app.js"), "utf8").replace(/\binit\(\);\s*$/, "");
const rooms = [{ id: "1", name: "Living" }, { id: "2", name: "Bedroom" }];
const online = { available: true, status: "Sweeping", battery: 90 };

function dashboard(t) {
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  const requests = [];
  window.scrollTo = () => {};
  window.vacuumRooms = rooms;
  window.recordAction = async (method, path, body) => {
    requests.push([method, path, JSON.parse(JSON.stringify(body))]);
    return { ok: true };
  };
  window.eval(app + `
    caps = {};
    act = window.recordAction;
    applyLang();
    wireEvents();
    initTabs()("appliances");
    window.updateVacuum = vacuum => renderAll({ vacuum });
    window.buildVacuumRooms = () => buildRoomChips(window.vacuumRooms);
  `);
  const update = window.updateVacuum;
  update(online);
  window.buildVacuumRooms();
  const node = selector => window.document.querySelector(selector);
  const room = id => node(`#roomChips button[data-room-id="${id}"]`);
  const action = name => node(`#vacuumCard [data-vac="${name}"]`);
  const wholeHomeStarts = ["sweep", "mop", "sweep_mop"].map(action);
  return { window, node, room, action, wholeHomeStarts, requests, update };
}

const isHidden = node => Boolean(node.closest("[hidden], .hidden, .tab-hidden"));

test("selecting rooms replaces whole-home starts and sends only the explicitly started room clean", async t => {
  const { node, room, action, wholeHomeStarts, requests } = dashboard(t);
  const all = node("#allRoomsBtn");
  const start = node("#cleanRoomsBtn");
  assert.equal(all.getAttribute("aria-pressed"), "true");
  assert.equal(room("1").getAttribute("aria-pressed"), "false");
  assert.equal(room("2").getAttribute("aria-pressed"), "false");
  assert.equal(isHidden(start), true);
  for (const button of wholeHomeStarts) {
    assert.equal(isHidden(button), false);
    assert.equal(button.matches(":disabled"), false);
  }

  room("1").click();
  room("2").click();
  assert.equal(all.getAttribute("aria-pressed"), "false");
  assert.equal(room("1").getAttribute("aria-pressed"), "true");
  assert.equal(room("2").getAttribute("aria-pressed"), "true");
  for (const button of wholeHomeStarts) {
    assert.equal(isHidden(button), true);
    assert.equal(button.matches(":disabled"), true);
    button.click();
  }
  for (const name of ["pause", "dock"]) {
    assert.equal(isHidden(action(name)), false);
    assert.equal(action(name).matches(":disabled"), false);
  }
  assert.equal(isHidden(start), false);
  assert.equal(start.matches(":disabled"), false);
  assert.deepEqual(requests, []);
  start.click();
  await new Promise(resolve => setImmediate(resolve));
  const command = ["POST", "/api/vacuum/action", { action: "room_sweep", value: "1,2" }];
  assert.deepEqual(requests, [command]);

  all.click();
  assert.equal(all.getAttribute("aria-pressed"), "true");
  assert.equal(room("1").getAttribute("aria-pressed"), "false");
  assert.equal(room("2").getAttribute("aria-pressed"), "false");
  assert.equal(isHidden(start), true);
  for (const button of wholeHomeStarts) {
    assert.equal(isHidden(button), false);
    assert.equal(button.matches(":disabled"), false);
  }
  assert.deepEqual(requests, [command]);
});

test("room selection remains active when the dashboard switches to Farsi", t => {
  const { window, node, room, wholeHomeStarts, requests } = dashboard(t);
  room("2").click();
  node("#langBtn").click();
  assert.equal(window.document.documentElement.lang, "fa");
  assert.equal(node("#allRoomsBtn").getAttribute("aria-pressed"), "false");
  assert.equal(room("1").getAttribute("aria-pressed"), "false");
  assert.equal(room("2").getAttribute("aria-pressed"), "true");
  assert.match(room("2").textContent, /Bedroom/);
  assert.equal(isHidden(node("#cleanRoomsBtn")), false);
  assert.equal(wholeHomeStarts.every(isHidden), true);
  assert.deepEqual(requests, []);
});

test("a status update disables room and whole-home starts while the vacuum is offline", t => {
  const { node, room, wholeHomeStarts, requests, update } = dashboard(t);
  room("1").click();
  update({ ...online, available: false });
  for (const button of [...wholeHomeStarts, node("#cleanRoomsBtn")]) {
    assert.equal(button.matches(":disabled"), true);
    button.click();
  }
  assert.deepEqual(requests, []);
});

test("a removed or renamed target requires a fresh choice before allowing any start", t => {
  const { window, node, room, wholeHomeStarts, requests } = dashboard(t);
  room("1").click();
  window.vacuumRooms = [{ id: "1", name: "Study" }];
  window.buildVacuumRooms();
  assert.ok(node("#vacRoomStatus").textContent);
  assert.equal(node("#allRoomsBtn").getAttribute("aria-pressed"), "false");
  for (const button of [...wholeHomeStarts, node("#cleanRoomsBtn")]) {
    assert.ok(button.disabled);
    button.click();
  }
  room("1").click();
  assert.equal(node("#cleanRoomsBtn").disabled, false);
  window.vacuumRooms = [];
  window.buildVacuumRooms();
  assert.ok(wholeHomeStarts.every(button => button.disabled));
  node("#allRoomsBtn").click();
  assert.ok(wholeHomeStarts.every(button => !button.disabled));
  assert.deepEqual(requests, []);
});

test("a room lookup failure cannot launch a stale room or broaden the target", async t => {
  const { window, node, room, requests, wholeHomeStarts } = dashboard(t);
  room("2").click();
  node("#refreshBtn").click();
  assert.ok(node("#cleanRoomsBtn").disabled);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(wholeHomeStarts.every(button => button.disabled));
  assert.equal(room("2"), null);
  assert.match(node("#vacRoomStatus").textContent, /unavailable/);
  assert.deepEqual(requests, []);
});
