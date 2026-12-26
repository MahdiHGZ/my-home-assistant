const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {resolve} = require("node:path");
const test = require("node:test");
const {JSDOM} = require("jsdom");

const read = file => readFileSync(resolve(__dirname, "../../web", file), "utf8");
const script = read("app.js").replace(/\binit\(\);\s*$/, "") + "\n" + read("camera.js");
const settled = () => new Promise(resolve => setImmediate(resolve));
const allowed = {
  private: false, state: "idle", settings: {override: "schedule", windows: []},
  sweep: {state: "idle"}, presence: {intervals: []}, events: [],
  timelapse_frames: 0, timelapse_missed: 0,
};

async function camera(t) {
  const dom = new JSDOM(read("index.html"), {
    url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true,
  });
  const {window} = dom;
  t.after(() => window.close());
  const get = selector => window.document.querySelector(selector);
  const posts = [];
  const replies = [];
  let poll;
  window.setInterval = fn => { poll = fn; };
  window.settings = allowed;
  window.request = async (method, path, body) => {
    if (method === "GET") {
      assert.equal(path, "/api/camera/settings");
      if (!window.settings) throw new Error("offline");
      return window.settings;
    }
    posts.push([path, JSON.parse(JSON.stringify(body))]);
    return new Promise(resolve => replies.push(resolve));
  };
  window.eval(script + `
    api = window.request;
    sseConnected = true;
    window.setMoments = renderMoments;
  `);
  const show = async visible => {
    get("#cameraCard").classList.toggle("tab-hidden", !visible);
    get("#cameraCard").dispatchEvent(new window.Event("camera-visibility"));
    await settled();
  };
  const status = async data => {
    window.settings = data;
    poll();
    await settled();
  };
  get("#cameraStatus").textContent = "Home";
  await show(true);
  assert.deepEqual(posts, [], "Opening Camera never requests an image");
  assert.equal(get("#cameraStatus").textContent, "Home");
  return {get, show, status, posts, replies, window};
}

test("a preview cannot return after leaving the camera, a privacy block, or an unreadable policy", async t => {
  const {get, show, status, posts, replies} = await camera(t);
  for (const policy of [{...allowed, private: true}, {...allowed, state: "private"}, null]) {
    get("#cameraPreviewBtn").click();
    get("#captureBtn").click();
    assert.equal(replies.length, 1);
    await status(policy);
    replies.shift()({jpeg: "AA=="});
    await settled();
    assert.equal(get("#cameraFrame img"), null);
    assert.ok(get("#cameraPreview").hidden);
    assert.ok(get("#cameraActionStatus").textContent);
    assert.ok(get("#captureBtn").disabled && get("#captureFlashBtn").disabled && get("#cameraPreviewBtn").disabled);
    await status(allowed);
  }
  get("#cameraPreviewBtn").click();
  await show(false);
  await show(true);
  replies.shift()({jpeg: "AA=="});
  await settled();
  assert.equal(get("#cameraFrame img"), null);
  assert.equal(posts.length, 4);
  for (const [path] of posts) assert.equal(path, "/api/camera/preview");
});

test("closing removes the temporary image and a late flash response preserves newer saved metadata", async t => {
  const {get, window, status, posts, replies} = await camera(t);
  const preview = async () => {
    get("#cameraPreviewBtn").click();
    replies.shift()({jpeg: "AA=="});
    await settled();
    assert.ok(get("#cameraFrame img"));
    assert.ok(get("#cameraSaved").hidden);
  };
  await preview();
  get("#cameraClosePreview").click();
  assert.equal(get("#cameraFrame img"), null);
  await preview();
  await status({...allowed, private: true});
  assert.equal(get("#cameraFrame img"), null);
  await status(allowed);
  get("#captureFlashBtn").click();
  get("#captureBtn").click();
  assert.deepEqual(posts.slice(2), [["/api/camera/capture", {flash: true}]]);
  window.setMoments({latest: "/moments/newer.jpg", latest_at: 1743945600, count: 3});
  replies.shift()({image: "/moments/older.jpg"});
  await settled();
  assert.equal(get("#momentLatest").dataset.src, "/moments/newer.jpg");
  assert.ok(get("#cameraLastTime").dateTime);
  assert.equal(get("#cameraCount").textContent, "3 moments");
});
