const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const test = require("node:test");
const { JSDOM } = require("jsdom");

const web = resolve(__dirname, "../../web");
const html = readFileSync(resolve(web, "index.html"), "utf8");
const app = readFileSync(resolve(web, "app.js"), "utf8").replace(/\binit\(\);\s*$/, "");
const latest = "/moments/latest.jpg";
const earlier = Array.from({ length: 10 }, (_, index) => `/moments/earlier-${index + 1}.jpg`);

function dashboard(t) {
  const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  const deleted = [];
  window.document.querySelector("#cameraCard").classList.remove("tab-hidden");
  window.recordDeletion = path => deleted.push(path);
  window.eval(app + `
    caps = {};
    deleteMoment = window.recordDeletion;
    applyLang();
    wireEvents();
    window.updateMoments = moments => renderAll({ moments });
  `);
  return { window, deleted, node: selector => window.document.querySelector(selector), update: window.updateMoments };
}

test("the latest capture is separate from the eight unique valid earlier captures", t => {
  const { node, update } = dashboard(t);
  const invalid = ["https://example.org/photo.jpg", "/other/photo.jpg", "/moments/%2e%2e.jpg",
    "/moments/photo.jpg?download=1", "/moments/photo.txt", null];
  update({ count: 11, latest, recent: [latest, ...invalid, earlier[0], latest, ...earlier] });

  const heroLink = node("#momentLatest .gallery-item > a");
  const historyLinks = node("#momentGallery").querySelectorAll(".gallery-item > a");
  assert.equal(heroLink.getAttribute("href"), latest);
  assert.equal(heroLink.target, "_blank");
  assert.equal(heroLink.rel, "noopener");
  assert.equal(heroLink.querySelector("img").getAttribute("src"), latest + "?thumb=1");
  assert.deepEqual(Array.from(historyLinks, link => link.getAttribute("href")), earlier.slice(0, 8));
  const download = node("#momentGallery .img-actions a");
  assert.equal(download.getAttribute("href"), earlier[0] + "?download=1");
  assert.equal(download.hasAttribute("download"), true);
  assert.equal(node("#cameraEmpty").hidden, true);
  assert.equal(node("#cameraHistory").hidden, false);
});

test("count, timestamp and retained gallery controls update in English and Farsi", t => {
  const { node, update } = dashboard(t);
  const date = new Date("2025-04-06T13:20:00.000Z");
  update({ count: 12, latest, latest_at: date.getTime() / 1000, recent: [latest, earlier[0]] });
  const time = node("#cameraLastTime");
  const count = node("#cameraCount");
  const lastPhoto = node("#momentLatest img");
  const earlierPhoto = node("#momentGallery img");
  const download = node("#momentGallery .img-actions a");
  const remove = node("#momentLatest .del");
  const formatTime = language => new Intl.DateTimeFormat(language, { dateStyle: "short", timeStyle: "short" }).format(date);
  assert.equal(time.dateTime, date.toISOString());
  assert.equal(time.textContent, formatTime("en"));
  assert.equal(time.hidden, false);
  assert.equal(count.textContent, "12 moments");
  assert.equal(count.hidden, false);
  assert.equal(lastPhoto.alt, "Latest camera capture");
  assert.equal(earlierPhoto.alt, "Camera capture");
  assert.equal(download.getAttribute("aria-label"), "Download");
  assert.equal(remove.getAttribute("aria-label"), "Hold to delete");

  node("#langBtn").click();
  assert.equal(time.dateTime, date.toISOString());
  assert.equal(time.textContent, formatTime("fa"));
  assert.equal(count.textContent, "۱۲ عکس");
  assert.equal(node("#momentLatest img"), lastPhoto);
  assert.equal(node("#momentGallery img"), earlierPhoto);
  assert.equal(node("#momentGallery .img-actions a"), download);
  assert.equal(node("#momentLatest .del"), remove);
  assert.equal(lastPhoto.alt, "آخرین عکس دوربین");
  assert.equal(earlierPhoto.alt, "عکس دوربین");
  assert.equal(download.getAttribute("aria-label"), "دانلود");
  assert.equal(download.title, "دانلود");
  assert.equal(remove.getAttribute("aria-label"), "برای حذف نگه دارید");
  assert.equal(remove.title, "برای حذف نگه دارید");
});

test("missing or invalid camera metadata clears the gallery states", t => {
  const { node, update } = dashboard(t);
  const time = node("#cameraLastTime");
  const count = node("#cameraCount");
  update({ count: 1, latest, latest_at: 1743945600, recent: [latest] });
  assert.equal(count.textContent, "1 moment");
  assert.equal(node("#cameraHistory").hidden, true);

  update({ count: 1, latest, latest_at: Number.MAX_VALUE, recent: [latest] });
  assert.equal(time.hasAttribute("datetime"), false);
  assert.equal(time.textContent, "");
  assert.equal(time.hidden, true);
  assert.equal(node("#cameraEmpty").hidden, true);

  // The delete flow invalidates the cache before rendering the fresh summary.
  node("#momentLatest").dataset.src = "";
  update({ latest: "/other/photo.jpg", latest_at: 1743945600, recent: ["/moments/photo.txt"] });
  assert.equal(node("#cameraEmpty").hidden, false);
  assert.equal(node("#cameraHistory").hidden, true);
  assert.equal(node("#momentLatest .gallery-item"), null);
  assert.equal(node("#momentGallery .gallery-item"), null);
  assert.equal(time.hasAttribute("datetime"), false);
  assert.equal(count.hidden, true);
  assert.equal(count.textContent, "");
});

test("gallery deletion requires a pointer hold or keyboard confirmation", t => {
  const { window, deleted, node, update } = dashboard(t);
  const timers = new Map();
  const prompts = [];
  let timerId = 0;
  let confirmed = false;
  window.setTimeout = (callback, delay) => {
    timers.set(++timerId, { callback, delay });
    return timerId;
  };
  window.clearTimeout = id => timers.delete(id);
  window.confirm = message => {
    prompts.push(message);
    return confirmed;
  };
  update({ count: 2, latest, recent: [latest, earlier[0]] });
  const remove = node("#momentGallery .del");
  const pointer = type => remove.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));

  pointer("pointerdown");
  pointer("pointerup");
  remove.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1 }));
  assert.equal([...timers.values()].some(timer => timer.delay === 600), false);
  assert.deepEqual(deleted, []);
  assert.deepEqual(prompts, []);

  pointer("pointerdown");
  const scheduled = [...timers.values()].find(timer => timer.delay === 600);
  assert.ok(scheduled);
  timers.clear();
  scheduled.callback();
  pointer("pointerup");
  assert.deepEqual(deleted, [earlier[0]]);

  remove.click();
  assert.deepEqual(prompts, ["Delete this saved photo?"]);
  assert.deepEqual(deleted, [earlier[0]]);
  confirmed = true;
  remove.click();
  assert.deepEqual(deleted, [earlier[0], earlier[0]]);

  pointer("pointerdown");
  update({ count: 1, latest, recent: [latest] });
  [...timers.values()].find(timer => timer.delay === 600).callback();
  assert.equal(deleted.length, 2, "removing the original tile cancels deletion");
});
