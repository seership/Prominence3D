"use strict";

const byId = id => document.getElementById(id);
const options = new URLSearchParams(location.search);
const labels = [...document.querySelectorAll("[data-en]")].map(el => [el, el.textContent]);
const imageLabels = [...document.querySelectorAll("[data-alt-en]")].map(el => [el, el.alt]);
let english = (options.get("lang") || navigator.language).startsWith("en");
const t = (zh, en) => english ? en : zh;
const signed = x => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
const percent = v => (v * 100).toFixed(1) + "%";

// ---------- theme & header metrics ----------
const getTheme = () => document.documentElement.dataset.theme === "light" ? "light" : "dark";

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("hf.theme", theme); } catch (e) {}
  stage.redraw();
}

function updateBarHeight() {
  const h = Math.ceil(byId("topbar").getBoundingClientRect().height);
  if (h > 0) document.documentElement.style.setProperty("--bar-h", h + "px");
}

// ---------- right floating control panel ----------
const menuBtn = byId("menuBtn");
function isPanelOpen() {
  return !document.documentElement.classList.contains("panel-closed");
}
function setPanelOpen(open) {
  document.documentElement.classList.toggle("panel-closed", !open);
  menuBtn.setAttribute("aria-expanded", String(open));
  stage.redraw();
}
menuBtn.setAttribute("aria-expanded", String(isPanelOpen()));
menuBtn.onclick = () => setPanelOpen(!isPanelOpen());

// ---------- left floating companion panel ----------
const sidePanel = byId("sidePanel");
const sideToggle = byId("sidePanelToggle");
let userClosedArcObs = false;

function setSidePanel(open) {
  const is3D = currentTab === "field" || currentTab === "north-arc";
  const show = Boolean(open) && is3D;
  sidePanel.hidden = !show;
  sideToggle.checked = show;
  byId("sideArcObs").hidden = currentTab !== "north-arc";
  byId("sideQuickAia").hidden = currentTab !== "field";
  byId("spOpenFull").hidden = currentTab !== "field";
  byId("spTitle").textContent = currentTab === "north-arc"
    ? t("双视角观测对照", "Two-view observations")
    : t("70 分钟 AIA 序列", "70-minute AIA series");
  stage.redraw();
}

sideToggle.onchange = () => {
  if (currentTab === "north-arc" && !sideToggle.checked) userClosedArcObs = true;
  setSidePanel(sideToggle.checked);
};
byId("spClose").onclick = () => {
  if (currentTab === "north-arc") userClosedArcObs = true;
  setSidePanel(false);
};
byId("openEvolutionBtn").onclick = () => setTab("evolution");
byId("spOpenFull").onclick = e => { e.preventDefault(); setTab("evolution"); };

// ---------- toast & share ----------
let toastTimer;
function showToast(msg) {
  const toast = byId("toast");
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2200);
}

async function share(camera) {
  const link = new URL(location.protocol.startsWith("http") ? location.origin + location.pathname : "https://seership.github.io/Prominence3D/");
  link.search = new URLSearchParams({
    tab: currentTab,
    theme: getTheme(),
    lang: t("zh", "en"),
    ...camera,
    seed: selected.seed,
    level,
    compare: errors ? "error" : "light",
    layout: split ? "split" : "pair",
    wipe: wipe.value
  });
  const url = link.toString();
  const out = byId("shareOut");
  out.value = url;
  out.hidden = false;
  try {
    await navigator.clipboard.writeText(url);
    showToast(t("已复制当前视角链接", "View link copied to clipboard"));
  } catch {
    out.select();
    showToast(t("链接已生成，可手动复制", "Link ready to copy below"));
  }
}

// ---------- validation (5 runs + EUVI holdout comparator) ----------
const {runs, geometry, controls} = experiment;
const baseline = geometry[0] / geometry.reduce((a, b) => a + b);
const levels = ["85", "90", "95"];
let level = levels.includes(options.get("level")) ? options.get("level") : "90";
let selected = runs.find(r => r.seed === Number(options.get("seed"))) || runs.find(r => r.seed === 304);
let errors = options.get("compare") === "error";
let split = options.get("layout") === "split";
const wipe = byId("wipe");
if (options.has("wipe")) wipe.value = options.get("wipe");
const comparison = byId("comparison");

function control(parent, label, key, value, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.dataset[key] = value;
  b.onclick = action;
  parent.append(b);
}

for (const bar of document.querySelectorAll(".levels")) {
  for (const fraction of levels) {
    control(bar, fraction + "%", "fraction", fraction, () => {
      level = fraction;
      errors = true;
      updateValidation();
    });
  }
}
for (const run of runs) {
  control(byId("seeds"), run.seed, "seed", run.seed, () => {
    selected = run;
    updateValidation();
  });
}
document.querySelectorAll("[data-compare]").forEach(b => b.onclick = () => {
  errors = b.dataset.compare === "error";
  updateValidation();
});
byId("layout").onclick = () => { split = !split; updateValidation(); };
wipe.oninput = () => comparison.style.setProperty("--split", wipe.value + "%");
wipe.oninput();

function panelImage(el, source, index, columns, label) {
  el.style.setProperty("--src", "url(" + source + ")");
  el.style.setProperty("--cols", columns * 100 + "%");
  el.style.setProperty("--pos", index * 100 / (columns - 1) + "%");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", label);
  el.nextElementSibling.textContent = label;
}

function compare() {
  const main = selected.seed === 304;
  const file = main ? "comparison.webp" : "seed-" + selected.seed + ".webp";
  const index = levels.indexOf(level);
  comparison.classList.toggle("split", split);
  comparison.classList.toggle("error", errors);
  byId("layout").textContent = split ? t("并排查看", "Side by side") : t("拖动对比", "Drag to compare");
  wipe.setAttribute("aria-label", t("拖动分隔线", "Image divider"));
  byId("error-legend").hidden = !errors;
  byId("light-legend").hidden = errors;
  panelImage(byId("before"), "comparison.webp", errors ? 2 : 0, 6,
    errors ? t("几何基线", "Geometry") : t("EUVI 观测", "EUVI observation"));
  panelImage(byId("after"), file, errors ? (main ? 3 : 1) + index : (main ? 1 : 0), main ? 6 : 4,
    errors ? t("发射主体 ", "Core ") + level + "%" : t("双视角预测", "Prediction"));
}

const maxDelta = Math.max(...runs.flatMap(r => Object.values(r.iou).map(s => Math.abs(s - baseline))));
const rows = runs.map(run => {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "row";
  row.innerHTML = '<span></span><span></span><span></span><span class="difference"><i class="track"><i></i></i><span></span></span><span></span><span>↓</span>';
  row.children[0].textContent = run.seed;
  row.children[1].textContent = run.step;
  row.children[4].textContent = run.auc.toFixed(4);
  row.onclick = () => {
    selected = run;
    errors = true;
    updateValidation();
    byId("holdout").scrollIntoView({behavior: "smooth", block: "nearest"});
  };
  byId("rows").append(row);
  return row;
});

function updateValidation() {
  document.querySelectorAll("[data-seed]").forEach(b => {
    const on = +b.dataset.seed === selected.seed;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  document.querySelectorAll("[data-fraction]").forEach(b => {
    const on = b.dataset.fraction === level;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  document.querySelectorAll("[data-compare]").forEach(b => {
    const on = errors === (b.dataset.compare === "error");
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  compare();
  const [tp, fp, fn] = selected.counts[level];
  const iou = selected.iou[level];
  const gain = 100 * (iou - baseline);
  const scores = runs.map(r => r.iou[level]);
  const mean = scores.reduce((a, b) => a + b) / scores.length;
  const sd = Math.sqrt(scores.reduce((sum, s) => sum + (s - mean) ** 2, 0) / (scores.length - 1));
  const wins = scores.filter(v => v > baseline).length;
  byId("mean").textContent = mean.toFixed(4) + " ± " + sd.toFixed(4);
  byId("average").textContent = mean.toFixed(4);
  byId("wins").textContent = wins + " / " + scores.length;
  byId("baseline").textContent = baseline.toFixed(4);
  byId("base").textContent = t("几何基线 ", "Geometry ") + baseline.toFixed(4);
  byId("score").textContent = iou.toFixed(4);
  byId("gain").className = "mono " + (gain >= 0 ? "positive" : "negative");
  byId("gain").textContent = signed(gain) + t(" 个百分点", " pp vs geometry");
  byId("precision").textContent = percent(tp / (tp + fp));
  byId("recall").textContent = percent(tp / (tp + fn));
  byId("auc").textContent = selected.auc.toFixed(4);
  byId("tradeoff").textContent = t(
    "种子 " + selected.seed + "，累计发射量 " + level + "%。命中 " + tp + " 个目标像素；与几何基线相比，误报减少 " + (geometry[1] - fp) + " 个，漏检增加 " + (fn - geometry[2]) + " 个。",
    "Seed " + selected.seed + ", " + level + "% cutoff. The prediction overlaps " + tp + " target pixels, with " + (geometry[1] - fp) + " fewer false positives and " + (fn - geometry[2]) + " more misses than the geometric baseline."
  );
  rows.forEach((row, i) => {
    const diff = scores[i] - baseline;
    const cell = row.children[3];
    row.setAttribute("aria-pressed", runs[i].seed === selected.seed);
    row.children[2].textContent = scores[i].toFixed(4);
    cell.classList.toggle("positive", diff >= 0);
    cell.classList.toggle("negative", diff < 0);
    cell.lastElementChild.textContent = signed(diff * 100);
    const width = 50 * Math.abs(diff) / maxDelta;
    const bar = cell.firstElementChild.firstElementChild;
    bar.style.width = width + "%";
    bar.style.left = (diff < 0 ? 50 - width : 50) + "%";
  });
  updateControls();
}

function updateControls() {
  if (!controls || !byId("controls-kpis")) return;
  const d = controls.decomposition;
  const sLen = controls.scores.length;
  const sNet = controls.scores.network;
  const g0 = controls.masks.find(m => m.name === "G0");
  const n90 = controls.masks.find(m => m.name === "N90");
  const kpis = [
    {
      label: t("双方均在 U 内的正负样本对", "Positive–negative pairs within U"),
      value: (d.shared_pair_fraction * 100).toFixed(2) + "%",
      sub: `A_all ≈ ${d.fixed_auc_floor.toFixed(4)} + ${d.shared_pair_fraction.toFixed(4)} · A_U`
    },
    {
      label: t("支撑域内 AUC（L / B）", "AUC within U (L / B)"),
      value: `${sLen.in_auc.toFixed(3)} / ${sNet.in_auc.toFixed(3)}`,
      sub: t("L 为均匀发射对照", "L assumes uniform emission")
    },
    {
      label: t("目标亮度秩相关 ρ（617 个像素）", "Brightness rank correlation ρ (617 px)"),
      value: `${sLen.rho_h.toFixed(3)} → ${sNet.rho_h.toFixed(3)}`,
      sub: t("L 与 B 的 Spearman 秩相关", "Spearman correlation for L and B")
    },
    {
      label: t("轮廓 IoU（G0 / N90）", "Silhouette IoU (G0 / N90)"),
      value: `${g0.iou.toFixed(4)} / ${n90.iou.toFixed(4)}`,
      sub: t("[-2,2]² 共 25 种平移：N90 高于 G3 19 次，高于 G0 6 次", "25 shifts in [-2,2]²: N90 > G3 in 19, > G0 in 6")
    }
  ];
  byId("controls-kpis").innerHTML = kpis.map(item =>
    `<div class="ctrl-kpi"><span>${item.label}</span><strong class="mono">${item.value}</strong><small>${item.sub}</small></div>`
  ).join("");

  const maskHeader = [
    t("轮廓", "Mask"), t("体素", "Voxels"), t("面积", "Area"),
    t("命中", "Hits"), "IoU"
  ];
  byId("controls-masks").innerHTML =
    `<div class="mini-row mini-head">${maskHeader.map(h => `<span>${h}</span>`).join("")}</div>` +
    controls.masks.map(m =>
      `<div class="mini-row${m.name === "G0" || m.name === "N90" ? " hi" : ""}">` +
      `<span>${m.name}</span><span>${m.voxels.toLocaleString("en-US")}</span>` +
      `<span>${m.area}</span><span>${m.hits}</span><span>${m.iou.toFixed(4)}</span></div>`
    ).join("");

  const scoreHeader = [
    t("评分", "Score"), t("外 AUC", "Off AUC"), t("内 AUC", "U AUC"),
    t("内 AP", "U AP"), "ρ(H)"
  ];
  const scoreNames = {
    length: t("均匀长度 L", "Path length L"),
    network: t("神经场 B", "Neural field B"),
    voxel: t("体素积分 B_grid", "Voxel grid")
  };
  byId("controls-scores").innerHTML =
    `<div class="mini-row mini-head">${scoreHeader.map(h => `<span>${h}</span>`).join("")}</div>` +
    ["length", "network", "voxel"].map(k => {
      const s = controls.scores[k];
      return `<div class="mini-row${k === "network" ? " hi" : ""}">` +
        `<span>${scoreNames[k]}</span><span>${s.off_auc.toFixed(5)}</span>` +
        `<span>${s.in_auc.toFixed(3)}</span><span>${s.in_ap.toFixed(3)}</span>` +
        `<span>${s.rho_h.toFixed(3)}</span></div>`;
    }).join("");

  byId("controls-note").textContent = t(
    "日面外区域共有 41,796 个像素，投影支撑域 U 包含 1,100 个像素，几何约束决定了 99.07% 的正负样本对得分。均匀发射对照 L 在 U 内区分目标与背景的 AUC 较高；在 617 个可达目标像素（H = U ∩ T）上，L 与神经发射场 B 的亮度 Spearman 秩相关系数分别为 0.283 和 0.659，精确体素积分与 128 点射线采样相差小于 0.001。",
    "The off-limb region contains 41,796 pixels, and the projected support U covers 1,100 pixels, fixing 99.07% of positive–negative pairs. The uniform-emission control L achieves a higher AUC for target classification within U; on the 617 accessible target pixels (H = U ∩ T), Spearman brightness correlation is 0.283 for L and 0.659 for the neural field B, with exact voxel integration agreeing with 128-sample ray marching within 0.001."
  );
}

// ---------- image lightbox dialog ----------
const imgZoom = byId("imgZoom");
document.querySelectorAll(".obs-card").forEach(card => {
  card.onclick = () => {
    const [zhTitle, enTitle] = card.dataset.zoomTitle.split("|");
    const img = card.querySelector("img");
    byId("zoomTitle").textContent = t(zhTitle, enTitle);
    byId("zoomImg").src = card.dataset.zoomSrc;
    byId("zoomImg").alt = img.alt;
    byId("zoomNote").textContent = img.alt;
    imgZoom.showModal();
  };
});
byId("zoomClose").onclick = () => imgZoom.close();
imgZoom.onclick = e => { if (e.target === imgZoom) imgZoom.close(); };

// ---------- setup 3D stage & evolution player ----------
const stage = setupStage({byId, t, options, share, getTheme});
const evolution = setupEvolution({byId, t});

// ---------- tabs & event switcher ----------
const validTabs = ["field", "north-arc", "evolution", "validation"];
let currentTab = "field";

function resolveInitialTab() {
  const fromQuery = options.get("tab");
  if (validTabs.includes(fromQuery)) return fromQuery;
  const h = location.hash.replace(/^#/, "");
  if (h === "runs" || h === "holdout" || h === "controls") return "validation";
  if (validTabs.includes(h)) return h;
  return "field";
}

function setTab(tab, updateHash = true) {
  if (!validTabs.includes(tab)) tab = "field";
  currentTab = tab;
  const is3D = tab === "field" || tab === "north-arc";

  document.body.classList.toggle("page-mode", !is3D);
  byId("view").hidden = !is3D;
  byId("stageControls").hidden = !is3D;
  byId("legend").hidden = !is3D;
  byId("stageCredits").hidden = !is3D;
  byId("page-evolution").hidden = tab !== "evolution";
  byId("page-validation").hidden = tab !== "validation";
  byId("shareOut").hidden = true;

  document.querySelectorAll(".sitenav a[data-tab]").forEach(a => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  if (is3D) {
    evolution.pause();
    stage.setEvent(tab);
    stage.setActive(true);
    byId("sidePanelLabel").textContent = tab === "north-arc"
      ? t("双视角观测对照", "Two-view observations")
      : t("70 分钟 AIA 序列", "70-minute AIA series");
    if (tab === "north-arc") {
      setSidePanel(!userClosedArcObs && window.innerWidth > 900);
    } else {
      setSidePanel(false);
    }
  } else {
    stage.setActive(false);
    setSidePanel(false);
    if (tab !== "evolution") evolution.pause();
  }

  if (updateHash && location.hash !== "#" + tab) {
    try {
      history.replaceState(null, "", location.pathname + location.search + "#" + tab);
    } catch {
      location.hash = tab;
    }
  }
  updateBarHeight();
  if (is3D) stage.redraw();
  if (tab === "validation" && (location.hash === "#holdout" || location.hash === "#controls")) {
    const target = byId(location.hash.slice(1));
    if (target) requestAnimationFrame(() => target.scrollIntoView({block: "start"}));
  }
}

document.querySelectorAll(".sitenav a[data-tab]").forEach(a => {
  a.onclick = e => {
    e.preventDefault();
    setTab(a.dataset.tab);
  };
});
document.querySelectorAll("[data-goto]").forEach(el => {
  el.onclick = e => {
    e.preventDefault();
    setTab(el.dataset.goto);
  };
});

function toggleEvent() {
  setTab(currentTab === "north-arc" ? "field" : "north-arc");
}
byId("prevEvent").onclick = toggleEvent;
byId("nextEvent").onclick = toggleEvent;
byId("eventDate").onclick = toggleEvent;

// ---------- i18n ----------
function translate() {
  document.documentElement.lang = t("zh-CN", "en");
  document.title = t("Prominence3D · 日珥喷发的三维重建", "Prominence3D · A solar eruption in three dimensions");
  byId("language").textContent = t("English", "中文");
  for (const [element, zh] of labels) element.textContent = t(zh, element.dataset.en);
  for (const [element, zh] of imageLabels) element.alt = t(zh, element.dataset.altEn);
  document.querySelectorAll("[data-tip]").forEach(el => {
    const tip = el.dataset.tip.split("|")[t(0, 1)];
    el.title = tip;
    el.setAttribute("aria-label", tip);
  });
  byId("sidePanelLabel").textContent = currentTab === "north-arc"
    ? t("双视角观测对照", "Two-view observations")
    : t("70 分钟 AIA 序列", "70-minute AIA series");
  byId("spTitle").textContent = currentTab === "north-arc"
    ? t("双视角观测对照", "Two-view observations")
    : t("70 分钟 AIA 序列", "70-minute AIA series");
  stage.sync();
  evolution.sync();
  updateValidation();
}

byId("language").onclick = () => {
  english = !english;
  translate();
  if (location.protocol.startsWith("http")) {
    const next = new URL(location.href);
    next.searchParams.set("lang", t("zh", "en"));
    history.replaceState(null, "", next);
  }
};

byId("themeToggle").onclick = () => setTheme(getTheme() === "light" ? "dark" : "light");

// ---------- keyboard shortcuts ----------
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  if (e.key === "l" || e.key === "L") {
    if (currentTab === "field" || currentTab === "north-arc") {
      e.preventDefault();
      setPanelOpen(!isPanelOpen());
    }
  } else if (e.key === "h" || e.key === "H") {
    if (currentTab === "field" || currentTab === "north-arc") {
      e.preventDefault();
      stage.reset();
    }
  } else if (e.key === " ") {
    if (currentTab === "field" || currentTab === "north-arc") {
      e.preventDefault();
      stage.togglePlay();
    } else if (currentTab === "evolution") {
      e.preventDefault();
      evolution.togglePlay();
    }
  } else if (e.key === "1") {
    setTab("field");
  } else if (e.key === "2") {
    setTab("north-arc");
  } else if (e.key === "3") {
    setTab("evolution");
  } else if (e.key === "4") {
    setTab("validation");
  }
});

window.addEventListener("hashchange", () => setTab(resolveInitialTab(), false));

// ---------- bootstrap ----------
new ResizeObserver(() => {
  updateBarHeight();
  stage.redraw();
}).observe(byId("topbar"));

// The scale bar changes width with the camera, even at a fixed viewport size.
const legend = byId("legend");
const credits = byId("stageCredits");
const footerObserver = new ResizeObserver(() => {
  const fits = legend.getBoundingClientRect().right + 12 <= credits.getBoundingClientRect().left;
  credits.style.visibility = fits ? "" : "hidden";
});
for (const el of [legend, credits, document.documentElement]) footerObserver.observe(el);

updateBarHeight();
setTab(resolveInitialTab(), false);
translate();
