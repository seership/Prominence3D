"use strict";

const byId = id => document.getElementById(id);
const options = new URLSearchParams(location.search);
const labels = [...document.querySelectorAll("[data-en]")].map(el => [el, el.textContent]);
let english = (options.get("lang") || navigator.language).startsWith("en");
const t = (zh,en) => english ? en : zh;
const signed = x => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
const percent = v => (v*100).toFixed(1)+"%";
const {runs,geometry} = experiment;
const baseline = geometry[0] / geometry.reduce((a,b) => a+b);
const levels = ["85","90","95"];
let level = levels.includes(options.get("level")) ? options.get("level") : "90";
let selected = runs.find(r => r.seed === Number(options.get("seed"))) || runs.find(r => r.seed === 304);
let errors = options.get("compare") === "error";
let split = options.get("layout") === "split";
const wipe = byId("wipe");
if (options.has("wipe")) wipe.value = options.get("wipe");
const comparison = byId("comparison");
let toastTimer;

async function share(camera) {
  const link = new URL("https://lsyhub.github.io/HelioField/");
  link.search = new URLSearchParams({...camera,lang:t("zh","en"),seed:selected.seed,level,
    compare:errors?"error":"light",layout:split?"split":"pair",wipe:wipe.value});
  try {
    await navigator.clipboard.writeText(link.toString());
    const toast = byId("toast");
    toast.textContent = t("已复制当前视角和实验设置","View and experiment settings copied");
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {toast.hidden = true;}, 2200);
  } catch {
    prompt(t("复制当前视图链接","Copy this view link"),link.toString());
  }
}

function control(parent, label, key, value, action) {
  const b = document.createElement("button");
  b.textContent = label;
  b.dataset[key] = value;
  b.onclick = action;
  parent.append(b);
}

for (const bar of document.querySelectorAll(".levels")) {
  for (const fraction of levels) {
    control(bar,fraction+"%","fraction",fraction,() => {
      level = fraction;
      errors = true;
      update();
    });
  }
}
for (const run of runs) {
  control(byId("seeds"),run.seed,"seed",run.seed,() => {selected = run; update();});
}
document.querySelectorAll("[data-compare]").forEach(b => b.onclick = () => {
  errors = b.dataset.compare === "error";
  update();
});
byId("layout").onclick = () => {split = !split; update();};
wipe.oninput = () => comparison.style.setProperty("--split",wipe.value+"%");
wipe.oninput();

function panel(el, source, index, columns, label) {
  el.style.setProperty("--src", "url("+source+")");
  el.style.setProperty("--cols",columns*100+"%");
  el.style.setProperty("--pos",index*100/(columns-1)+"%");
  el.setAttribute("role","img");
  el.setAttribute("aria-label",label);
  el.nextElementSibling.textContent = label;
}

function compare() {
  const main = selected.seed === 304;
  const file = main ? "comparison.webp" : "seed-"+selected.seed+".webp";
  const index = levels.indexOf(level);
  comparison.classList.toggle("split",split);
  comparison.classList.toggle("error",errors);
  byId("layout").textContent = split ? t("并排查看","Side by side") : t("拖动对比","Drag to compare");
  wipe.setAttribute("aria-label",t("拖动分隔线","Image divider"));
  byId("error-legend").hidden = !errors;
  byId("light-legend").hidden = errors;
  panel(byId("before"),"comparison.webp",errors ? 2 : 0,6,
    errors ? t("几何基线","Geometry") : t("EUVI 观测","EUVI observation"));
  panel(byId("after"),file,errors ? (main ? 3 : 1)+index : (main ? 1 : 0),main ? 6 : 4,
    errors ? t("发射主体 ","Core ")+level+"%" : t("双视角预测","Prediction"));
}

const maxDelta = Math.max(...runs.flatMap(r => Object.values(r.iou).map(s => Math.abs(s-baseline))));
const rows = runs.map(run => {
  const row = document.createElement("button");
  row.className = "row";
  row.innerHTML = '<span></span><span></span><span></span><span class="difference"><i class="track"><i></i></i><span></span></span><span></span><span>↗</span>';
  row.children[0].textContent = run.seed;
  row.children[1].textContent = run.step;
  row.children[4].textContent = run.auc.toFixed(4);
  row.onclick = () => {
    selected = run;
    errors = true;
    update();
    byId("holdout").scrollIntoView();
    byId("seeds").querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  };
  byId("rows").append(row);
  return row;
});

function update() {
  document.querySelectorAll("[data-seed]").forEach(b =>
    b.setAttribute("aria-pressed", +b.dataset.seed === selected.seed));
  document.querySelectorAll("[data-fraction]").forEach(b =>
    b.setAttribute("aria-pressed",b.dataset.fraction === level));
  document.querySelectorAll("[data-compare]").forEach(b =>
    b.setAttribute("aria-pressed",errors === (b.dataset.compare === "error")));
  compare();
  const [tp,fp,fn] = selected.counts[level];
  const iou = selected.iou[level];
  const gain = 100*(iou-baseline);
  const scores = runs.map(r => r.iou[level]);
  const mean = scores.reduce((a,b) => a+b)/scores.length;
  const sd = Math.sqrt(scores.reduce((sum,s) => sum+(s-mean)**2,0)/(scores.length-1));
  const wins = scores.filter(v => v>baseline).length;
  byId("mean").textContent = mean.toFixed(4)+" ± "+sd.toFixed(4);
  byId("average").textContent = mean.toFixed(4);
  byId("wins").textContent = wins+" / "+scores.length;
  byId("baseline").textContent = baseline.toFixed(4);
  byId("base").textContent = t("几何基线 ","Geometry ")+baseline.toFixed(4);
  byId("score").textContent = iou.toFixed(4);
  byId("gain").className = gain>=0 ? "positive":"negative";
  byId("gain").textContent = signed(gain)+t(" 个百分点"," pp vs geometry");
  byId("precision").textContent = percent(tp/(tp+fp));
  byId("recall").textContent = percent(tp/(tp+fn));
  byId("auc").textContent = selected.auc.toFixed(4);
  byId("tradeoff").textContent = t(
    "种子 "+selected.seed+" 在 "+level+"% 档命中 "+tp+" 个目标像素。与几何基线相比，误报减少 "+(geometry[1]-fp)+" 个，漏检增加 "+(fn-geometry[2])+" 个。",
    "Seed "+selected.seed+" at "+level+"% finds "+tp+" target pixels. It produces "+(geometry[1]-fp)+" fewer false positives and misses "+(fn-geometry[2])+" more pixels than geometry alone."
  );
  byId("check-runs").textContent = t("五次中有 "+wins+" 次超过基线，查看全部结果 ↓",wins+" of 5 runs beat geometry. Compare all runs ↓");
  rows.forEach((row, i) => {
    const diff = scores[i]-baseline;
    const cell = row.children[3];
    row.setAttribute("aria-pressed",runs[i].seed === selected.seed);
    row.children[2].textContent = scores[i].toFixed(4);
    cell.classList.toggle("positive",diff>=0);
    cell.classList.toggle("negative",diff<0);
    cell.lastElementChild.textContent = signed(diff*100);
    const width = 50*Math.abs(diff)/maxDelta;
    const bar = cell.firstElementChild.firstElementChild;
    bar.style.width = width+"%";
    bar.style.left = (diff<0 ? 50-width : 50)+"%";
  });
}

const syncViewer = setupViewer({byId,t,options,share});
function translate() {
  document.documentElement.lang = t("zh-CN","en");
  document.title = t("HelioField · 日珥喷发的三维重建","HelioField · A solar eruption in three dimensions");
  byId("language").textContent = t("English","中文");
  for (const [element,zh] of labels) element.textContent = t(zh,element.dataset.en);
  syncViewer();
  update();
}

byId("language").onclick = () => {
  english = !english;
  translate();
  if (location.protocol.startsWith("http")) {
    const next = new URL(location.href);
    next.searchParams.set("lang", t("zh","en"));
    history.replaceState(null,"",next);
  }
};
const nav = [...document.querySelectorAll("nav a")];
function markSection() {
  const bottom = window.scrollY+innerHeight >= document.documentElement.scrollHeight-2;
  const current = bottom ? nav.at(-1) :
    nav.filter(a => document.querySelector(a.hash).getBoundingClientRect().top < innerHeight*0.36).at(-1) || nav[0];
  nav.forEach(a => a.classList.toggle("active",a===current));
}
window.addEventListener("scroll",markSection,{passive:true});
translate();
markSection();
