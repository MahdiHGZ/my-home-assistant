/* Exercise touch and wide-screen layouts against the real demo HTTP server. */
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const {createInterface} = require("node:readline");
const {resolve} = require("node:path");
const {chromium} = require("playwright-core");

// A page can fit the viewport while a card's overflow hides its own controls.
async function checkControls(page) {
  const issues = await page.evaluate(() => {
    const errors = [];
    if (document.documentElement.scrollWidth > innerWidth) errors.push("page overflow");
    const targets = "button, a.pill, a.img-btn, input[type=range], select, summary";
    for (const el of document.querySelectorAll(targets)) {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const label = el.id || el.textContent.trim() || el.className;
      const bounds = el.closest(".card, header, nav")?.getBoundingClientRect();
      if (bounds && (box.left < bounds.left - 1 || box.right > bounds.right + 1)) {
        errors.push(label + " clipped");
      }
      if (innerWidth <= 600 && (box.height < 43.5 || box.width < 43.5)) errors.push(label + " undersized");
    }
    return errors;
  });
  assert.deepEqual(issues, []);
}

async function checkPurifier(page, touch) {
  const sleep = page.locator('[data-air-mode="1"]');
  const displayOff = page.locator('[data-air-screen="0"]');
  for (const control of [sleep, displayOff]) {
    assert.ok(await control.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const bottom = innerWidth <= 600 ? document.querySelector("nav").getBoundingClientRect().top : innerHeight;
      return bounds.top >= document.querySelector("header").getBoundingClientRect().bottom && bounds.bottom <= bottom;
    }), "Sleep and display off are fully visible when the purifier opens");
  }
  // Alternate between bedtime and daytime for successive languages.
  const bedtime = (await sleep.getAttribute("aria-pressed")) === "false";
  const mode = bedtime ? sleep : page.locator('[data-air-mode="0"]');
  const screen = bedtime ? displayOff : page.locator('[data-air-screen="1"]');
  const activate = button => touch ? button.tap() : button.press("Enter");
  const selected = button => button.evaluate(el => el.getAttribute("aria-pressed") === "true");
  await activate(mode);
  await page.waitForFunction(el => el.getAttribute("aria-pressed") === "true", await mode.elementHandle());
  assert.equal(await selected(screen), false, "Changing mode leaves the display alone");
  await activate(screen);
  await page.waitForFunction(el => el.getAttribute("aria-pressed") === "true", await screen.elementHandle());
  assert.ok(await selected(mode), "Changing the display leaves the mode alone");
}

async function checkCamera(page, touch) {
  const latest = page.locator("#momentLatest img");
  const previous = await latest.getAttribute("src");
  const count = await page.locator("#cameraCount").textContent();
  const activate = selector => touch ? page.locator(selector).tap() : page.locator(selector).press("Enter");
  await page.locator("#cameraPreviewBtn:enabled").waitFor();
  await activate("#cameraPreviewBtn");
  await page.locator("#cameraFrame img").waitFor();
  assert.ok(await latest.isHidden(), "Saved image is distinct from unsaved preview");
  assert.equal(await page.locator("#cameraCount").textContent(), count);
  assert.ok(await page.evaluate(() => {
    const top = document.querySelector("header").getBoundingClientRect().bottom;
    const bottom = innerWidth <= 600 ? document.querySelector("nav").getBoundingClientRect().top : innerHeight;
    return ["#cameraFrame img", "#captureBtn", "#cameraClosePreview"].every(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return rect.top >= top && rect.bottom <= bottom;
    });
  }), "Preview, close and capture fit together");
  await checkControls(page);
  await activate("#captureBtn");
  await page.waitForFunction(previous => {
    const latest = document.querySelector("#momentLatest img");
    return latest && latest.getAttribute("src") !== previous && !document.querySelector("#cameraFrame img");
  }, previous);
  assert.ok(await page.locator("#momentGallery img").evaluateAll(images =>
    images.length && images.every(img => img.src !== document.querySelector("#momentLatest img").src)
  ), "Earlier shots exclude the latest capture");
}

async function checkVacuumRooms(page, touch) {
  const activate = selector => touch ? page.locator(selector).tap() : page.locator(selector).press("Enter");
  await activate('#roomChips [data-room-id="2"]');
  assert.ok(await page.locator("#cleanRoomsBtn").isVisible());
  assert.equal(await page.locator(".vacuum-actions .whole-home:visible").count(), 0);
  await checkControls(page);
  const sent = page.waitForRequest(request => request.url().endsWith("/api/vacuum/action"));
  await activate("#cleanRoomsBtn");
  assert.deepEqual((await sent).postDataJSON(), {action: "room_sweep", value: "2"});
  await page.locator("#overviewPause:not([hidden])").waitFor({state: "attached"});
  await activate('#vacuumCard [data-vac="dock"]');
  await page.locator("#overviewPause[hidden]").waitFor({state: "attached"});
  await activate("#allRoomsBtn");
  assert.equal(await page.locator(".vacuum-actions .whole-home:visible").count(), 3);
}

async function checkPhone(page) {
  const nav = name => page.locator(`[data-tab="${name}"]`);
  const home = nav("home");
  await checkControls(page);
  assert.ok(await page.locator("#statAir").evaluate(card => {
    const quick = card.querySelector("#overviewAirPower");
    const link = card.querySelector(".stat-link");
    const button = quick.getBoundingClientRect(), status = link.getBoundingClientRect();
    return quick.getAttribute("aria-label") && quick.querySelector("svg")
      && button.top < status.bottom && button.bottom > status.top;
  }), "Named quick action stays beside the reading");
  await page.locator('[data-overview-device="air"]').tap();
  assert.ok(await page.evaluate(() => {
    const heading = document.querySelector("#airCard h2");
    const top = heading.getBoundingClientRect().top;
    return document.activeElement === heading && top >= document.querySelector("header").getBoundingClientRect().bottom
      && top < document.querySelector("nav").getBoundingClientRect().top;
  }), "Purifier opens in view with heading focus");
  await checkPurifier(page, true);
  await page.locator("#airCard .device-jump").tap();
  assert.ok(await page.locator("#vacuumCard h2").evaluate(el => el === document.activeElement));
  assert.ok(await page.evaluate(() => document.querySelector(".dpad .left").getBoundingClientRect().x
    < document.querySelector(".dpad .right").getBoundingClientRect().x));
  await checkControls(page);
  assert.ok(await page.locator(".vacuum-actions").evaluate(group =>
    new Set([...group.children].filter(button => !button.hidden).map(button => button.offsetTop)).size === 2
  ), "Vacuum actions fit in two rows");

  for (const tab of ["lights", "rooms", "camera"]) {
    await nav(tab).tap();
    if (tab === "camera") await checkCamera(page, true);
    if (tab === "rooms") {
      const controls = page.locator(".room-device .btn-row").first();
      await controls.waitFor();
      assert.ok(await controls.evaluate(row => [...row.children].every(button =>
        button.offsetTop === row.firstElementChild.offsetTop)), "Room controls stay together");
    }
    await page.locator("main details:visible").evaluateAll(items => items.forEach(item => item.open = true));
    await checkControls(page);
  }
  const del = page.locator("#momentLatest .del");
  assert.ok(await del.evaluate(button => {
    const color = () => getComputedStyle(button).backgroundColor;
    const before = color();
    button.dispatchEvent(new PointerEvent("pointerdown", {isPrimary: true}));
    const holding = color();
    button.dispatchEvent(new PointerEvent("pointercancel"));
    return before !== holding && before === color();
  }), "Camera delete has a visible, cancellable hold cue");
  await home.tap();
}

async function checkDesktop(page) {
  await page.locator("[data-tab='appliances']").tap();
  await page.setViewportSize({width:1280, height:800});
  await page.waitForFunction(() => getComputedStyle(document.querySelector("nav")).flexDirection === "column");
  await checkControls(page);
  assert.ok(await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const nav = box("nav"), main = box("main");
    const air = box("#airCard"), vacuum = box("#vacuumCard");
    const rail = document.documentElement.dir === "rtl" ? nav.left >= main.right : nav.right <= main.left;
    return rail && air.top === vacuum.top && (air.right <= vacuum.left || vacuum.right <= air.left);
  }), "Desktop rail and both appliances fit side by side");
  await checkVacuumRooms(page, false);
  await checkPurifier(page, false);
  for (const [tab, left, right] of [
    ["lights", ".lighting-targets", ".lighting-controls"],
    ["camera", ".camera-controls", ".camera-media"],
  ]) {
    await page.locator(`[data-tab="${tab}"]`).tap();
    if (tab === "camera") await checkCamera(page, false);
    await checkControls(page);
    assert.ok(await page.evaluate(([a, b]) => {
      const first = document.querySelector(a).getBoundingClientRect();
      const second = document.querySelector(b).getBoundingClientRect();
      return first.top === second.top && (first.right <= second.left || second.right <= first.left);
    }, [left, right]), tab + " uses both desktop columns");
  }
  await page.locator("[data-tab='home']").tap();
}

async function verify() {
  const server = spawn(process.env.COUKAB_PYTHON || "python", ["main.py","--demo","--web-port","0"],
    {cwd:resolve(__dirname,"../.."), stdio:["ignore","ignore","pipe"]});
  const exited = once(server,"exit");
  const lines = createInterface({input:server.stderr});
  let browser;
  const deadline = setTimeout(()=>server.kill(),90000);
  try {
    let url;
    for await (const line of lines) {
      const match = line.match(/Web interface: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) {url=match[1];break;}
    }
    assert.ok(url,"The hardware-free demo started");
    browser = await chromium.launch(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:"chrome"});
    const page = await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
    await page.route("https://fonts.googleapis.com/**", route => route.abort());
    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector("#statVacuum .stat-line").textContent.includes("94"));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    const started = await page.request.post(url+"/api/vacuum/action",{data:{action:"sweep"}});
    assert.ok(started.ok(), "The demo accepted the cleaning command");
    const pause = page.locator("#overviewPause");
    await pause.waitFor({state:"visible"});
    await pause.press("Enter");
    await page.waitForFunction(()=>document.querySelector("#statVacuum .stat-line").textContent.includes("Paused"));
    const advanced = page.locator("#overviewAdvanced");
    await checkControls(page);
    await advanced.press("Enter");
    assert.equal(await page.evaluate(()=>document.activeElement.closest("details")?.id),"s20Details");
    await page.locator("[data-tab='home']").tap();
    assert.equal(await advanced.evaluate(el=>el===document.activeElement),true);
    await checkPhone(page);
    await page.locator("#langBtn").tap();
    assert.deepEqual(await page.evaluate(()=>[document.documentElement.dir,document.documentElement.scrollWidth]),["rtl",320]);
    await checkPhone(page);
    await checkDesktop(page);
    await page.locator("#langBtn").click();
    await checkDesktop(page);
    console.log("Verified English and Farsi controls, touch targets, keyboard focus and desktop layout.");
  } finally {
    clearTimeout(deadline);
    if (browser) await browser.close();
    server.kill();
    await exited;
  }
}
verify().catch(err=>{console.error(err);process.exitCode=1;});
