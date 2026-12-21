"use strict";

// A small orthographic triangle renderer for the two public isosurfaces.
// +X faces the observer at zero azimuth. Distances below are in Mm.
function createFieldRenderer(canvas, objects) {
  const ctx = canvas.getContext("2d");
  const tau = Math.PI * 2;
  const unit = p => {
    const length = Math.hypot(...p) || 1;
    return p.map(x => x / length);
  };
  const cross = ([a,b,c], [d,e,f]) => [b*f-c*e, c*d-a*f, a*e-b*d];
  const sub = (a, b) => a.map((x, k) => x - b[k]);
  const add = (a, b) => a.map((x, k) => x + b[k]);
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

  function prepare({vertices, triangles}) {
    const xyz = [], faces = [];
    for (let i=0; i<vertices.length; i+=3)
      xyz.push(vertices.slice(i, i+3).map(v => v * 0.5));
    const normal = xyz.map(() => [0,0,0]);
    const links = xyz.map(() => new Set());
    for (let i=0; i<triangles.length; i+=3) {
      const face = triangles.slice(i, i+3);
      const [a,b,c] = face;
      const n = cross(sub(xyz[b],xyz[a]), sub(xyz[c],xyz[a]));
      for (const j of face) {
        normal[j] = add(normal[j], n);
        for (const k of face) if (j !== k) links[j].add(k);
      }
      faces.push(face);
    }
    const normals = normal.map(unit);
    const shade = xyz.map((p, i) => {
      const near = [...links[i]];
      const valley = near.reduce((sum,j) => sum + dot(unit(sub(xyz[j], p)), normals[i]), 0);
      return 1 - Math.max(0, Math.min(0.5, 1.3 * valley / near.length));
    });
    const center = [0,1,2].map(k => {
      const vs = xyz.map(p => p[k]);
      return (Math.min(...vs) + Math.max(...vs)) / 2;
    });
    const radius = Math.max(...xyz.map(p => Math.hypot(...sub(p,center))));
    return {xyz, faces, normals, center, radius, shade};
  }

  const shapes = objects.map(prepare);
  const lights = [unit([-0.45, 0.83, 0.44]), unit([0.9, -0.3, 0.35])];
  const spec = unit(add(lights[0],[0,0,1]));
  const colors = [[255, 136, 35], [23, 207, 231]];
  let w, h, pixels, depth;

  function resize(width, height) {
    if (w === width && h === height) return;
    w = canvas.width = width;
    h = canvas.height = height;
    pixels = ctx.createImageData(w,h);
    depth = new Float32Array(w*h);
  }

  // Depth and shaded colors are affine in screen coordinates for parallel rays.
  function triangle(a,b,c,wire,edgeWidth) {
    const area = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
    if (area >= -0.0001) return;
    const left = Math.max(0, Math.ceil(Math.min(a[0],b[0],c[0])));
    const right = Math.min(w-1, Math.floor(Math.max(a[0],b[0],c[0])));
    const top = Math.max(0, Math.ceil(Math.min(a[1],b[1],c[1])));
    const bottom = Math.min(h-1, Math.floor(Math.max(a[1],b[1],c[1])));
    const ux = (c[1]-a[1])/area, uy = (a[0]-c[0])/area;
    const vx = (a[1]-b[1])/area, vy = (b[0]-a[0])/area;
    const e0 = Math.sqrt(ux*ux+uy*uy) * edgeWidth;
    const e1 = Math.sqrt(vx*vx+vy*vy) * edgeWidth;
    const e2 = Math.sqrt((ux+vx)**2+(uy+vy)**2) * edgeWidth;
    const image = pixels.data;
    for (let y=top; y<=bottom; y++) {
      let u = ux*(left-a[0])+uy*(y-a[1]);
      let v = vx*(left-a[0])+vy*(y-a[1]);
      for (let x=left; x<=right; x++, u+=ux, v+=vx) {
        const t = 1-u-v;
        if (u < -1e-7 || v < -1e-7 || t < -1e-7) continue;
        const i = y*w+x;
        const z = t*a[2] + u*b[2] + v*c[2];
        if (z <= depth[i]) continue;
        depth[i] = z;
        const edge = u < e0 || v < e1 || t < e2;
        const light = wire ? (edge ? 1.45 : 0.26) : (edge ? 1.045 : 1);
        const p = 4*i;
        image[p] = (t*a[3] + u*b[3] + v*c[3])*light;
        image[p+1] = (t*a[4] + u*b[4] + v*c[4])*light;
        image[p+2] = (t*a[5] + u*b[5] + v*c[5])*light;
        image[p+3] = 255;
      }
    }
  }

  return function draw({azimuth, elevation, zoom, branch, mode}, moving) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = Math.min(Math.max(1.5, devicePixelRatio), 2.25,
                           Math.sqrt((moving ? 640000 : 1450000)/(box.width*box.height)));
    resize(Math.round(box.width*ratio), Math.round(box.height*ratio));
    const a = azimuth*tau/360, e = elevation*tau/360;
    const right = [Math.sin(a), Math.cos(a), 0];
    const front = [Math.cos(a)*Math.cos(e), -Math.sin(a)*Math.cos(e), Math.sin(e)];
    const up = cross(front, right);
    const focus = shapes[branch-1];
    const center = focus ? focus.center : [0,0,0];
    const radius = focus ? focus.radius : 159;
    const extentY = Math.max(...(focus ? [focus] : shapes).map(s =>
      Math.max(...s.xyz.map(p => Math.abs(dot(sub(p,center),up))))));
    const scale = zoom * Math.min(w*0.427/radius, h*0.60/radius, h*0.45/extentY);
    const transform = point => {
      const p = sub(point, center);
      return [w/2 + scale*dot(p,right), h/2 - scale*dot(p,up), scale*dot(p,front)];
    };
    pixels.data.fill(0);
    depth.fill(-Infinity);
    for (const [j, shape] of shapes.entries()) {
      if (branch && branch !== j+1) continue;
      const projected = shape.xyz.map((p,i) => {
        const n = shape.normals[i];
        const normal = [dot(n,right), dot(n,up), dot(n,front)];
        const diffuse = Math.max(0, dot(normal, lights[0]));
        const fill = Math.max(0, dot(normal, lights[1]));
        const gloss = Math.max(0, dot(normal, spec))**13;
        const rim = (1 - Math.min(1,Math.abs(normal[2])))**2.5;
        const strength = (0.27 + 0.82*diffuse + 0.32*fill + 0.72*rim) * shape.shade[i];
        const rgb = colors[j].map((k,channel) => k*strength + 88*gloss +
                          55*rim + 8 + (channel === 2 ? 10 : 0));
        return [...transform(p), ...rgb];
      });
      for (const [i,j,k] of shape.faces)
        triangle(projected[i], projected[j], projected[k], mode === "mesh", ratio*0.54);
    }
    ctx.putImageData(pixels,0,0);

    // A thin reference orbit, occluded by the surface. It is not an observed path.
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    for (const axis of [0,1,2]) {
      ctx.beginPath();
      for (let i=0; i<=144; i++) {
        const v = center.slice();
        v[(axis+1)%3] += radius*1.04*Math.cos(tau*i/144);
        v[(axis+2)%3] += radius*1.04*Math.sin(tau*i/144);
        const [x,y] = transform(v);
        ctx.lineTo(x,y);
      }
      ctx.strokeStyle = axis === 2 ? "#7396b54d" : "#8aabc62e";
      ctx.lineWidth = ratio*0.85;
      ctx.setLineDash(axis === 2 ? [] : [ratio*3,ratio*5]);
      ctx.stroke();
    }
    ctx.restore();
    // HCI axes share the projection basis of the surface and stay fixed in size.
    ctx.save();
    ctx.scale(ratio,ratio);
    ctx.translate(box.width-41,41);
    ctx.lineWidth = 1.25;
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const k of [0,1,2].sort((i,j) => front[i]-front[j])) {
      const x = 21*right[k], y = -21*up[k];
      if (Math.hypot(x,y) < 4) continue;
      ctx.fillStyle = ctx.strokeStyle = ["#ffbb72","#58dbed","#a5befb"][k];
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.lineTo(x,y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x,y,1.8,0,tau);
      ctx.fill();
      const offset = 1+9/Math.hypot(x,y);
      ctx.fillText("XYZ"[k],x*offset,y*offset);
    }
    ctx.restore();
    return {width: w, height: h, scale: scale/ratio,
            centers: shapes.map(s => transform(s.center))};
  };
}
