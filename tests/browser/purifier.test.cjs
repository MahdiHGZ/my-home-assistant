const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const test = require("node:test");
const { JSDOM } = require("jsdom");

const web = resolve(__dirname, "../../web");
const html = readFileSync(resolve(web, "index.html"), "utf8");
const app = readFileSync(resolve(web, "app.js"), "utf8").replace(/\binit\(\);\s*$/, "");
const capabilityOptions = (firstValue, names) => names.map((name, index) => ({ name, value: firstValue + index }));
const online = {
  available: true, power: "ON", mode: "Sleep", fan_level: "Medium", screen_brightness: "Brightest",
  anion: "ON", child_lock: "OFF", buzzer: "ON", favorite_speed: 1200,
};

function dashboard(t) {
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  const requests = [];
  window.purifierCapabilities = {
    purifier_modes: capabilityOptions(0, ["Auto", "Sleep", "Favorite", "Manual"]),
    fan_levels: capabilityOptions(1, ["Low", "Medium", "High"]),
    screen_brightness: capabilityOptions(0, ["Off", "Bright", "Brightest"]),
    favorite_speed: { min: 200, max: 2300, step: 50 },
  };
  window.recordAction = async (method, path, body) => {
    requests.push([method, path, JSON.parse(JSON.stringify(body))]);
    return window.pending;
  };
  window.eval(app + `
    caps = window.purifierCapabilities;
    act = window.recordAction;
    applyLang();
    wireEvents();
    window.updatePurifier = purifier => renderAll({ purifier });
  `);
  const card = window.document.querySelector("#airCard");
  const control = (kind, value) => card.querySelector(`[data-air-${kind}="${value}"]`);
  const pressed = kind => Array.from(card.querySelectorAll(`[data-air-${kind}][aria-pressed="true"]`),
    button => button.getAttribute(`data-air-${kind}`));
  return { window, card, requests, control, pressed, update: window.updatePurifier };
}

test("purifier mode and screen controls reflect status and send independent commands", t => {
  const { requests, control, pressed, update } = dashboard(t);
  update(online);
  assert.deepEqual(pressed("power"), ["on"]);
  assert.deepEqual(pressed("mode"), ["1"]);
  assert.deepEqual(pressed("fan"), ["2"]);
  assert.deepEqual(pressed("screen"), ["2"]);
  assert.deepEqual(pressed("toggle"), ["anion", "buzzer"]);
  assert.equal(control("power", "off").getAttribute("aria-pressed"), "false");
  assert.equal(control("screen", "0").getAttribute("aria-pressed"), "false");

  control("mode", "3").click();
  assert.deepEqual(pressed("screen"), ["2"]);
  control("screen", "0").click();
  assert.deepEqual(requests, [
    ["POST", "/api/purifier/action", { action: "mode", value: 3 }],
    ["POST", "/api/purifier/action", { action: "screen", value: 0 }],
  ]);
  update({ ...online, mode: "Manual", screen_brightness: "Off" });
  assert.deepEqual(pressed("mode"), ["3"]);
  assert.deepEqual(pressed("screen"), ["0"]);
});

test("purifier controls clear stale selections offline and recover from fresh status", t => {
  const { card, requests, control, pressed, update } = dashboard(t);
  const buttons = card.querySelectorAll("[data-air-power], [data-air-mode], [data-air-fan], [data-air-screen], [data-air-toggle]");
  const speed = card.querySelector("#airFavSpeed");
  update(online);
  update({ ...online, available: false });
  for (const button of buttons) {
    assert.equal(button.disabled, true);
    assert.notEqual(button.getAttribute("aria-pressed"), "true");
    button.click();
  }
  assert.equal(speed.disabled, true);
  assert.equal(card.querySelector("#airSpeedValue").textContent.trim(), "—");
  assert.deepEqual(requests, []);

  update({ ...online, power: "OFF", mode: "Favorite", fan_level: "High", screen_brightness: "Bright",
    anion: "OFF", child_lock: "ON", buzzer: "OFF", favorite_speed: 1400 });
  for (const button of buttons) assert.equal(button.disabled, false);
  assert.equal(speed.disabled, false);
  assert.equal(speed.value, "1400");
  assert.deepEqual(pressed("power"), ["off"]);
  assert.deepEqual(pressed("mode"), ["2"]);
  assert.deepEqual(pressed("fan"), ["3"]);
  assert.deepEqual(pressed("screen"), ["1"]);
  assert.deepEqual(pressed("toggle"), ["child_lock"]);

  update({ ...online, child_lock: null });
  const childLock = control("toggle", "child_lock");
  assert.equal(childLock.disabled, true);
  assert.notEqual(childLock.getAttribute("aria-pressed"), "true");
  assert.equal(control("toggle", "anion").disabled, false);
  childLock.click();
  control("screen", "2").click();
  assert.deepEqual(requests, [["POST", "/api/purifier/action", { action: "screen", value: 2 }]]);
});

test("favorite speed updates its localized live reading while dragging and sends only on change", t => {
  const { window, card, requests, control, pressed, update } = dashboard(t);
  const speed = card.querySelector("#airFavSpeed");
  const readout = card.querySelector("#airSpeedValue");
  update(online);
  assert.ok(readout.matches("output, [aria-live='polite'], [role='status']"));
  assert.ok(readout.textContent.includes(new Intl.NumberFormat("en").format(1200)));
  assert.match(control("screen", "2").textContent, /Brightest/);

  window.document.querySelector("#langBtn").click();
  assert.equal(window.document.documentElement.lang, "fa");
  assert.match(control("screen", "2").textContent, /خیلی روشن/);
  assert.deepEqual(pressed("screen"), ["2"]);
  assert.deepEqual(pressed("mode"), ["1"]);
  assert.ok(readout.textContent.includes(new Intl.NumberFormat("fa").format(1200)));

  speed.value = "1500";
  speed.dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.ok(readout.textContent.includes(new Intl.NumberFormat("fa").format(1500)));
  assert.deepEqual(requests, []);
  speed.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert.deepEqual(requests, [["POST", "/api/purifier/action", { action: "favorite_speed", value: 1500 }]]);
});

test("favorite speed prevents overlapping writes and reconciles status arriving during a write", async t => {
  const { window, card, requests, update } = dashboard(t);
  const speed = card.querySelector("#airFavSpeed");
  const change = value => {
    speed.value = value;
    speed.dispatchEvent(new window.Event("input"));
    speed.dispatchEvent(new window.Event("change"));
  };
  let finish;
  window.pending = new Promise(resolve => { finish = resolve; });
  update(online);
  change(1250);
  change(1300);
  assert.equal(speed.value, "1250");
  assert.equal(requests.length, 1);
  update({ ...online, favorite_speed: 1400 });
  finish({ ok: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(speed.value, "1400");
  assert.equal(card.querySelector("#airSpeedValue").value, "1,400");

  window.pending = Promise.resolve(null);
  change(1450);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 2);
  assert.equal(speed.value, "1400");
});
