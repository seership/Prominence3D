"use strict";

const byId = id => document.getElementById(id);
const fractions = [...document.querySelectorAll("#fraction button")];
const labels = [...document.querySelectorAll("[data-en]")].map(el => [el, el.textContent]);
const url = new URL(location.href);
let english = (url.searchParams.get("lang") || navigator.language).startsWith("en");
const t = (zh, en) => english ? en : zh;
const signed = x => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
const percent = v => (v * 100).toFixed(1) + "%";
let level = "90";
let angle = 0;
let timer = null;
let drag = null;
const scene = byId("scene");

function rotate(n) {
  angle = ((Math.round(n) % 72) + 72) % 72;
  const x = angle % 8;
  const y = Math.floor(angle / 8);
  byId("orbit").style.backgroundPosition = (x * 100 / 7) + "% " + (y * 100 / 8) + "%";
  byId("degrees").textContent = String(angle * 5).padStart(3, "0") + "°";
  byId("angle").value = angle;
  byId("angle").setAttribute("aria-valuetext", (angle * 5) + "°");
}

function play(on) {
  clearInterval(timer);
  timer = on ? setInterval(() => rotate(angle + 1), 105) : null;
  const label = on ? t("暂停", "Pause") : t("播放", "Play");
  byId("playIcon").setAttribute("d", on ? "M3 2H7V14H3ZM9 2H13V14H9Z" : "M4 2L14 8L4 14Z");
  byId("play").title = label;
  byId("play").setAttribute("aria-label", label);
}

byId("play").onclick = () => play(timer === null);
byId("reset").onclick = () => { play(false); rotate(0); };
byId("angle").oninput = e => { play(false); rotate(Number(e.target.value)); };
scene.onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0) return;
  play(false);
  scene.setPointerCapture(e.pointerId);
  drag = {x: e.clientX, index: angle};
};
scene.onpointermove = e => {
  if (drag && e.isPrimary) rotate(drag.index + 72 * (e.clientX - drag.x) / scene.clientWidth);
};
scene.onlostpointercapture = () => { drag = null; };
document.addEventListener("visibilitychange", () => { if (document.hidden) play(false); });

function updateExperiment() {
  const index = fractions.findIndex(b => b.textContent === level + "%");
  fractions.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
  const {runs, geometry, panels} = experiment;
  const [tp, fp, fn] = panels[level];
  const iou = tp / (tp + fp + fn);
  const baseline = geometry[0] / geometry.reduce((a, b) => a + b);
  const auc = runs.find(r => r.seed === 304).auc;
  const extra = geometry[1] - fp;
  const missed = fn - geometry[2];
  byId("core").style.setProperty("--pos", (60 + 20 * index) + "%");
  byId("core").setAttribute("aria-label", t("发射主体 ", "Emission core ") + level + "%");
  byId("base").textContent = "IoU  " + baseline.toFixed(4);
  byId("score").textContent = "IoU  " + iou.toFixed(4);
  byId("auc").textContent = "ROC AUC  " + auc.toFixed(4);
  byId("gain").textContent = signed(100 * (iou - baseline)) + " pp";
  byId("precision").textContent = percent(tp / (tp + fp));
  byId("recall").textContent = percent(tp / (tp + fn));
  byId("tradeoff").textContent = t(
    "在 " + level + "% 这一档，模型命中 " + tp + " 个目标像素。与几何基线相比，误报减少 " + extra + " 个，漏检增加 " + missed + " 个。",
    "At " + level + "%, the model finds " + tp + " target pixels. Compared with geometry alone, it produces " + extra + " fewer false positives and misses " + missed + " more target pixels."
  );

  const scores = runs.map(r => r.iou[level]);
  const mean = scores.reduce((a, b) => a + b) / scores.length;
  const sd = Math.sqrt(scores.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (scores.length - 1));
  byId("mean").textContent = mean.toFixed(4) + " ± " + sd.toFixed(4);
  byId("wins").textContent = scores.filter(v => v > baseline).length + " / " + scores.length;
  byId("selected").textContent = t("切换累计发射量 · ", "Change fraction · ") + level + "% ↑";
  const rows = byId("rows");
  rows.replaceChildren();
  // Use one symmetric scale across the three fraction settings.
  const maxDelta = Math.max(...runs.flatMap(r => Object.values(r.iou).map(s => Math.abs(s - baseline))));
  for (const run of runs) {
    const row = rows.insertRow();
    const diff = run.iou[level] - baseline;
    for (const text of [run.seed, run.step, run.iou[level].toFixed(4)])
      row.insertCell().textContent = text;
    const marker = document.createElement("span");
    marker.className = "difference";
    const track = document.createElement("span");
    track.className = "track";
    track.style.setProperty("--zero", "50%");
    const bar = document.createElement("i");
    if (diff < 0) bar.className = "negative";
    const w = 50 * Math.abs(diff) / maxDelta;
    bar.style.width = w + "%";
    bar.style.left = (diff < 0 ? 50 - w : 50) + "%";
    track.append(bar);
    marker.append(track, signed(diff * 100));
    row.insertCell().append(marker);
    row.insertCell().textContent = run.auc.toFixed(4);
  }
}

function localize() {
  document.documentElement.lang = english ? "en" : "zh-CN";
  document.title = t("HelioField · 日珥喷发的三维神经场重建", "HelioField · A solar eruption in three dimensions");
  byId("language").textContent = t("English", "中文");
  for (const [el, zh] of labels) el.textContent = t(zh, el.dataset.en);
  play(timer !== null);
  updateExperiment();
}

fractions.forEach(b => b.onclick = () => {
  level = b.textContent.slice(0, -1);
  updateExperiment();
});
byId("language").onclick = () => {
  english = !english;
  localize();
  if (location.protocol.startsWith("http")) {
    const next = new URL(location.href);
    next.searchParams.set("lang", english ? "en" : "zh");
    history.replaceState(null, "", next);
  }
};
rotate(0);
localize();
