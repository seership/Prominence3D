"use strict";

function setupStage({byId, t, options, share, getTheme}) {
  const canvas = byId("model");
  const scene = byId("scene");
  const orbit = byId("orbit");
  const angleRange = byId("angle");
  const elRange = byId("elevation");
  const zoomRange = byId("zoomRange");
  const playCheck = byId("play");
  const chkB1 = byId("chkB1");
  const chkB2 = byId("chkB2");
  const chkTags = byId("chkTags");
  const chkRings = byId("chkRings");

  const renderers = {
    field: createFieldRenderer(canvas, surfaces),
    "north-arc": createFieldRenderer(canvas, northArcSurfaces, {fitToView: true})
  };

  const clamp = (value, lo, hi) => Math.max(lo, Math.min(value, hi));
  const wrap = a => ((a % 360) + 360) % 360;
  const numeric = (key, fallback) => {
    const number = Number(options.get(key));
    return options.has(key) && Number.isFinite(number) ? number : fallback;
  };

  // Support both ?cam=az,el,zoom and ?az=&el=&z=
  const camParts = (options.get("cam") || "").split(",").map(Number);
  const hasCam = camParts.length >= 2 && camParts.every(Number.isFinite);

  const eventMeta = {
    field: {
      date: "2023-03-07",
      badge: "304 Å",
      hasFlux: true,
      hasTags: true,
      defaults: {azimuth: 24, elevation: 17, zoom: 1, branch: 0, mode: "surface"},
      presets: {
        default: {azimuth: 24, elevation: 17, zoom: 1},
        side: {azimuth: 114, elevation: 10, zoom: 1},
        top: {azimuth: 24, elevation: 82, zoom: 1}
      },
      branches: [
        {zh: "分支 01", en: "Branch 01", meta: "139.95 Mm · 57.8%", legZh: "分支 01 · 139.95 Mm", legEn: "Branch 01 · 139.95 Mm"},
        {zh: "分支 02", en: "Branch 02", meta: "132.97 Mm · 21.8%", legZh: "分支 02 · 132.97 Mm", legEn: "Branch 02 · 132.97 Mm"}
      ],
      info: () => [
        [t("观测时间", "Timestamp"), "2023-03-07 20:25 UTC"],
        [t("波段", "Band"), "304 Å (He II)"],
        [t("观测仪器", "Instruments"), "AIA · EUVI · EUI"],
        [t("分支 01 峰值", "Branch 01 peak"), "139.95 Mm (57.8%)"],
        [t("分支 02 峰值", "Branch 02 peak"), "132.97 Mm (21.8%)"],
        [t("坐标系", "Frame"), "HCI"]
      ],
      summary: () => t(
        "三维发射场由 SDO/AIA、STEREO-A/EUVI 与 Solar Orbiter/EUI 的同期观测联合拟合，橙色与青色区分两个主要连通分支。",
        "The 3D emission field was fitted jointly to near-simultaneous SDO/AIA, STEREO-A/EUVI and Solar Orbiter/EUI observations. Orange and blue identify the two main connected branches."
      )
    },
    "north-arc": {
      date: "2022-09-23",
      badge: "E2-03",
      hasFlux: false,
      hasTags: true,
      defaults: {azimuth: 87, elevation: 7, zoom: 1, branch: 0, mode: "surface"},
      presets: {
        default: {azimuth: 87, elevation: 7, zoom: 1},
        side: {azimuth: 177, elevation: 7, zoom: 1},
        top: {azimuth: 87, elevation: 82, zoom: 1}
      },
      branches: [
        {zh: "发射区 01", en: "Region 01", meta: "72.6% emission", legZh: "发射区 01 · 72.6%", legEn: "Region 01 · 72.6%"},
        {zh: "发射区 02", en: "Region 02", meta: "17.4% emission", legZh: "发射区 02 · 17.4%", legEn: "Region 02 · 17.4%"}
      ],
      info: () => [
        [t("观测日期", "Date"), "2022-09-23 (E2-03)"],
        [t("视角夹角", "Separation"), "165.8°"],
        [t("观测卫星", "Spacecraft"), "SDO/AIA · SolO/EUI"],
        [t("AIA 增亮误差", "AIA NRMSE"), "0.275"],
        [t("EUI 增亮误差", "EUI NRMSE"), "0.290"],
        [t("包络发射量", "Enclosed flux"), "90% (72.6% + 17.4%)"]
      ],
      summary: () => t(
        "SDO 与 Solar Orbiter 观测方向相隔 165.8°。两个主要发射区在默认视角下重叠，切换到侧面视角可见其间的间隙。",
        "SDO and Solar Orbiter observed the eruption 165.8° apart. The two main emitting regions overlap in the default view; the side view shows the gap between them."
      )
    }
  };

  const states = {
    field: {
      azimuth: wrap(hasCam ? camParts[0] : numeric("az", eventMeta.field.defaults.azimuth)),
      elevation: clamp(hasCam ? camParts[1] : numeric("el", eventMeta.field.defaults.elevation), -90, 90),
      zoom: clamp(hasCam && camParts.length >= 3 ? camParts[2] : numeric("z", 1), 0.6, 2.5),
      branch: [1, 2].includes(numeric("b", 0)) ? numeric("b", 0) : 0,
      mode: ["mesh", "flux"].includes(options.get("mode")) ? options.get("mode") : "surface"
    },
    "north-arc": {
      azimuth: eventMeta["north-arc"].defaults.azimuth,
      elevation: eventMeta["north-arc"].defaults.elevation,
      zoom: 1,
      branch: 0,
      mode: "surface"
    }
  };

  let activeEvent = "field";
  let showTags = true;
  let showRings = true;
  let playing = false;
  let lastTime = 0;
  let pending = 0;
  let fluxHome = null;
  let active = true;
  const pointers = new Map();

  const current = () => states[activeEvent];
  const meta = () => eventMeta[activeEvent];
  const isFlux = () => activeEvent === "field" && current().mode === "flux";

  function computeInsets() {
    const narrow = window.innerWidth <= 760;
    const barRect = byId("topbar").getBoundingClientRect();
    const insetTop = barRect.height + 8;
    const insetBottom = narrow ? 72 : 56;
    let insetRight = 16;
    let insetLeft = 16;

    if (!narrow) {
      if (!document.documentElement.classList.contains("panel-closed")) {
        const pRect = byId("panel").getBoundingClientRect();
        if (pRect.width > 0) insetRight = pRect.width + 24;
      }
      const sp = byId("sidePanel");
      if (sp && !sp.hidden) {
        const sRect = sp.getBoundingClientRect();
        if (sRect.width > 0) insetLeft = sRect.width + 24;
      }
    }
    return {insetLeft, insetRight, insetTop, insetBottom};
  }

  function render(now) {
    pending = 0;
    if (!active) return;

    const st = current();
    if (playing && lastTime) {
      st.azimuth = wrap(st.azimuth + Math.min(70, now - lastTime) * 0.021);
    }
    lastTime = playing ? now : 0;

    const az = isFlux() ? wrap(Math.round(st.azimuth / 5) * 5) : wrap(Math.round(st.azimuth));
    const el = isFlux() ? 8 : Math.round(st.elevation);
    const box = scene.getBoundingClientRect();
    const insets = computeInsets();
    let bar = 60;

    if (isFlux()) {
      const i = az / 5;
      const availW = Math.max(200, box.width - insets.insetLeft - insets.insetRight);
      const availH = Math.max(200, box.height - insets.insetTop - insets.insetBottom);
      const w = Math.min(availW, availH * 1.6);
      const h = w / 1.6;
      const cx = (box.width + insets.insetLeft - insets.insetRight) / 2;
      const cy = (box.height + insets.insetTop - insets.insetBottom) / 2;
      orbit.style.width = w + "px";
      orbit.style.height = h + "px";
      orbit.style.left = (cx - w / 2) + "px";
      orbit.style.top = (cy - h / 2) + "px";
      orbit.style.margin = "0";
      orbit.style.backgroundPosition = (i % 8) * 100 / 7 + "% " + Math.floor(i / 8) * 100 / 8 + "%";
      bar = w * 70 / 512;
    } else if (box.width && box.height) {
      const draw = renderers[activeEvent];
      const pose = draw({
        ...st,
        theme: getTheme(),
        showRings,
        showAxes: showRings,
        ...insets
      }, playing || pointers.size > 0);
      if (pose) {
        bar = pose.scale * 50;
        const [p, q] = pose.centers;
        const overlap = Math.hypot(p[0] - q[0], p[1] - q[1]) < 34 * pose.width / box.width;
        pose.centers.forEach(([x, y, z], i) => {
          const tag = byId("tag" + (i + 1));
          const hideTag = !showTags || Boolean(st.branch) || (overlap && z < pose.centers[1 - i][2]);
          tag.hidden = hideTag;
          tag.style.left = (100 * x / pose.width) + "%";
          tag.style.top = (100 * y / pose.height) + "%";
        });
      }
    }

    let length = 50;
    if (bar > box.width * 0.22) { bar *= 0.4; length = 20; }
    if (bar < 36) { bar *= 2; length *= 2; }
    byId("scaleBar").style.width = Math.max(28, Math.round(bar)) + "px";
    byId("scaleText").textContent = length + " Mm";

    angleRange.value = az;
    angleRange.setAttribute("aria-valuetext", az + "°");
    byId("degrees").textContent = String(az).padStart(3, "0") + "°";

    elRange.value = el;
    byId("elOut").textContent = (el >= 0 ? "+" : "") + el + "°";

    zoomRange.value = st.zoom.toFixed(2);
    byId("zoomOut").textContent = st.zoom.toFixed(1) + "×";

    byId("pose").textContent = "HCI · az " + String(az).padStart(3, "0") + "° · el " +
      (el >= 0 ? "+" : "") + el + "°" + (isFlux() ? "" : " · " + st.zoom.toFixed(1) + "×");

    byId("plus").disabled = isFlux() || st.zoom >= 2.5;
    byId("minus").disabled = isFlux() || st.zoom <= 0.6;

    if (playing && active) queue();
  }

  function queue() {
    if (!pending && active) pending = requestAnimationFrame(render);
  }

  function play(on) {
    playing = Boolean(on);
    lastTime = 0;
    playCheck.checked = playing;
    queue();
  }

  function syncInfo() {
    const m = meta();
    const dl = byId("eventInfo");
    dl.innerHTML = "";
    for (const [label, value] of m.info()) {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      dl.append(dt, dd);
    }
    byId("eventSummary").textContent = m.summary();
    byId("eventDate").textContent = m.date;
    byId("srcBadge").textContent = m.badge;

    const [b1, b2] = m.branches;
    byId("lblB1").textContent = t(b1.zh, b1.en);
    byId("lblB2").textContent = t(b2.zh, b2.en);
    byId("metaB1").textContent = activeEvent === "north-arc" ? t("占总发射量 72.6%", "72.6% of emission") : b1.meta;
    byId("metaB2").textContent = activeEvent === "north-arc" ? t("占总发射量 17.4%", "17.4% of emission") : b2.meta;
    byId("legB1Text").textContent = t(b1.legZh, b1.legEn);
    byId("legB2Text").textContent = t(b2.legZh, b2.legEn);
  }

  function sync() {
    const st = current();
    const m = meta();
    const flux = isFlux();

    canvas.hidden = flux;
    orbit.hidden = !flux;
    byId("fluxScale").hidden = !flux;
    byId("zoom").hidden = flux;
    byId("elRow").hidden = flux;
    byId("zoomRow").hidden = flux;
    byId("tagsRow").hidden = flux;
    byId("tag1").hidden = byId("tag2").hidden = flux || !showTags || Boolean(st.branch);

    const fluxBtn = document.querySelector('[data-mode="flux"]');
    fluxBtn.hidden = !m.hasFlux;

    chkB1.disabled = flux;
    chkB2.disabled = flux;
    chkTags.disabled = flux;
    chkRings.disabled = flux;

    chkB1.checked = st.branch === 0 || st.branch === 1;
    chkB2.checked = st.branch === 0 || st.branch === 2;
    chkTags.checked = showTags;
    chkRings.checked = showRings;

    angleRange.max = flux ? 355 : 359;
    angleRange.step = flux ? 5 : 1;
    angleRange.setAttribute("aria-label", t("方位角", "Azimuth"));

    byId("hint").lastElementChild.textContent = flux
      ? t("横向拖动切换投影", "Drag horizontally to scrub projections")
      : t("拖动旋转 · 滚轮缩放 · L 键面板", "Drag to rotate · Scroll to zoom · L for panel");

    scene.setAttribute("aria-label", flux
      ? t("左右方向键切换投影", "Use left and right arrows to step projections")
      : t("方向键旋转，加减键缩放", "Arrow keys rotate, plus and minus zoom"));

    byId("view-note").textContent = flux
      ? t("三视角模型 · 仰角 8° · 72 幅发射投影", "Three-view fit · 72 projections at 8° elevation")
      : activeEvent === "north-arc"
        ? t("双视角模型 · 标出合计贡献 90% 发射量的两个区域", "Two-view fit · Two regions enclosing 90% of emission")
        : t("三视角模型 · 简化等值表面，颜色区分两条分支", "Three-view fit · Simplified surface colored by branch");

    document.querySelectorAll("[data-mode]").forEach(b => {
      const on = b.dataset.mode === st.mode;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
    });

    byId("legB1").hidden = st.branch === 2;
    byId("legB2").hidden = st.branch === 1;

    const presetDefault = document.querySelector('[data-preset="default"]');
    presetDefault.textContent = activeEvent === "north-arc" ? t("叠弧视角", "Arc view") : t("默认", "Default");

    syncInfo();
    queue();
  }

  function changeMode(mode) {
    const st = current();
    if (mode === "flux" && !meta().hasFlux) return;
    if (mode === "flux" && !isFlux()) {
      fluxHome = {branch: st.branch, zoom: st.zoom};
      st.branch = 0;
      st.zoom = 1;
    } else if (mode !== "flux" && isFlux() && fluxHome) {
      Object.assign(st, fluxHome);
    }
    st.mode = mode;
    sync();
  }

  function updateBranchFromChecks(changed) {
    const st = current();
    if (isFlux()) changeMode("surface");
    let b1 = chkB1.checked;
    let b2 = chkB2.checked;
    if (!b1 && !b2) {
      if (changed === 1) b2 = true;
      else b1 = true;
    }
    st.branch = b1 && b2 ? 0 : (b1 ? 1 : 2);
    st.zoom = 1;
    sync();
  }

  function zoom(value) {
    if (isFlux()) return;
    current().zoom = clamp(value, 0.6, 2.5);
    play(false);
    queue();
  }

  function reset() {
    play(false);
    Object.assign(current(), meta().defaults);
    scene.classList.remove("used");
    sync();
  }

  function setPreset(name) {
    const p = meta().presets[name];
    if (!p) return;
    play(false);
    if (isFlux()) changeMode("surface");
    Object.assign(current(), p);
    sync();
  }

  function setEvent(name) {
    if (!renderers[name]) return;
    activeEvent = name;
    play(false);
    sync();
  }

  function setActive(on) {
    active = Boolean(on);
    if (!active) {
      play(false);
      if (pending) { cancelAnimationFrame(pending); pending = 0; }
    } else {
      sync();
    }
  }

  function savePNG() {
    if (isFlux()) {
      const toast = byId("toast");
      toast.textContent = t("请切换至三维表面或网格模式导出 PNG", "Switch to Surface or Mesh mode to export PNG");
      toast.hidden = false;
      setTimeout(() => { toast.hidden = true; }, 2200);
      return;
    }
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext("2d");
    octx.fillStyle = getTheme() === "light" ? "#f6f3ec" : "#080b14";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    const a = document.createElement("a");
    a.download = "prominence3d-" + meta().date + ".png";
    a.href = out.toDataURL("image/png");
    a.click();
  }

  // Pointer drag + pinch zoom
  const distance = () => {
    const [p, q] = pointers.values();
    return Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
  };
  scene.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("button") || pointers.size >= 2) return;
    play(false);
    scene.classList.add("used");
    scene.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  });
  scene.addEventListener("pointermove", e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const st = current();
    if (pointers.size === 2) {
      const old = distance();
      pointers.set(e.pointerId, e);
      if (old > 1) zoom(st.zoom * distance() / old);
    } else {
      const scale = 240 / Math.max(320, scene.clientWidth);
      st.azimuth = wrap(st.azimuth + (e.clientX - prev.clientX) * scale);
      if (!isFlux()) st.elevation = clamp(st.elevation + (e.clientY - prev.clientY) * scale, -90, 90);
      pointers.set(e.pointerId, e);
      queue();
    }
  });
  scene.onlostpointercapture = e => { pointers.delete(e.pointerId); queue(); };
  scene.addEventListener("wheel", e => {
    if (!active || isFlux() || e.ctrlKey) return;
    e.preventDefault();
    scene.classList.add("used");
    zoom(current().zoom * Math.exp(-e.deltaY * 0.001));
  }, {passive: false});

  scene.onkeydown = e => {
    if (e.target !== scene) return;
    const st = current();
    const step = e.shiftKey ? 15 : 5;
    switch (e.key) {
      case "ArrowLeft": st.azimuth = wrap(st.azimuth - step); break;
      case "ArrowRight": st.azimuth = wrap(st.azimuth + step); break;
      case "ArrowUp": if (!isFlux()) st.elevation = Math.min(90, st.elevation + step); break;
      case "ArrowDown": if (!isFlux()) st.elevation = Math.max(-90, st.elevation - step); break;
      case "+": case "=": zoom(st.zoom + 0.2); return;
      case "-": zoom(st.zoom - 0.2); return;
      case "Home": reset(); return;
      default: return;
    }
    e.preventDefault();
    play(false);
    queue();
  };

  // Control bindings
  document.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => changeMode(b.dataset.mode));
  document.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => setPreset(b.dataset.preset));
  chkB1.onchange = () => updateBranchFromChecks(1);
  chkB2.onchange = () => updateBranchFromChecks(2);
  chkTags.onchange = () => { showTags = chkTags.checked; sync(); };
  chkRings.onchange = () => { showRings = chkRings.checked; queue(); };
  playCheck.onchange = () => play(playCheck.checked);
  angleRange.oninput = () => { play(false); current().azimuth = Number(angleRange.value); queue(); };
  elRange.oninput = () => { play(false); current().elevation = Number(elRange.value); queue(); };
  zoomRange.oninput = () => { play(false); current().zoom = Number(zoomRange.value); queue(); };
  byId("plus").onclick = () => zoom(current().zoom + 0.2);
  byId("minus").onclick = () => zoom(current().zoom - 0.2);
  byId("reset").onclick = reset;
  byId("savePNG").onclick = savePNG;
  byId("share").onclick = () => {
    play(false);
    const st = current();
    share({
      mode: st.mode,
      cam: Math.round(st.azimuth) + "," + Math.round(st.elevation) + "," + st.zoom.toFixed(2),
      b: st.branch
    });
  };

  document.addEventListener("visibilitychange", () => { if (document.hidden) play(false); });
  new ResizeObserver(queue).observe(scene);

  if (isFlux()) {
    current().branch = 0;
    current().zoom = 1;
  }

  return {
    sync,
    redraw: queue,
    setEvent,
    setActive,
    reset,
    pause: () => play(false),
    togglePlay: () => play(!playing),
    getEvent: () => activeEvent
  };
}

function setupEvolution({byId, t}) {
  // UTC exposure midpoints on 2023-03-07. The seven local FITS frames are navigation anchors.
  const keyframes = [
    ["19:45:18.580", "日面边缘上方，可以看到一条细小的弧线。", "A slender arch is visible just above the solar limb."],
    ["20:05:42.597", "一条暗带沿着日面延伸，末端在边缘处向上弯起。", "A dark filament curves upward at the edge of the disk."],
    ["20:15:42.581", "暗带末端的下方出现了明亮的细丝。", "Bright strands appear beneath the tip of the filament."],
    ["20:25:42.597", "两条分支逐渐显现。三维模型采用了 20:25 的 AIA 观测和另两颗卫星的同期观测。", "Two branches emerge. The 3D model combines the 20:25 AIA frame with views from two other spacecraft."],
    ["20:35:42.573", "日珥向上延伸，顶部展开，右侧仍有一条细长的弧线连向日面。", "The top spreads out as the prominence rises. A thin arc on the right extends back to the disk."],
    ["20:45:18.580", "靠近日面的位置明显增亮，上方的日珥逐渐变淡。", "The base brightens as the prominence above it grows fainter."],
    ["20:55:42.572", "上方只剩下较暗的丝状结构，日面边缘仍能看到亮带。", "Faint strands remain high above a bright band along the limb."]
  ];
  const observations = [
    "19:45:42.580", "19:46:18.572", "19:46:54.581", "19:47:30.580", "19:48:06.580", "19:48:42.581",
    "19:49:18.580", "19:49:54.581", "19:50:30.588", "19:51:06.581", "19:51:42.572", "19:52:18.580",
    "19:52:54.581", "19:53:30.580", "19:54:06.580", "19:54:42.580", "19:55:18.580", "19:55:54.580",
    "19:56:30.581", "19:57:06.581", "19:57:42.580", "19:58:18.580", "19:58:54.581", "19:59:30.580",
    "20:00:06.580", "20:00:42.580", "20:01:18.580", "20:01:54.582", "20:02:30.581", "20:03:06.581",
    "20:03:42.580", "20:04:18.581", "20:04:54.580", "20:06:06.581", "20:06:42.581", "20:07:18.580",
    "20:07:54.581", "20:08:30.581", "20:09:06.581", "20:09:42.581", "20:10:18.581", "20:10:54.580",
    "20:11:30.581", "20:12:06.580", "20:12:42.580", "20:13:18.580", "20:13:54.581", "20:14:30.588",
    "20:15:06.581", "20:16:18.580", "20:16:54.580", "20:17:30.581", "20:18:06.581", "20:18:42.580",
    "20:19:18.580", "20:19:54.581", "20:20:30.572", "20:21:06.580", "20:21:42.572", "20:22:18.580",
    "20:22:54.576", "20:23:30.584", "20:24:06.574", "20:24:42.581", "20:25:18.580", "20:26:30.581",
    "20:27:06.584", "20:27:42.597", "20:28:18.580", "20:28:54.576", "20:29:30.580", "20:30:06.573",
    "20:30:42.581", "20:31:18.572", "20:31:54.582", "20:32:30.572", "20:33:06.580", "20:33:42.572",
    "20:34:18.580", "20:34:54.575", "20:36:06.573", "20:36:42.580", "20:37:18.573", "20:37:54.589",
    "20:38:30.572", "20:39:06.581", "20:39:42.573", "20:40:18.583", "20:40:54.580", "20:41:30.581",
    "20:42:06.574", "20:42:42.580", "20:43:18.572", "20:43:54.582", "20:44:30.589", "20:45:42.572",
    "20:46:18.584", "20:46:54.576", "20:47:30.580", "20:48:06.573", "20:48:42.584", "20:49:18.573",
    "20:49:54.590", "20:50:30.572", "20:51:06.581", "20:51:42.572", "20:52:18.580", "20:52:54.581",
    "20:53:30.580", "20:54:06.574", "20:54:42.581"
  ];
  const frames = [
    ...keyframes.map(([time], key) => ({time, key})),
    ...observations.map((time, tile) => ({time, tile}))
  ].sort((a, b) => a.time.localeCompare(b.time));
  const anchors = keyframes.map((_, key) => frames.findIndex(f => f.key === key));

  const scene = byId("aia-scene");
  const original = scene.querySelector("img");
  const sheets = new Map();
  const playBtn = byId("aia-play");
  const slider = byId("aia-range");
  const reference = anchors[3];
  const last = frames.length - 1;
  slider.max = last;
  const times = frames.map(({time}) => Date.parse("2023-03-07T" + time + "Z"));

  let index = reference;
  let miniKey = 3;
  let fromStart = true;
  let playing = false;
  let timer;
  let deadline;
  let remaining;

  const thumbnails = keyframes.map(([time], i) => {
    const button = document.createElement("button");
    button.type = "button";
    const preview = document.createElement("span");
    preview.style.backgroundPosition = (100 * i / (keyframes.length - 1)) + "% 50%";
    button.append(preview, time.slice(0, 5));
    button.onclick = () => select(anchors[i]);
    byId("aia-frames").append(button);
    return button;
  });

  // Compact companion chips inside the 3D viewer's optional left strip
  const miniChips = keyframes.map(([time], i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = time.slice(0, 5);
    btn.onclick = () => {
      miniKey = i;
      syncMini();
    };
    byId("miniAiaChips").append(btn);
    return btn;
  });

  function syncMini() {
    const [time, zh, en] = keyframes[miniKey];
    byId("miniAiaImg").style.backgroundPosition = (100 * miniKey / (keyframes.length - 1)) + "% 50%";
    byId("miniAiaTime").textContent = time.slice(0, 5) + " UTC";
    byId("miniAiaDesc").textContent = t(zh, en);
    miniChips.forEach((btn, i) => {
      btn.classList.toggle("on", i === miniKey);
      btn.setAttribute("aria-pressed", i === miniKey);
    });
  }

  function sheetFor({tile}) {
    if (tile === undefined) return original;
    const number = Math.floor(tile / 16);
    if (!sheets.has(number)) {
      const sheet = new Image();
      sheet.className = "sequence-sheet";
      sheet.alt = "";
      sheet.onload = sheet.onerror = imageReady;
      sheet.src = "aia-sequence-" + number + ".webp";
      sheets.set(number, sheet);
      for (const cached of sheets.keys()) {
        if (Math.abs(cached - number) > 1) sheets.delete(cached);
      }
    }
    return sheets.get(number);
  }

  function sync() {
    const {time, key, tile} = frames[index];
    const distance = i => Math.abs(times[i] - times[index]);
    const nearest = anchors.reduce((best, i, k) => distance(i) < distance(anchors[best]) ? k : best, 0);
    const [, zh, en] = keyframes[nearest];
    const image = sheetFor(frames[index]);
    const previous = scene.querySelector("img");
    if (image !== previous) previous.replaceWith(image);
    if (image === original) {
      image.style.objectPosition = (100 * key / (keyframes.length - 1)) + "% 50%";
    } else {
      image.style.left = -(tile % 4) * 100 + "%";
      image.style.top = -Math.floor(tile % 16 / 4) * 100 + "%";
    }
    const failed = image.complete && !image.naturalWidth;
    const label = playing ? t("暂停", "Pause")
      : fromStart ? t("播放全程", "Play all") : t("继续播放", "Resume");
    playBtn.querySelector("span").textContent = label;
    playBtn.querySelector("path").setAttribute("d", playing ? "M5 4H10V20H5ZM14 4H19V20H14Z" : "M6 4L20 12L6 20Z");
    const stamp = time.slice(0, 8);
    scene.setAttribute("aria-label", label + " · " + stamp + " UTC");
    byId("aia-time").dateTime = new Date(times[index]).toISOString();
    byId("aia-time").textContent = stamp;
    let description = t(zh, en);
    if (!image.complete) description = t("正在载入观测图…", "Loading observation…");
    if (failed) description = t("观测图加载失败", "Observation image could not load");
    byId("aia-description").textContent = description;
    byId("aia-index").textContent = (index + 1) + " / " + frames.length;
    byId("aia-prev").disabled = index === 0;
    byId("aia-next").disabled = index === last;
    slider.value = index;
    slider.setAttribute("aria-label", t("观测帧", "Observation frame"));
    slider.setAttribute("aria-valuetext", stamp + " UTC");
    thumbnails.forEach((button, i) => {
      button.setAttribute("aria-pressed", i === key);
      button.setAttribute("aria-label", keyframes[i][0].slice(0, 5) + " UTC" +
        (anchors[i] === reference ? t("，三维重建帧", ", used for 3D reconstruction") : ""));
    });
    syncMini();
  }

  function select(i) {
    playing = false;
    clearTimeout(timer);
    timer = null;
    remaining = undefined;
    index = clamp(i, 0, last);
    fromStart = index === 0 || index === last;
    sync();
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function pause() {
    if (!playing) return;
    playing = false;
    if (timer) remaining = Math.max(0, deadline - performance.now());
    clearTimeout(timer);
    timer = null;
    fromStart = false;
    sync();
  }

  function playFrom(i) {
    if (i === last) return select(last);
    index = i;
    playing = true;
    timer = null;
    sync();
    sheetFor(frames[i + 1]);
    if (i + 12 <= last) sheetFor(frames[i + 12]);
    schedule();
  }

  function schedule() {
    if (!playing || timer || !sheetFor(frames[index]).complete) return;
    const delay = remaining ?? (times[index + 1] - times[index]) / 400;
    remaining = undefined;
    deadline = performance.now() + delay;
    timer = setTimeout(() => playFrom(index + 1), delay);
  }

  function imageReady(event) {
    if (event.target !== scene.querySelector("img")) return;
    sync();
    schedule();
  }

  function togglePlay() {
    if (playing) pause();
    else playFrom(fromStart ? 0 : index);
  }

  original.onload = original.onerror = imageReady;
  scene.onclick = playBtn.onclick = togglePlay;
  byId("aia-prev").onclick = () => select(index - 1);
  byId("aia-next").onclick = () => select(index + 1);
  byId("aia-reference").onclick = () => select(reference);
  slider.oninput = () => select(Number(slider.value));
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  return {sync, pause, togglePlay};
}
