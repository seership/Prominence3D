"use strict";

function setupViewer({byId, t, options, share}) {
  const canvas = byId("model"), scene = byId("scene"), orbit = byId("orbit");
  const view = byId("viewer"), range = byId("angle");
  const draw = createFieldRenderer(canvas, surfaces);
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(value, hi));
  const wrap = a => ((a % 360) + 360) % 360;
  const numeric = (key, fallback) => {
    const number = Number(options.get(key));
    return options.has(key) && Number.isFinite(number) ? number : fallback;
  };
  const defaults = {azimuth: 24, elevation: 17, zoom: 1, branch: 0, mode: "surface"};
  const state = {
    azimuth: wrap(numeric("az", defaults.azimuth)),
    elevation: clamp(numeric("el", defaults.elevation), -90, 90),
    zoom: clamp(numeric("z", 1), 0.6, 2.5),
    branch: [1,2].includes(numeric("b",0)) ? numeric("b",0) : 0,
    mode: ["mesh","flux"].includes(options.get("mode")) ? options.get("mode") : "surface"
  };
  const pointers = new Map();
  let playing = false, lastTime = 0, pending = 0, fluxHome, expanded = false;
  let previousFocus;
  const isFlux = () => state.mode === "flux";

  function render(now) {
    pending = 0;
    if (playing && lastTime) state.azimuth = wrap(state.azimuth + Math.min(70, now-lastTime)*0.021);
    lastTime = playing ? now : 0;
    const az = isFlux() ? wrap(Math.round(state.azimuth/5)*5) : wrap(Math.round(state.azimuth));
    const el = isFlux() ? 8 : Math.round(state.elevation);
    const box = scene.getBoundingClientRect();
    let bar;
    if (isFlux()) {
      const i = az / 5;
      const w = Math.min(box.width, box.height*1.6);
      orbit.style.width = w+"px";
      orbit.style.height = w/1.6+"px";
      orbit.style.backgroundPosition = (i%8)*100/7+"% "+Math.floor(i/8)*100/8+"%";
      bar = w*70/512;
    } else if (box.width && box.height) {
      const pose = draw(state, playing || pointers.size > 0);
      bar = pose.scale*50;
      const [p,q] = pose.centers;
      const overlap = Math.hypot(p[0]-q[0],p[1]-q[1]) < 32*pose.width/box.width;
      pose.centers.forEach(([x,y,z],i) => {
        const tag = byId("tag"+(i+1));
        tag.hidden = Boolean(state.branch) || (overlap && z < pose.centers[1-i][2]);
        tag.style.left = (100*x/pose.width)+"%";
        tag.style.top = (100*y/pose.height)+"%";
      });
    }
    const ruler = scene.querySelector(".scale");
    let length = 50;
    if (bar > box.width*0.25) {bar *= 0.4; length = 20;}
    if (bar < 40) {bar *= 2; length *= 2;}
    ruler.style.width = bar+"px";
    ruler.textContent = length+" Mm";
    range.value = az;
    range.style.setProperty("--pct",100*az/Number(range.max)+"%");
    range.setAttribute("aria-valuetext", az+"°");
    byId("degrees").textContent = String(az).padStart(3,"0")+"°";
    byId("pose").textContent = "HCI   /   "+(el>=0?"+":"")+el+"°"+
      (isFlux() ? "" : "   /   "+state.zoom.toFixed(1)+"×");
    byId("plus").disabled = state.zoom >= 2.5;
    byId("minus").disabled = state.zoom <= 0.6;
    if (playing) queue();
  }

  function queue() {
    if (!pending) pending = requestAnimationFrame(render);
  }

  function play(on) {
    playing = on;
    lastTime = 0;
    const button = byId("play");
    const label = on ? t("暂停","Pause") : t("自动旋转","Auto-rotate");
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", on);
    byId("play-icon").setAttribute("d", on ? "M5 4H10V20H5ZM14 4H19V20H14Z" : "M6 4L20 12L6 20Z");
    queue();
  }

  function sync() {
    const flux = isFlux();
    canvas.hidden = flux;
    orbit.hidden = !flux;
    byId("zoom").hidden = flux;
    byId("tag1").hidden = byId("tag2").hidden = flux || Boolean(state.branch);
    range.max = flux ? 355 : 359;
    range.step = flux ? 5 : 1;
    range.setAttribute("aria-label", t("方位角","Azimuth"));
    byId("hint").lastElementChild.textContent = flux ?
      t("横向拖动切换投影","Drag horizontally") : t("拖动旋转 · 双指缩放","Drag to rotate · Pinch to zoom");
    scene.setAttribute("aria-label", flux ? t("左右方向键切换投影","Use left and right arrows") :
      t("方向键旋转，加减键缩放","Arrow keys rotate, plus and minus zoom"));
    byId("view-note").textContent = flux ?
      t("三视角模型 · 固定仰角下的 72 幅亮度投影","Three-view fit · 72 fixed-elevation projections") :
      t("三视角模型 · 简化表面，颜色区分分支","Three-view fit · Simplified geometry, colored by branch");
    document.querySelectorAll("[data-mode]").forEach(b =>
      b.setAttribute("aria-pressed", b.dataset.mode === state.mode));
    document.querySelectorAll("[data-branch]").forEach(b => {
      b.setAttribute("aria-pressed", +b.dataset.branch === state.branch);
      b.title = +b.dataset.branch === 0 || +b.dataset.branch === state.branch ?
        t("显示全部","Show both") : t("单独查看分支 ","Isolate branch ")+b.dataset.branch;
    });
    document.querySelectorAll("[data-tip]").forEach(b => {
      b.title = b.dataset.tip.split("|")[t(0,1)];
      b.setAttribute("aria-label",b.title);
    });
    play(playing);
  }

  function changeMode(mode) {
    if (mode === "flux" && !isFlux()) {
      fluxHome = {branch:state.branch, zoom:state.zoom};
      state.branch = 0;
      state.zoom = 1;
    } else if (mode !== "flux" && isFlux() && fluxHome) {
      Object.assign(state,fluxHome);
    }
    state.mode = mode;
    sync();
  }

  function zoom(value) {
    if (isFlux()) return;
    state.zoom = clamp(value,0.6,2.5);
    play(false);
  }

  function reset() {
    play(false);
    Object.assign(state,defaults);
    scene.classList.remove("used");
    sync();
  }

  const distance = () => {
    const [p,q] = pointers.values();
    return Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY);
  };
  scene.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("button") || pointers.size >= 2) return;
    play(false);
    scene.classList.add("used");
    scene.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
  });
  scene.addEventListener("pointermove", e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (pointers.size===2) {
      const old = distance();
      pointers.set(e.pointerId,e);
      if (old > 1) zoom(state.zoom*distance()/old);
    } else {
      const scale = 245/scene.clientWidth;
      state.azimuth = wrap(state.azimuth+(e.clientX-prev.clientX)*scale);
      if (!isFlux()) state.elevation = clamp(state.elevation+(e.clientY-prev.clientY)*scale,-90,90);
      pointers.set(e.pointerId,e);
      queue();
    }
  });
  scene.onlostpointercapture = e => {pointers.delete(e.pointerId); queue();};
  scene.addEventListener("wheel", e => {
    if (isFlux() || (!expanded && document.activeElement !== scene) || e.ctrlKey) return;
    e.preventDefault();
    zoom(state.zoom * Math.exp(-e.deltaY*0.001));
  }, {passive:false});
  scene.onkeydown = e => {
    if (e.target !== scene) return;
    const step = e.shiftKey ? 15 : 5;
    switch(e.key) {
      case "ArrowLeft": state.azimuth = wrap(state.azimuth-step); break;
      case "ArrowRight": state.azimuth = wrap(state.azimuth+step); break;
      case "ArrowUp": if (!isFlux()) state.elevation = Math.min(90,state.elevation+step); break;
      case "ArrowDown": if (!isFlux()) state.elevation = Math.max(-90,state.elevation-step); break;
      case "+": case "=": zoom(state.zoom+0.2); break;
      case "-": zoom(state.zoom-0.2); break;
      case "Home": reset(); break;
      default: return;
    }
    e.preventDefault();
    play(false);
  };
  function expand(on) {
    expanded = on;
    if (on) previousFocus = document.activeElement;
    view.classList.toggle("expanded",on);
    document.body.classList.toggle("immersive",on);
    for (const el of document.querySelectorAll("header, .intro, .details, .section, footer")) el.inert = on;
    byId("expand").querySelector("use").setAttribute("href",on ? "#i-close" : "#i-expand");
    byId("expand").dataset.tip = on ? "退出全屏|Close expanded view" : "全屏查看|Expand";
    (on ? scene : previousFocus)?.focus({preventScroll:true});
    sync();
  }
  byId("expand").onclick = () => expand(!expanded);
  document.addEventListener("keydown", e => {if(e.key==="Escape" && expanded) expand(false);});
  document.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => changeMode(b.dataset.mode));
  document.querySelectorAll("[data-branch]").forEach(b => b.onclick = () => {
    if (isFlux()) changeMode("surface");
    state.branch = +b.dataset.branch === state.branch ? 0 : +b.dataset.branch;
    state.zoom = 1;
    sync();
  });
  byId("play").onclick = () => play(!playing);
  byId("plus").onclick = () => zoom(state.zoom+0.2);
  byId("minus").onclick = () => zoom(state.zoom-0.2);
  byId("reset").onclick = reset;
  range.oninput = () => {play(false); state.azimuth = Number(range.value);};
  byId("share").onclick = () => {
    play(false);
    share({mode:state.mode,az:Math.round(state.azimuth),el:Math.round(state.elevation),
           b:state.branch,z:state.zoom.toFixed(2)});
  };
  document.addEventListener("visibilitychange", () => {if(document.hidden) play(false);});
  new IntersectionObserver(entries => {if (!entries[0].isIntersecting) play(false);}).observe(view);
  new ResizeObserver(queue).observe(scene);
  if (isFlux()) {state.branch = 0;state.zoom = 1;}
  sync();
  return sync;
}
