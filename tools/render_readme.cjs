// Render publication figures from the public viewer, without a checkpoint or server.
// Usage and optional dependencies are in METHODS.md.
"use strict";
const {chromium} = require("playwright");
const sharp = require("sharp");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const root = path.resolve(__dirname, "..");
const output = name => path.join(root, "results", name);
const {branches} = require("../results/metrics.json");
const run = require("../results/seeds.json").runs.find(r => r.seed === 304);
const targets = new Set(process.argv.slice(2));
const shouldRender = name => targets.size === 0 || targets.has(name);

const styles = `
  body > :not(#plate, #icons) { display:none !important }
  #plate {
    position:fixed; inset:0; color:#172c3d; background:#fbfaf6;
    font: 16px/1.25 "Segoe UI", Arial, sans-serif; font-variant-numeric:tabular-nums;
  }
  #plate header, #plate footer, .pair { display:flex; align-items:center; justify-content:space-between }
  #plate header { margin:0 26px; height:60px; border-bottom:1px solid #d4dadd }
  #plate header b { display:flex; align-items:center; gap:8px; font-size:21px; letter-spacing:-.6px }
  #plate header img { width:32px }
  #plate small { color:#526674; font: bold 14px/1.3 Consolas,monospace; letter-spacing:.035em }
  #plate footer { margin:0 26px; height:51px; border-top:1px solid #d4dadd; color:#42596a; font-size:15px }
  #plate h3 { font-size:19px; text-align:center; font-weight:650 }
  #plate section { text-align:center }
  #plate canvas { display:block }
  #plate .ink1 { color:#a24e04 }
  #plate .ink2 { color:#026d8a }
  #plate i { display:inline-block; width:11px; height:11px; border-radius:50%; margin-right:6px }
  #plate .ink1 i { background:#dc7218 }
  #plate .ink2 i { background:#018eaf }
  #plate .sep { width:1px; align-self:stretch; background:#d4dadd }
  .projection { width:464px; height:290px; background:url(orbit.webp) 0 0 / 800% 900%;
                mix-blend-mode:multiply; filter:url(#flux-paper) }
  .spin { padding:15px 8px 0 }
  .spin section { width:464px }
  .spin .sep { margin:4px 0 18px }
  .keyframe { background:url(aia-304.webp) 0 50% / 700% 100% no-repeat; border-radius:8px }
  #plate .hero-head { margin:0 26px; height:52px; border-bottom:1px solid #d4dadd; display:flex; align-items:center; justify-content:space-between }
  #plate .hero-head span { color:#172c3d; font: 650 14px/1.3 Consolas,monospace; letter-spacing:.04em }
  #plate .hero-grid { margin:16px 26px 14px; display:flex; align-items:stretch; gap:18px }
  #plate .hero-obs { width:318px; display:flex; flex-direction:column; justify-content:space-between }
  #plate .hero-models { flex:1; display:flex; flex-direction:column; justify-content:space-between }
  #plate .hero-row { display:flex; align-items:flex-end; justify-content:space-between; gap:12px }
  #plate .hero-views { display:flex; align-items:stretch; justify-content:space-between; gap:10px }
  #plate .hero-subsep { width:1px; margin:16px 0 24px; border-left:1px dashed #d4dadd }
  #plate .hero-view { display:flex; flex-direction:column; align-items:center }
  #plate .hero-view small { margin-top:4px; font-size:13px }
  #plate .hero-foot { margin:0 26px; height:56px; border-top:1px solid #d4dadd; display:flex; align-items:center; justify-content:space-between; color:#42596a; font-size:14px }
  #plate .hero-meta { display:flex; align-items:center; gap:24px }
  #plate .hero-stat { display:flex; align-items:baseline; gap:8px }
  #plate .hero-stat strong { font-size:16px; color:#172c3d }
  #plate .hero-stat span { font-size:13px; color:#526674 }
  #plate .scale-chip { display:flex; align-items:center; gap:8px; color:#172c3d; font: 600 13px/1 Consolas,monospace }
  #plate .scale-tick { border:solid #172c3d; border-width:0 2px 2.5px; height:7px }
  #plate .branch { font-weight:600; font-size:16px; text-align:left }
  #plate .branch strong { display:block; font-size:24px; color:#172c3d }
  #plate .branch span { font-size:15px; color:#526674 }
  #plate .camera { font-weight:650; text-align:left; font-size:17px }
  #plate .camera img { display:block; width:136px; border-radius:6px; filter:url(#heat-paper) }
  #plate .camera small { font-size:13px }
  .map { margin:12px auto; width:186px; height:228px; background:url(comparison.webp) 0 0 / 600% 100%;
         filter:url(#heat-paper) }
  .errors .map { filter:url(#errors-paper); image-rendering:pixelated }
  #plate .metric { display:block; font-size:24px; margin-top:4px }
  #plate .legend-key { display:flex; align-items:center; gap:18px }
  #plate .heat { width:112px; height:9px; border-radius:3px; filter:url(#heat-paper);
    background:linear-gradient(90deg,#07101d,#2e2145,#772a4b,#cf4735,#fd9037,#ffda71,#fffde0) }
`;

const header = info => `<header><b><img src="mark.svg">Prominence3D</b><small>${info}</small></header>`;
const canvas = (width, height) => `<canvas style="width:${width}px;height:${height}px"></canvas>`;
const keyframe = i => `<div class="keyframe" style="background-position:${i * 100 / 6}% 50%;
  width:100%;aspect-ratio:15/14"></div>`;
const key = i => `<b class="ink${i+1}"><i></i>Branch 0${i+1}</b>`;

async function render(page) {
  await page.goto(pathToFileURL(path.join(root, "docs/index.html")).href + "?theme=light&lang=en");
  await page.addStyleTag({content: styles});
  await page.evaluate(() => {
    const plate = document.createElement("div");
    plate.id = "plate";
    document.body.appendChild(plate);
    window.drawSurface = (canvas, data, azimuth, elevation, zoom, showRings, fitToView) => {
      const draw = createFieldRenderer(canvas, data, {fitToView});
      return draw({azimuth, elevation, zoom, showRings, showAxes:false, theme:"light"});
    };
  });
  async function layout(width, height, html) {
    await page.setViewportSize({width, height});
    await page.evaluate(async html => {
      document.querySelector("#plate").innerHTML = html;
      const pictures = [...document.querySelectorAll("#plate img")];
      for (const [selector, src] of [[".keyframe", "aia-304.webp"], [".map", "comparison.webp"],
                                    [".projection", "orbit.webp"]]) {
        if (document.querySelector("#plate " + selector)) {
          const atlas = new Image();
          atlas.src = src;
          pictures.push(atlas);
        }
      }
      await Promise.all(pictures.map(im => im.decode()));
      await document.fonts.ready;
    }, html);
  }
  const png = async name => {
    const shot = await page.screenshot();
    await sharp(shot).png({compressionLevel:9}).toFile(output(name));
  };

  if (shouldRender("branches")) {
    const pxPerMm = 1.42;
    await layout(1000, 480, `
      <div class="hero-head">
        <span>07 MAR 2023 · 20:25 UTC · 304 Å</span>
        <small>AIA + EUVI + EUI</small>
      </div>
      <div class="hero-grid">
        <section class="hero-obs">
          <h3 style="margin:0 0 10px">SDO / AIA · 304 Å</h3>
          ${keyframe(3)}
          <small style="margin-top:6px">Reference exposure</small>
        </section>
        <div class="sep"></div>
        <section class="hero-models">
          <h3 style="margin:0 0 10px">3D reconstruction · EL +17°</h3>
          <div class="hero-views">
            <div class="hero-view" style="width:190px">
              ${canvas(190, 297)}
              <small>AZ 285°</small>
            </div>
            <div class="hero-subsep"></div>
            <div class="hero-view" style="width:392px">
              ${canvas(392, 297)}
              <small>AZ 335°</small>
            </div>
          </div>
        </section>
      </div>
      <div class="hero-foot">
        <div class="hero-meta">${branches.map((b, i) => `
          <span class="hero-stat">${key(i)}<strong>${b.height_Mm.toFixed(2)} Mm</strong><span>${(b.share * 100).toFixed(1)}%</span></span>`).join("")}
        </div>
        <span style="color:#526674;font-size:13px">Peak height · Emission share</span>
        <span class="scale-chip"><span class="scale-tick" style="width:${(50 * pxPerMm).toFixed(1)}px"></span>50 Mm</span>
      </div>`);
    await page.evaluate(scaleTarget => {
      const angles = [285, 335];
      document.querySelectorAll("#plate canvas").forEach((el, i) => {
        const draw = createFieldRenderer(el, surfaces, {fitToView: false});
        const state = {azimuth: angles[i], elevation: 17, zoom: 1, showRings: false, showAxes: false, theme: "light"};
        const pose = draw(state);
        draw({...state, zoom: scaleTarget / pose.scale});
      });
    }, pxPerMm);
    await png("branches.png");
  }

  if (shouldRender("evolution")) {
    const times = ["19:45","20:15","20:25","20:35","20:55"];
    await layout(1000, 318, header("SDO / AIA   ·   304 Å      /      07 MAR 2023   ·   UTC") + `
      <div class="pair" style="margin:18px 26px">${[0,2,3,4,6].map((i,k) => `
        <section style="width:182px">${keyframe(i)}
          <h3 style="margin-top:10px" class="${i===3?'ink1':''}">${times[k]}</h3>
          ${i===3?'<small>3D reference</small>':'<br>'}
        </section>`).join("")}
      </div>`);
    await png("evolution.png");
  }

  if (shouldRender("north-arc")) {
    const cameras = [["aia","SDO / AIA","0.275"], ["eui","Solar Orbiter / EUI","0.290"]];
    await layout(1000, 442, header("23 SEP 2022   /   NORTH ARC   /   165.8° SEPARATION") + `
      <div class="pair" style="margin:20px 26px 14px">
        ${[87,177].map((az,i) => `<section><h3>${i?"Side view":"Arc view"}</h3>
          ${canvas(302,253)}<small>AZ ${az}° &nbsp; EL +7°</small></section>`).join("")}
        <div class="sep"></div>
        <section style="width:280px"><div class="pair"><h3 style="width:136px">Observed</h3>
          <h3 style="width:136px">Reprojected</h3></div>
          ${cameras.map(([id,label,error]) => `<div class="camera" style="margin-top:9px">
            <div class="pair">${["observed","reprojected"].map(k =>
              `<img src="north-arc-${id}-${k}.webp">`).join("")}</div>
            <div class="pair">${label}<small>NRMSE ${error}</small></div></div>`).join("")}
        </section>
      </div><footer><span class="ink1"><i></i>Region 01 · 72.6%</span>
        <span class="ink2"><i></i>Region 02 · 17.4%</span><span>Share of total emission</span>
        <span>Both cameras used in the fit</span></footer>`);
    await page.evaluate(() => document.querySelectorAll("#plate canvas").forEach((el,i) =>
      drawSurface(el, northArcSurfaces, [87,177][i], 7, 1.07, false, true)));
    await png("north-arc.png");
  }

  if (shouldRender("euvi")) {
    const base = run.silhouettes.support, core = run.silhouettes["90"];
    const maps = [
      [0,"EUVI observation","Reference","STEREO-A"],
      [1,"Prediction","Off-limb ROC AUC",run.off_limb.auc.toFixed(4)],
      [2,"Geometry","Baseline IoU",base.iou.toFixed(4)],
      [4,"Emission core","IoU at 90%",core.iou.toFixed(4)]
    ];
    await layout(1000, 478, header("HELD-OUT EUVI   /   SEED 304   /   STEP " + run.step) + `
      <div class="pair" style="margin:20px 26px">
        ${maps.map(([idx,title,label,value]) => `${idx===2?'<div class="sep"></div>':''}
          <section class="${idx>=2?'errors':''}" style="width:225px"><h3>${title}</h3>
            <div class="map" style="background-position:${idx*20}% 0"></div>
            <small>${label}</small><b class="metric ${idx===4?'ink2':''}">${value}</b>
          </section>`).join("")}
      </div><footer><div class="legend-key">0 <span class="heat"></span> 1.5 &nbsp; Shared asinh scale</div>
        <div class="legend-key">${["Overlap","Extra","Missed"].map((s,i) =>
          `<span><i style="background:var(--${['mint','pink','blue'][i]})"></i>${s}</span>`).join("")}</div>
      </footer>`);
    await png("euvi.png");
  }

  if (shouldRender("orbit")) {
    // Compare geometry and line-of-sight emission at identical poses and scales.
    const width = 944, height = 400;
    await layout(width, height, `<div class="pair spin">
      <section><h3>3D surface</h3>${canvas(464,290)}</section>
      <div class="sep"></div><section><h3>Projected emission</h3><div class="projection"></div></section>
      </div><footer>${key(0)}${key(1)}<small id="camera"></small>
      <span style="display:flex;align-items:center;gap:9px"><span style="width:${50*1.4*464/512}px;
        border:solid #172c3d;border-width:0 2px 3px;height:8px"></span>50 Mm</span></footer>`);
    await page.evaluate(() => {
      const el = document.querySelector("#plate canvas");
      const draw = createFieldRenderer(el, surfaces);
      window.rotate = i => {
        const state = {theme:"light", azimuth:i*5, elevation:8, zoom:1, showRings:false, showAxes:false};
        const pose = draw(state);
        draw({...state, zoom:1.4*464/512/pose.scale});
        document.querySelector(".projection").style.backgroundPosition =
          (i%8)*100/7 + "% " + Math.floor(i/8)*100/8 + "%";
        document.querySelector("#camera").textContent = "HCI   /   AZ " + String(i*5).padStart(3,"0") + "°   /   EL +8°";
      };
    });
    const frames = [];
    for (let i=0; i<72; i++) {
      await page.evaluate(i => rotate((67+i)%72), i);
      frames.push(await sharp(await page.screenshot()).resize(width,height).removeAlpha().raw().toBuffer());
    }
    await sharp(Buffer.concat(frames), {raw:{width, height:height*72, pageHeight:height, channels:3}})
      .gif({loop:0, delay:frames.map(() => 100), dither:0, effort:5}).toFile(output("orbit.gif"));
  }
}

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL});
  try {
    await render(await browser.newPage({deviceScaleFactor:2, locale:"en-US"}));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
