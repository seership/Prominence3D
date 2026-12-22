"use strict";

// Orthographic triangle renderer for the reconstructed emission surfaces.
// +X faces the observer at zero azimuth. Distances below are in Mm.
function createFieldRenderer(canvas, objects, {fitToView = false} = {}) {
  const ctx = canvas.getContext("2d");
  const tau = Math.PI * 2;
  const unit = p => {
    const length = Math.hypot(...p) || 1;
    return p.map(x => x / length);
  };
  const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
  const sub = (a, b) => a.map((x, k) => x - b[k]);
  const add = (a, b) => a.map((x, k) => x + b[k]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function prepare({vertices, triangles}) {
    const xyz = [], faces = [];
    for (let i = 0; i < vertices.length; i += 3) {
      xyz.push(vertices.slice(i, i + 3).map(v => v * 0.5));
    }
    const normal = xyz.map(() => [0, 0, 0]);
    const links = xyz.map(() => new Set());
    for (let i = 0; i < triangles.length; i += 3) {
      const face = triangles.slice(i, i + 3);
      const [a, b, c] = face;
      const n = cross(sub(xyz[b], xyz[a]), sub(xyz[c], xyz[a]));
      for (const j of face) {
        normal[j] = add(normal[j], n);
        for (const k of face) if (j !== k) links[j].add(k);
      }
      faces.push(face);
    }
    const normals = normal.map(unit);
    const shade = xyz.map((p, i) => {
      const near = [...links[i]];
      const valley = near.reduce((sum, j) => sum + dot(unit(sub(xyz[j], p)), normals[i]), 0);
      return 1 - Math.max(0, Math.min(0.5, 1.3 * valley / near.length));
    });
    const center = [0, 1, 2].map(k => {
      const vs = xyz.map(p => p[k]);
      return (Math.min(...vs) + Math.max(...vs)) / 2;
    });
    const radius = Math.max(...xyz.map(p => Math.hypot(...sub(p, center))));
    return {xyz, faces, normals, center, radius, shade};
  }

  const shapes = objects.map(prepare);
  const lights = [unit([-0.45, 0.83, 0.44]), unit([0.9, -0.3, 0.35])];
  const spec = unit(add(lights[0], [0, 0, 1]));
  const palettes = {
    dark: {
      surfaces: [[245, 140, 38], [24, 200, 224]],
      ringEq: "rgba(150, 178, 212, 0.28)",
      ringMer: "rgba(150, 178, 212, 0.16)",
      axes: ["#f5b663", "#4cd4e6", "#9cc0ff"],
      ambient: 0.27,
      rimBoost: 55,
      bias: [8, 8, 18]
    },
    light: {
      surfaces: [[212, 108, 16], [10, 142, 178]],
      ringEq: "rgba(27, 32, 48, 0.22)",
      ringMer: "rgba(27, 32, 48, 0.12)",
      axes: ["#a65e08", "#0a7c9e", "#2d55a6"],
      ambient: 0.34,
      rimBoost: 24,
      bias: [6, 4, 2]
    }
  };
  let w, h, pixels, depth;

  function resize(width, height) {
    if (w === width && h === height) return;
    w = canvas.width = width;
    h = canvas.height = height;
    pixels = ctx.createImageData(w, h);
    depth = new Float32Array(w * h);
  }

  // Depth and shaded colors are affine in screen coordinates for parallel rays.
  function triangle(a, b, c, wire, edgeWidth) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (area >= -0.0001) return;
    const left = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    const right = Math.min(w - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const top = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
    const bottom = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    const ux = (c[1] - a[1]) / area, uy = (a[0] - c[0]) / area;
    const vx = (a[1] - b[1]) / area, vy = (b[0] - a[0]) / area;
    const e0 = Math.sqrt(ux * ux + uy * uy) * edgeWidth;
    const e1 = Math.sqrt(vx * vx + vy * vy) * edgeWidth;
    const e2 = Math.sqrt((ux + vx) ** 2 + (uy + vy) ** 2) * edgeWidth;
    const image = pixels.data;
    for (let y = top; y <= bottom; y++) {
      let u = ux * (left - a[0]) + uy * (y - a[1]);
      let v = vx * (left - a[0]) + vy * (y - a[1]);
      for (let x = left; x <= right; x++, u += ux, v += vx) {
        const t = 1 - u - v;
        if (u < -1e-7 || v < -1e-7 || t < -1e-7) continue;
        const i = y * w + x;
        const z = t * a[2] + u * b[2] + v * c[2];
        if (z <= depth[i]) continue;
        depth[i] = z;
        const edge = u < e0 || v < e1 || t < e2;
        const light = wire ? (edge ? 1.45 : 0.26) : (edge ? 1.045 : 1);
        const p = 4 * i;
        image[p] = Math.min(255, Math.max(0, (t * a[3] + u * b[3] + v * c[3]) * light));
        image[p + 1] = Math.min(255, Math.max(0, (t * a[4] + u * b[4] + v * c[4]) * light));
        image[p + 2] = Math.min(255, Math.max(0, (t * a[5] + u * b[5] + v * c[5]) * light));
        image[p + 3] = 255;
      }
    }
  }

  return function draw(state, moving) {
    const {
      azimuth,
      elevation,
      zoom,
      branch = 0,
      mode = "surface",
      theme = "dark",
      showRings = true,
      showAxes = true,
      insetLeft = 0,
      insetRight = 0,
      insetTop = 0,
      insetBottom = 0
    } = state;

    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = Math.min(
      Math.max(1.5, devicePixelRatio),
      2.25,
      Math.sqrt((moving ? 640000 : 1450000) / (box.width * box.height))
    );
    resize(Math.round(box.width * ratio), Math.round(box.height * ratio));

    const palette = palettes[theme === "light" ? "light" : "dark"];
    const a = azimuth * tau / 360, e = elevation * tau / 360;
    const right = [Math.sin(a), Math.cos(a), 0];
    const front = [Math.cos(a) * Math.cos(e), -Math.sin(a) * Math.cos(e), Math.sin(e)];
    const up = cross(front, right);
    const focus = shapes[branch - 1];
    const center = focus ? focus.center : [0, 0, 0];
    const radius = focus ? focus.radius : 159;
    const extent = axis => Math.max(...(focus ? [focus] : shapes).map(s =>
      Math.max(...s.xyz.map(p => Math.abs(dot(sub(p, center), axis))))));

    // Frame comfortably inside the unobstructed region between floating panels.
    const availW = Math.max(box.width * 0.45, box.width - insetLeft - insetRight) * ratio;
    const availH = Math.max(box.height * 0.45, box.height - insetTop - insetBottom) * ratio;
    const cx = ((box.width + insetLeft - insetRight) / 2) * ratio;
    const cy = ((box.height + insetTop - insetBottom) / 2) * ratio;

    const scale = zoom * (fitToView
      ? Math.min(availW * 0.40 / extent(right), availH * 0.40 / extent(up))
      : Math.min(availW * 0.40 / radius, availH * 0.46 / radius, availH * 0.42 / extent(up)));
    const transform = point => {
      const p = sub(point, center);
      return [cx + scale * dot(p, right), cy - scale * dot(p, up), scale * dot(p, front)];
    };

    pixels.data.fill(0);
    depth.fill(-Infinity);
    for (const [j, shape] of shapes.entries()) {
      if (branch && branch !== j + 1) continue;
      const baseColor = palette.surfaces[j % palette.surfaces.length];
      const projected = shape.xyz.map((p, i) => {
        const n = shape.normals[i];
        const normal = [dot(n, right), dot(n, up), dot(n, front)];
        const diffuse = Math.max(0, dot(normal, lights[0]));
        const fill = Math.max(0, dot(normal, lights[1]));
        const gloss = Math.max(0, dot(normal, spec)) ** 13;
        const rim = (1 - Math.min(1, Math.abs(normal[2]))) ** 2.5;
        const strength = (palette.ambient + 0.82 * diffuse + 0.32 * fill + 0.62 * rim) * shape.shade[i];
        const rgb = baseColor.map((k, channel) =>
          k * strength + 82 * gloss + palette.rimBoost * rim + palette.bias[channel]);
        return [...transform(p), ...rgb];
      });
      for (const [i, j2, k] of shape.faces) {
        triangle(projected[i], projected[j2], projected[k], mode === "mesh", ratio * 0.54);
      }
    }
    ctx.putImageData(pixels, 0, 0);

    // Reference coordinate rings, occluded by the emission surface.
    if (showRings) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-over";
      const ringRadius = fitToView ? Math.max(...shapes.map(s => s.radius + Math.hypot(...sub(s.center, center)))) * 1.02 : radius * 1.04;
      for (const axis of [0, 1, 2]) {
        ctx.beginPath();
        for (let i = 0; i <= 144; i++) {
          const v = center.slice();
          v[(axis + 1) % 3] += ringRadius * Math.cos(tau * i / 144);
          v[(axis + 2) % 3] += ringRadius * Math.sin(tau * i / 144);
          const [x, y] = transform(v);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = axis === 2 ? palette.ringEq : palette.ringMer;
        ctx.lineWidth = ratio * 0.9;
        ctx.setLineDash(axis === 2 ? [] : [ratio * 3, ratio * 5]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // HCI axes triad, placed neatly inside the visible canvas corner.
    if (showAxes) {
      ctx.save();
      ctx.scale(ratio, ratio);
      const axesX = Math.max(46, Math.min(box.width - 44, box.width - insetRight - 42));
      const axesY = Math.max(46, insetTop + 42);
      ctx.translate(axesX, axesY);
      ctx.lineWidth = 1.35;
      ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const k of [0, 1, 2].sort((i, j) => front[i] - front[j])) {
        const x = 22 * right[k], y = -22 * up[k];
        if (Math.hypot(x, y) < 4) continue;
        ctx.fillStyle = ctx.strokeStyle = palette.axes[k];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, tau);
        ctx.fill();
        const offset = 1 + 9.5 / Math.hypot(x, y);
        ctx.fillText("XYZ"[k], x * offset, y * offset);
      }
      ctx.restore();
    }

    return {
      width: w,
      height: h,
      scale: scale / ratio,
      centers: shapes.map(s => transform(s.center))
    };
  };
}
