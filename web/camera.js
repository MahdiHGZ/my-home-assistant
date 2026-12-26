(() => {
  const root = document.querySelector("#cameraTools");
  if (!root) return;
  const strings = {
    en: {
      previewing: "Getting a fresh frame…", capturing: "Capturing…", checking: "Checking capture policy…",
      newPhoto: "Capture takes a new photo.", ignoring: "Local schedule ignored", empty: "No matches",
      settings: "Camera settings", windows: "Daily private intervals (HH:MM-HH:MM, one per line)",
      override: "Capture policy", schedule: "Follow schedule", private: "Block capture", allow: "Ignore local schedule",
      motion: "Save a moment when motion is detected", cooldown: "Motion cooldown in seconds",
      interval: "Timelapse interval in minutes (0 disables capture)", export: "Download timelapse frames", save: "Save settings",
      ptz: "Check camera movement", unsupported: "Camera movement unavailable", active: "Camera capture active",
      idle: "Camera background capture idle", unavailable: "Camera unavailable", settings_error: "Camera settings unavailable",
      scheduledPrivate: "Camera capture blocked", frames: "Retained frames", missed: "Missed frames", motionEvent: "Motion",
      up: "Tilt up", down: "Tilt down", left: "Pan left", right: "Pan right", saved: "Camera settings saved",
      rule: "When a person is detected", notify: "Gallery notification only", lights_on: "Turn on household lights",
      vacuum_pause: "Pause vacuum", dailyDigest: "Enable daily digest", digest: "View today’s digest",
      search: "Search gallery", searchLabel: "Caption or date", caption: "Caption", saveCaption: "Save caption",
      sweep: "Capture selected angles (2–4 presets)", cancelSweep: "Cancel multi-angle capture",
      running: "Multi-angle capture running", done: "Multi-angle capture complete",
      cancelled: "Multi-angle capture cancelled", failedSweep: "Multi-angle capture failed",
      person: "Person detected", unknown: "Unclassified motion", applied: "Action applied",
      presence: "Presence observations", lastSeen: "Last seen", notDetected: "No person detected", presenceUnknown: "Unknown",

      actionFailed: "Device action failed", digestActions: "Device actions", digestMoments: "Retained moments",
      failed: "Camera request failed", previewAlt: "Fresh camera preview",
    },
    fa: {
      previewing: "دریافت تصویر تازه…", capturing: "در حال ثبت عکس…", checking: "بررسی اجازه ثبت تصویر…",
      newPhoto: "با انتخاب عکس، تصویر تازه‌ای ثبت می‌شود.", ignoring: "برنامه محلی نادیده گرفته می‌شود", empty: "نتیجه‌ای یافت نشد",
      settings: "تنظیمات دوربین", windows: "بازه‌های روزانه حریم خصوصی (HH:MM-HH:MM، هر بازه در یک خط)",
      override: "سیاست ثبت تصویر", schedule: "طبق برنامه", private: "مسدود کردن ثبت تصویر", allow: "نادیده گرفتن برنامه محلی",
      motion: "ذخیره عکس هنگام تشخیص حرکت", cooldown: "فاصله بین هشدارهای حرکت به ثانیه",
      interval: "فاصله ثبت تایم‌لپس به دقیقه (۰ برای غیرفعال کردن)", export: "دریافت فریم‌های تایم‌لپس", save: "ذخیره تنظیمات",
      ptz: "بررسی امکان چرخش دوربین", unsupported: "چرخش دوربین در دسترس نیست", active: "ثبت تصویر فعال است",
      idle: "ثبت تصویر در پس‌زمینه غیرفعال است", unavailable: "دوربین در دسترس نیست", settings_error: "تنظیمات دوربین در دسترس نیست",
      scheduledPrivate: "ثبت تصویر مسدود است", frames: "فریم‌های ذخیره‌شده", missed: "فریم‌های از دست رفته", motionEvent: "حرکت",
      up: "چرخش به بالا", down: "چرخش به پایین", left: "چرخش به چپ", right: "چرخش به راست", saved: "تنظیمات دوربین ذخیره شد",
      rule: "هنگام تشخیص فرد", notify: "فقط اعلان در گالری", lights_on: "روشن کردن چراغ‌های خانه",
      vacuum_pause: "مکث جاروبرقی", dailyDigest: "فعال کردن خلاصه روزانه", digest: "مشاهده خلاصه امروز",
      search: "جست‌وجوی گالری", searchLabel: "شرح یا تاریخ عکس", caption: "شرح عکس", saveCaption: "ذخیره شرح",
      sweep: "ثبت زاویه‌های انتخابی (۲ تا ۴ موقعیت)", cancelSweep: "لغو ثبت چندزاویه‌ای",
      running: "در حال ثبت چندزاویه‌ای", done: "ثبت چندزاویه‌ای کامل شد",
      cancelled: "ثبت چندزاویه‌ای لغو شد", failedSweep: "ثبت چندزاویه‌ای ناموفق بود",
      person: "فرد شناسایی شد", unknown: "حرکت نامشخص", applied: "فرمان اجرا شد",
      presence: "مشاهدات حضور", lastSeen: "آخرین مشاهده", notDetected: "فردی شناسایی نشد", presenceUnknown: "نامشخص",

      actionFailed: "فرمان دستگاه ناموفق بود", digestActions: "فرمان‌های دستگاه‌ها", digestMoments: "عکس‌های ذخیره‌شده",
      failed: "درخواست دوربین ناموفق بود", previewAlt: "پیش‌نمایش تازه دوربین",
    },
  };
  const translate = (key) => strings[document.documentElement.lang === "fa" ? "fa" : "en"][key];
  const localized = new Map();
  function element(tag, parent, key) {
    const node = document.createElement(tag);
    if (key) {
      localized.set(node, key);
      node.textContent = translate(key);
    }
    parent.append(node);
    return node;
  }
  function button(parent, key, run) {
    const node = element("button", parent, key);
    node.type = "button";
    node.className = "pill";
    node.addEventListener("click", async () => {
      node.disabled = true;
      message.textContent = "";
      try {
        await run();
      } catch {
        message.textContent = translate("failed");
      } finally {
        node.disabled = node === probe && (!policy || policy.private);
      }
    });
    return node;
  }
  function field(form, key, tag, options) {
    const row = element("p", form);
    const label = element("label", row);
    element("span", label, key);
    label.append(" ");
    return Object.assign(element(tag, label), options);
  }

  const card = document.querySelector("#cameraCard");
  const actions = document.querySelector("#cameraActions");
  const status = document.querySelector("#cameraActionStatus");
  const previewButton = document.querySelector("#cameraPreviewBtn");
  const preview = document.querySelector("#cameraPreview");
  const frame = document.querySelector("#cameraFrame");
  const saved = document.querySelector("#cameraSaved");
  const message = element("p", root);
  message.setAttribute("role", "status");
  let policy = null;
  let settingsError = false;
  let busy = null;
  let previewVersion = 0;
  let settingsVersion = 0;
  const visible = () => !document.hidden && !card.classList.contains("tab-hidden");

  function clearPreview() {
    previewVersion++;
    frame.replaceChildren();
    preview.hidden = true;
    saved.hidden = false;
  }

  function paintActions() {
    const unavailable = lastStatus?.camera?.reason === "unconfigured";
    const blocked = unavailable || !policy || policy.private;
    for (const button of actions.children) {
      button.disabled = Boolean(blocked || busy);
      button.classList.toggle("pending", busy === button);
    }
    const label = unavailable ? "unavailable" : settingsError ? "settings_error"
      : !policy ? "checking" : policy.private ? "scheduledPrivate"
      : busy === previewButton ? "previewing" : busy ? "capturing"
      : !preview.hidden ? "newPhoto" : policy.settings.override === "allow" ? "ignoring" : null;
    const notice = label ? translate(label) : "";
    if (status.textContent !== notice) status.textContent = notice;
    status.classList.toggle("warning", Boolean(unavailable || settingsError || policy?.private));
    if (frame.firstChild) frame.firstChild.alt = translate("previewAlt");
  }

  document.querySelector("#cameraClosePreview").addEventListener("click", () => {
    clearPreview();
    paintActions();
    previewButton.focus({preventScroll: true});
  });

  async function requestImage(button) {
    if (button.disabled || busy || !visible() || !policy || policy.private) return;
    const focused = document.activeElement === button;
    busy = button;
    const version = ++previewVersion;
    paintActions();
    try {
      if (button === previewButton) {
        const data = await api("POST", "/api/camera/preview", {});
        if (version !== previewVersion || !visible() || !policy || policy.private) return;
        const image = new Image();
        image.alt = translate("previewAlt");
        image.src = "data:image/jpeg;base64," + data.jpeg;
        frame.replaceChildren(image);
        saved.hidden = true;
        preview.hidden = false;
      } else {
        await api("POST", "/api/camera/capture", { flash: button.id === "captureFlashBtn" });
        clearPreview();
        toast(t("captured"), "good");
        // A newer capture or deletion may already have arrived via the status stream.
        if (!sseConnected) setTimeout(pollStatus, 250);
      }
    } catch (error) {
      if (version !== previewVersion) return;
      clearPreview();
      toast(error.message || translate("failed"), "bad");
      if (visible()) load(false);
    } finally {
      busy = null;
      paintActions();
      if (focused && visible() && document.activeElement === document.body) button.focus({preventScroll: true});
    }
  }
  for (const button of actions.children) button.addEventListener("click", () => requestImage(button));

  function disclosure(key, icon) {
    const section = element("details", root);
    section.className = "maint";
    const summary = element("summary", section);
    summary.innerHTML = svgFor(icon);
    element("span", summary, key);
    return section;
  }

  const search = disclosure("search", "search");
  const details = disclosure("settings", "sliders");
  const form = element("div", details);
  const state = element("p", form);
  state.className = "hint";
  const windows = field(form, "windows", "textarea", {rows: 3, dir: "ltr"});
  windows.style.maxWidth = "100%";
  const override = field(form, "override", "select", {});
  for (const key of ["schedule", "private", "allow"]) {
    element("option", override, key).value = key;
  }
  const motion = field(form, "motion", "input", {type: "checkbox"});
  const cooldown = field(form, "cooldown", "input", {type: "number", min: 15, max: 3600});
  const interval = field(form, "interval", "input", {type: "number", min: 0, max: 1440});
  const rule = field(form, "rule", "select", {});
  for (const key of ["notify", "lights_on", "vacuum_pause"]) {
    element("option", rule, key).value = key;
  }
  const dailyDigest = field(form, "dailyDigest", "input", {type: "checkbox"});
  const save = button(form, "save", async () => {
    if (!cooldown.reportValidity() || !interval.reportValidity()) return;
    savingSettings = true;
    settingsVersion++;
    loadingSettings = false;
    const data = await api("POST", "/api/camera/settings", {
      windows: windows.value.split("\n").map(line => line.trim()).filter(Boolean).map(line => line.split("-").map(t => t.trim())),
      override: override.value,
      motion: motion.checked,
      cooldown_seconds: Number(cooldown.value),
      timelapse_minutes: Number(interval.value),
      presence_rule: rule.value,
      daily_digest: dailyDigest.checked,
    }).finally(() => { savingSettings = false; });
    refresh(data);
    message.textContent = translate("saved");
  });
  save.disabled = true;
  const archive = element("a", form, "export");
  archive.href = "/api/camera/timelapse.zip";
  archive.hidden = true;
  const digestText = element("div", form);
  const digest = button(form, "digest", async () => {
    const data = await api("GET", "/api/camera/digest");
    const count = Object.values(data.device_actions).reduce((sum, value) => sum + value, 0);
    digestText.replaceChildren(
      `${data.date} · ${translate("digestMoments")} ${data.moments.length} · ${translate("digestActions")} ${count}`,
    );
    const photos = element("div", digestText);
    photos.className = "gallery";
    for (const moment of data.moments) {
      const path = "/moments/" + moment.name;
      if (!isMomentPath(path)) continue;
      const tile = momentTile(path);
      if (moment.caption) {
        const image = tile.querySelector("img");
        delete image.dataset.i18nAlt;
        image.alt = moment.caption;
      }
      photos.append(tile);
    }
  });
  digest.hidden = true;
  const sweepState = element("p", form);
  const cancelSweep = button(form, "cancelSweep", () => api("POST", "/api/camera/sweep/cancel", {}));
  cancelSweep.hidden = true;
  const movement = element("div", form);
  const probe = button(form, "ptz", async () => {
    if (!policy || policy.private) return;
    for (const node of movement.children) localized.delete(node);
    movement.replaceChildren();
    const data = await api("GET", "/api/camera/ptz");
    if (!visible() || !policy || policy.private) return;
    if (!data.supported) {
      element("p", movement, "unsupported");
      return;
    }
    for (const direction of ["up", "down", "left", "right"]) {
      button(movement, direction, () => api("POST", "/api/camera/ptz", {direction}));
    }
    const selected = [];
    for (const [preset, name] of Object.entries(data.presets || {})) {
      const label = element("label", movement);
      const checkbox = element("input", label);
      checkbox.type = "checkbox";
      selected.push({preset, checkbox});
      label.append(name, " ");
      const go = button(movement, null, () => api("POST", "/api/camera/ptz", {preset}));
      go.textContent = name;
    }
    if (selected.length >= 2) {
      button(movement, "sweep", async () => {
        const presets = selected.filter(item => item.checkbox.checked).map(item => item.preset);
        await api("POST", "/api/camera/sweep", {presets});
        await load(false);
      });
    }
  });
  probe.disabled = true;
  const presence = element("details", form);
  presence.hidden = true;
  element("summary", presence, "presence");
  const lastSeen = element("p", presence);
  const intervals = element("ul", presence);
  const events = element("ul", form);
  const queryRow = element("div", search);
  queryRow.className = "camera-query";
  const query = field(queryRow, "searchLabel", "input", {type: "search", maxLength: 240});
  const searchButton = button(queryRow, "search", find);
  query.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) searchButton.click();
  });
  const results = element("ul", search);
  results.className = "camera-results";
  let searchSequence = 0;
  async function find() {
    const sequence = ++searchSequence;
    const data = await api("GET", "/api/camera/search?q=" + encodeURIComponent(query.value));
    if (sequence !== searchSequence) return;
    for (const node of results.querySelectorAll("label span, button, li")) localized.delete(node);
    results.replaceChildren();
    if (!data.matches.length) element("li", results, "empty");
    for (const item of data.matches) {
      const path = "/moments/" + item.name;
      if (!isMomentPath(path)) continue;
      const row = element("li", results);
      const link = element("a", row);
      link.href = path;
      link.textContent = item.name;
      link.target = "_blank";
      link.rel = "noopener";
      const caption = field(row, "caption", "input", {maxLength: 240, value: item.caption});
      const submit = element("button", row, "saveCaption");
      submit.type = "button";
      submit.className = "pill";
      submit.addEventListener("click", async () => {
        try {
          await api("POST", "/api/camera/caption", {name: item.name, caption: caption.value});
          await find();
        } catch {
          message.textContent = translate("failed");
        }
      });
    }
  }
  search.addEventListener("toggle", () => {
    if (search.open) find().catch(() => { message.textContent = translate("failed"); });
  });

  let loadingSettings = false;
  let savingSettings = false;

  function refresh(data) {
    policy = { ...data, private: data.private || data.state === "private" };
    settingsError = false;
    probe.disabled = policy.private;
    if (policy.private) {
      clearPreview();
      for (const node of movement.children) localized.delete(node);
      movement.replaceChildren();
    }
    paintActions();
    if (!details.open) return;
    const label = policy.private ? "scheduledPrivate" : data.state;
    state.textContent = `${translate(label)} · ${translate("frames")} ${data.timelapse_frames} · ${translate("missed")} ${data.timelapse_missed}`;
    archive.hidden = !data.timelapse_frames;
    digest.hidden = !data.settings.daily_digest;
    if (digest.hidden) digestText.textContent = "";
    cancelSweep.hidden = data.sweep.state !== "running";
    sweepState.textContent = data.sweep.state === "idle" ? ""
      : translate(data.sweep.state === "failed" ? "failedSweep" : data.sweep.state);
    presence.hidden = !data.presence.intervals.length;
    lastSeen.textContent = data.presence.last_seen
      ? `${translate("lastSeen")} · ${data.presence.last_seen.replace("T", " ")}` : "";
    intervals.replaceChildren();
    for (const interval of data.presence.intervals.slice(0, 10)) {
      const key = {person: "person", not_detected: "notDetected", unknown: "presenceUnknown"}[interval.state];
      const start = interval.started.replace("T", " ");
      const end = interval.last_observed.replace("T", " ");
      element("li", intervals).textContent = `${translate(key)} · ${start}${start === end ? "" : " – " + end}`;
    }
    events.replaceChildren();
    for (const event of data.events) {
      const row = element("li", events);
      const link = element("a", row);
      if (isMomentPath(event.moment)) link.href = event.moment;
      link.textContent = `${translate(event.kind === "person" ? "person" : "unknown")} · ${event.time.replace("T", " ")}`;
      if (event.outcome === "applied") row.append(" · " + translate("applied"));
      if (event.outcome === "failed") row.append(" · " + translate("actionFailed"));
    }
  }
  async function load(populateForm) {
    const version = ++settingsVersion;
    loadingSettings = true;
    if (populateForm) save.disabled = true;
    try {
      const data = await api("GET", "/api/camera/settings");
      if (version !== settingsVersion || !visible()) return;
      if (populateForm) {
        windows.value = data.settings.windows.map(row => row.join("-")).join("\n");
        override.value = data.settings.override;
        motion.checked = data.settings.motion;
        cooldown.value = data.settings.cooldown_seconds;
        interval.value = data.settings.timelapse_minutes;
        rule.value = data.settings.presence_rule;
        dailyDigest.checked = data.settings.daily_digest;
        save.disabled = false;
      }
      refresh(data);
    } catch {
      if (version !== settingsVersion) return;
      settingsError = true;
      policy = null;
      probe.disabled = true;
      movement.replaceChildren();
      clearPreview();
      paintActions();
      state.textContent = translate("settings_error");
    } finally {
      if (version === settingsVersion) loadingSettings = false;
    }
  }
  details.addEventListener("toggle", () => {
    if (details.open) load(true);
  });
  function onVisibility() {
    settingsVersion++;
    for (const button of card.querySelectorAll(".hold-btn.holding")) button.dispatchEvent(new Event("pointercancel"));
    clearPreview();
    policy = null;
    settingsError = false;
    paintActions();
    if (visible()) load(details.open && save.disabled);
  }
  card.addEventListener("camera-visibility", onVisibility);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", clearPreview);
  setInterval(() => {
    if (visible() && !loadingSettings && !savingSettings) load(details.open && save.disabled);
  }, 5000);
  new MutationObserver(() => {
    for (const [node, key] of localized) node.textContent = translate(key);
    if (policy) refresh(policy);
    else paintActions();
  }).observe(document.documentElement, {attributes: true, attributeFilter: ["lang"]});
})();
