import * as THREE from 'three';
import type { AvatarRuntimeState, CharacterRig } from '../types/character';

/**
 * Procedural helper: sweeps a smooth tapered, flattened hair-lock cross-section
 * along a 3D Catmull-Rom curve so hair reads as sculpted animated-film locks
 * rather than spheres or uniform tubes.
 */
function createHairLockGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  baseThickness: number,
  tipScale = 0.14,
  tubularSegments = 16,
  radialSegments = 10,
  ridgeDepth = 0.18,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);

    // Smooth plump body tapering sharply into a soft animated tip
    const profile =
      t < 0.12
        ? THREE.MathUtils.lerp(0.62, 1.0, t / 0.12)
        : Math.pow(Math.max(0, 1 - (t - 0.12) / 0.88), 0.72);
    const scale = THREE.MathUtils.lerp(tipScale, 1.0, profile);

    const w = baseWidth * scale;
    const h = baseThickness * scale;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      // Subtle sculpted strand ridges along each hair clump
      const ridge = 1 + Math.sin(theta * 3) * ridgeDepth * (1 - t * 0.6);
      const cosT = Math.cos(theta) * ridge;
      const sinT = Math.sin(theta) * ridge;

      vertex
        .copy(pt)
        .addScaledVector(n, cosT * h)
        .addScaledVector(b, sinT * w);

      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const c = (i + 1) * stride + j;
      const d = (i + 1) * stride + j + 1;
      const e = i * stride + j + 1;
      indices.push(a, e, c);
      indices.push(e, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Procedural helper: sweeps a tapered organic tube (used for expressive eyebrows
 * and upper eyelashes that narrow naturally toward the outer corners).
 */
function createTaperedCurveGeometry(
  points: THREE.Vector3[],
  radiusAt: (t: number) => number,
  tubularSegments = 14,
  radialSegments = 8,
  flattenY = 0.72,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const r = radiusAt(t);
    curve.getPointAt(t, pt);
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      v.copy(pt)
        .addScaledVector(n, Math.cos(theta) * r * flattenY)
        .addScaledVector(b, Math.sin(theta) * r);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const c = (i + 1) * stride + j;
      const d = (i + 1) * stride + j + 1;
      const e = i * stride + j + 1;
      indices.push(a, e, c);
      indices.push(e, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Sculpts a continuous, cohesive animated-film child head from a base sphere:
 * fuller cranium, soft integrated chubby cheeks, subtle eye sockets, gentle brow,
 * flattened mouth zone, and soft tapered chin (zero separate cheek spheres).
 */
function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.246, 44, 34);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  const gauss = (val: number, center: number, sigma: number) =>
    Math.exp(-((val - center) * (val - center)) / (2 * sigma * sigma));

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.246;
    const ny = v.y / 0.246;
    const nz = v.z / 0.246;

    // Gentle child proportions: slightly wider mid-face, softly tapered chin
    let x = v.x * 1.04;
    let y = v.y * 1.02;
    let z = v.z * 0.99;

    // Taper lower jaw smoothly toward the chin
    if (ny < -0.15) {
      const jawT = THREE.MathUtils.clamp((-ny - 0.15) / 0.85, 0, 1);
      const jawNarrow = 1 - jawT * 0.22;
      x *= jawNarrow;
      z *= 1 - jawT * 0.08;
    }

    // Soft forehead fullness above brows
    if (nz > 0.1 && ny > 0.22) {
      const fh = gauss(nx, 0, 0.72) * gauss(ny, 0.5, 0.35) * gauss(nz, 0.78, 0.42);
      z += fh * 0.016;
    }

    // Integrated rounded chubby cheeks (symmetrical)
    const cheekL = gauss(nx, -0.58, 0.32) * gauss(ny, -0.22, 0.26) * gauss(nz, 0.62, 0.42);
    const cheekR = gauss(nx, 0.58, 0.32) * gauss(ny, -0.22, 0.26) * gauss(nz, 0.62, 0.42);
    const cheekTotal = cheekL + cheekR;
    x += Math.sign(nx) * cheekTotal * 0.022;
    z += cheekTotal * 0.026;
    y -= cheekTotal * 0.006;

    // Soft chin button contour
    const chin = gauss(nx, 0, 0.34) * gauss(ny, -0.78, 0.22) * gauss(nz, 0.55, 0.44);
    z += chin * 0.018;
    y -= chin * 0.008;

    // Subtle recessed eye sockets so big glossy eyes sit naturally inside the face
    const socketL = gauss(nx, -0.37, 0.2) * gauss(ny, 0.06, 0.17) * Math.max(0, nz);
    const socketR = gauss(nx, 0.37, 0.2) * gauss(ny, 0.06, 0.17) * Math.max(0, nz);
    z -= (socketL + socketR) * 0.024;

    // Gently flattened mouth pocket area so the articulated mouth sits flush
    const mouthZone = gauss(nx, 0, 0.32) * gauss(ny, -0.42, 0.17) * Math.max(0, nz);
    z -= mouthZone * 0.011;

    // Gentle back-of-skull fullness (occiput)
    if (nz < -0.15) {
      const occ = gauss(ny, 0.08, 0.55) * Math.max(0, -nz);
      z -= occ * 0.018;
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a warm, softly shaded skin albedo texture mapped directly onto the head
 * sphere UV (front faces +X in Three.js SphereGeometry, so UV u=0.25 is front +Z).
 */
function createFaceSkinTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich soft peach base with subtle vertical subsurface gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#F6C6A6');
  baseGrad.addColorStop(0.45, '#FAD2B6');
  baseGrad.addColorStop(0.75, '#F4C2A2');
  baseGrad.addColorStop(1, '#EBB090');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle forehead warmth
  const faceX = w * 0.25; // Three.js SphereGeometry +Z maps to u = 0.25
  const cheekY = h * 0.58;

  const paintSoftSpot = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(240, 128, 118, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Seamless baked rosy cheeks (zero floating decal planes)
  paintSoftSpot(faceX - 46, cheekY, 34, 22, 'rgba(241, 130, 122, 0.34)');
  paintSoftSpot(faceX + 46, cheekY, 34, 22, 'rgba(241, 130, 122, 0.34)');

  // Warm peach nose bridge kiss
  paintSoftSpot(faceX, h * 0.54, 20, 14, 'rgba(235, 132, 112, 0.22)');

  // Subtle eyelid upper blush tint
  paintSoftSpot(faceX - 28, h * 0.44, 18, 10, 'rgba(225, 138, 118, 0.14)');
  paintSoftSpot(faceX + 28, h * 0.44, 18, 10, 'rgba(225, 138, 118, 0.14)');

  // Subtle warm chin dimple tint
  paintSoftSpot(faceX, h * 0.72, 22, 12, 'rgba(228, 138, 116, 0.14)');

  // Tiny delicate freckles across cheeks & nose bridge for film-character charm
  const freckles: Array<[number, number, number]> = [
    [-38, 0, 1.5],
    [-46, 5, 1.3],
    [-33, 7, 1.1],
    [-51, -3, 1.1],
    [38, 0, 1.5],
    [46, 5, 1.3],
    [33, 7, 1.1],
    [51, -3, 1.1],
    [-12, -4, 1.0],
    [11, -3, 1.0],
  ];
  ctx.fillStyle = 'rgba(178, 106, 76, 0.24)';
  for (const [dx, dy, r] of freckles) {
    ctx.beginPath();
    ctx.arc(faceX + dx, cheekY - 4 + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  // Fine velvety skin micro-bump map (breaks plastic sheen)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  const imgData = bCtx.getImageData(0, 0, 256, 256);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = 128 + ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 14;
    d[i] = n;
    d[i + 1] = n;
    d[i + 2] = n;
    d[i + 3] = 255;
  }
  bCtx.putImageData(imgData, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Rich, luminous Pixar/animated-film iris texture with golden lower bounce arc,
 * layered radial fibers, limbal depth ring, and crisp curved window catchlights.
 */
function createIrisTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Soft warm sclera with gentle inner ambient shadow
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, size, size);

  const scleraShadow = ctx.createLinearGradient(0, 0, 0, size);
  scleraShadow.addColorStop(0, 'rgba(145, 138, 160, 0.28)');
  scleraShadow.addColorStop(0.28, 'rgba(170, 165, 185, 0.08)');
  scleraShadow.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  scleraShadow.addColorStop(1, 'rgba(205, 185, 178, 0.14)');
  ctx.fillStyle = scleraShadow;
  ctx.fillRect(0, 0, size, size);

  // Subtle sclera ambient ring hugging the iris
  const irisR = size * 0.37;
  const aoGrad = ctx.createRadialGradient(cx, cy, irisR * 0.96, cx, cy, irisR * 1.12);
  aoGrad.addColorStop(0, 'rgba(95, 72, 62, 0.22)');
  aoGrad.addColorStop(1, 'rgba(95, 72, 62, 0)');
  ctx.fillStyle = aoGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 1.12, 0, Math.PI * 2);
  ctx.fill();

  // Outer iris rich honey-hazel-chestnut gradient
  const irisGrad = ctx.createRadialGradient(cx, cy - irisR * 0.08, irisR * 0.2, cx, cy, irisR);
  irisGrad.addColorStop(0, '#B06A2E');
  irisGrad.addColorStop(0.42, '#7D441B');
  irisGrad.addColorStop(0.76, '#48240E');
  irisGrad.addColorStop(0.94, '#2A1308');
  irisGrad.addColorStop(1, '#1B0B04');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Signature animated-film golden lower bounce crescent inside iris
  const bounceGrad = ctx.createRadialGradient(
    cx,
    cy + irisR * 0.42,
    irisR * 0.04,
    cx,
    cy + irisR * 0.36,
    irisR * 0.58,
  );
  bounceGrad.addColorStop(0, 'rgba(244, 186, 102, 0.72)');
  bounceGrad.addColorStop(0.55, 'rgba(218, 146, 68, 0.26)');
  bounceGrad.addColorStop(1, 'rgba(218, 146, 68, 0)');
  ctx.fillStyle = bounceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Delicate radial iris stroma fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 72; i++) {
    ctx.rotate((Math.PI * 2) / 72);
    const bright = i % 3 === 0;
    ctx.strokeStyle = bright
      ? 'rgba(242, 188, 112, 0.25)'
      : i % 2 === 0
        ? 'rgba(65, 32, 12, 0.28)'
        : 'rgba(182, 118, 62, 0.16)';
    ctx.lineWidth = bright ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(irisR * 0.38, 0);
    ctx.lineTo(irisR * (0.82 + (i % 4) * 0.025), 0);
    ctx.stroke();
  }
  ctx.restore();

  // Deep velvety pupil
  const pupilR = irisR * 0.48;
  ctx.beginPath();
  ctx.arc(cx, cy, pupilR, 0, Math.PI * 2);
  ctx.fillStyle = '#120C0A';
  ctx.fill();

  // Soft curved upper-lid shadow cast directly onto top of iris
  const lidShadow = ctx.createLinearGradient(0, cy - irisR, 0, cy - irisR * 0.1);
  lidShadow.addColorStop(0, 'rgba(20, 10, 8, 0.45)');
  lidShadow.addColorStop(1, 'rgba(20, 10, 8, 0)');
  ctx.fillStyle = lidShadow;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Primary bright curved studio window catchlight (top-left)
  ctx.save();
  ctx.translate(cx - irisR * 0.32, cy - irisR * 0.3);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(0, 0, irisR * 0.22, irisR * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tiny secondary sparkle catchlight (bottom-right)
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.31, cy + irisR * 0.29, irisR * 0.088, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();

  // Ultra-subtle micro glint on pupil rim
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.12, cy - irisR * 0.48, irisR * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Rich chestnut hair strand albedo & bump map so hair catches glossy warm highlights.
 */
function createHairTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#6B4228');
  grad.addColorStop(0.38, '#55321D');
  grad.addColorStop(0.76, '#432515');
  grad.addColorStop(1, '#311A0E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 4) {
    const wave = Math.sin(x * 0.18) * 0.5 + 0.5;
    ctx.fillStyle =
      x % 8 === 0
        ? `rgba(176, 120, 74, ${0.14 + wave * 0.12})`
        : `rgba(28, 14, 7, ${0.14 + (1 - wave) * 0.1})`;
    ctx.fillRect(x, 0, 2.5, size);

    const gray = Math.floor(100 + wave * 75 + (x % 8 === 0 ? 22 : -16));
    bCtx.fillStyle = `rgb(${gray},${gray},${gray})`;
    bCtx.fillRect(x, 0, 3, size);
  }

  // Subtle horizontal anisotropic sheen highlight band
  const sheenBand = ctx.createLinearGradient(0, size * 0.25, 0, size * 0.55);
  sheenBand.addColorStop(0, 'rgba(218, 158, 102, 0)');
  sheenBand.addColorStop(0.5, 'rgba(218, 158, 102, 0.22)');
  sheenBand.addColorStop(1, 'rgba(218, 158, 102, 0)');
  ctx.fillStyle = sheenBand;
  ctx.fillRect(0, size * 0.25, size, size * 0.3);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Cozy knitted heather-cream & warm honey-ochre cotton sweater fabric (color + bump).
 */
function createKnitSweaterTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  // Warm cream fleece knit base
  ctx.fillStyle = '#FCF4E4';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Soft modern color-block honey-gold stripes
  const stripeColors = ['#E8B448', '#F2CB6B', '#E8B448'];
  stripeColors.forEach((col, idx) => {
    const y = 76 + idx * 140;
    ctx.fillStyle = col;
    ctx.fillRect(0, y, size, 48);
  });

  // Woven vertical knit ribs for real tactile fabric look
  for (let x = 0; x < size; x += 8) {
    ctx.fillStyle = 'rgba(130, 96, 48, 0.05)';
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x + 3, 0, 2, size);

    bCtx.fillStyle = '#9c9c9c';
    bCtx.fillRect(x + 2, 0, 4, size);
    bCtx.fillStyle = '#5e5e5e';
    bCtx.fillRect(x, 0, 2, size);
  }
  // Fine horizontal yarn loops
  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = 'rgba(110, 82, 42, 0.032)';
    ctx.fillRect(0, y, size, 2);
    bCtx.fillStyle = 'rgba(40,40,40,0.18)';
    bCtx.fillRect(0, y, size, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1.4);
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1.4);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Rich soft slate-teal woven cotton denim texture (color + twill bump map + seam warmth).
 */
function createDenimTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#2F6F8A';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Subtle slub denim tonal wash variation
  for (let i = 0; i < 180; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 192, 212, 0.045)' : 'rgba(14, 38, 54, 0.045)';
    ctx.fillRect(x, y, 28, 3);
  }

  // Diagonal cotton twill weave
  ctx.lineWidth = 2;
  bCtx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 6) {
    ctx.strokeStyle = 'rgba(220, 240, 248, 0.065)';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    bCtx.strokeStyle = '#9a9a9a';
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size, size);
    bCtx.stroke();
  }
  for (let i = -size; i < size * 2; i += 10) {
    ctx.strokeStyle = 'rgba(14, 36, 52, 0.08)';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - size, size);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Stitched denim bib texture featuring warm ochre animated-film topstitching.
 */
function createBibTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#2F6F8A';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(220, 240, 248, 0.06)';
  ctx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  // Contrast golden-ochre stitched border
  ctx.strokeStyle = '#E4AE56';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 7]);
  ctx.strokeRect(18, 18, size - 36, size - 36);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, r * 0.08, r, r, r);
  grad.addColorStop(0, 'rgba(30, 41, 59, 0.22)');
  grad.addColorStop(0.45, 'rgba(30, 41, 59, 0.10)');
  grad.addColorStop(0.82, 'rgba(30, 41, 59, 0.025)');
  grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds the upgraded default 3D child character ("Léo") with cohesive animated-film
 * sculpting: continuous deformed head, integrated chubby cheeks & baked blush,
 * luminous layered eyes with lashes, sculpted tapered hair clumps, cozy fabric-sheen
 * sweater + denim overalls with stitched pockets, articulated hands with fingers,
 * and modern sneakers seated flush at y = 0.
 */
export function createProceduralChildAvatar(maxAnisotropy = 4): CharacterRig {
  const root = new THREE.Group();
  root.name = 'ProceduralChildAvatar_Leo';

  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- TEXTURES ---
  const skinTex = createFaceSkinTexture(maxAnisotropy);
  trackTex(skinTex.map);
  trackTex(skinTex.bumpMap);

  const irisTex = trackTex(createIrisTexture(maxAnisotropy));

  const hairTex = createHairTextures(maxAnisotropy);
  trackTex(hairTex.map);
  trackTex(hairTex.bumpMap);

  const knitTex = createKnitSweaterTextures(maxAnisotropy);
  trackTex(knitTex.map);
  trackTex(knitTex.bumpMap);

  const denimTex = createDenimTextures(maxAnisotropy);
  trackTex(denimTex.map);
  trackTex(denimTex.bumpMap);

  const bibTex = trackTex(createBibTexture(maxAnisotropy));
  const shadowTex = trackTex(createContactShadowTexture());

  // --- MATERIALS (Physically-based velvety skin, glossy eyes, woven fabric sheen) ---
  const headSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: skinTex.map,
      bumpMap: skinTex.bumpMap,
      bumpScale: 0.0014,
      roughness: 0.64,
      metalness: 0.0,
      sheen: 0.34,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xffc3a6),
    }),
  );

  const bodySkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7cbb0,
      bumpMap: skinTex.bumpMap,
      bumpScale: 0.0012,
      roughness: 0.64,
      metalness: 0.0,
      sheen: 0.3,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(0xffc1a2),
    }),
  );

  const innerEarMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6a188,
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xffb5a0),
    }),
  );

  const noseSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf0b597,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.36,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(0xffb4a2),
    }),
  );

  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: hairTex.map,
      bumpMap: hairTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.48,
      metalness: 0.03,
      sheen: 0.52,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0xd29763),
    }),
  );

  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452817,
      roughness: 0.62,
      metalness: 0.0,
    }),
  );

  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26150e,
      roughness: 0.55,
      metalness: 0.0,
    }),
  );

  const eyeBallMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      reflectivity: 0.9,
    }),
  );

  const eyelidMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf3c1a2,
      roughness: 0.66,
      metalness: 0.0,
      sheen: 0.32,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xffbaa2),
    }),
  );

  const lipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcf6a60,
      roughness: 0.44,
      metalness: 0.0,
      sheen: 0.25,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0xf4a09a),
    }),
  );

  const mouthCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x541b22,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const tongueMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6737d,
      roughness: 0.46,
      metalness: 0.0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    }),
  );

  const teethMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfffaf2,
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
    }),
  );

  const sweaterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: knitTex.map,
      bumpMap: knitTex.bumpMap,
      bumpScale: 0.0045,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.68,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0xfff4df),
    }),
  );

  const ribCollarMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf6ebd4,
      bumpMap: knitTex.bumpMap,
      bumpScale: 0.005,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xffffff),
    }),
  );

  const denimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: denimTex.map,
      bumpMap: denimTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.56,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0x9bc4d4),
    }),
  );

  const bibMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: bibTex,
      bumpMap: denimTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.56,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0x9bc4d4),
    }),
  );

  const denimCuffMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4f93ae,
      bumpMap: denimTex.bumpMap,
      bumpScale: 0.003,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color(0xc5e3ee),
    }),
  );

  const stitchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6b158,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );

  const brassButtonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdca54a,
      roughness: 0.24,
      metalness: 0.92,
      clearcoat: 0.35,
    }),
  );

  const shoeUpperMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf9f8f4,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.3,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xffffff),
    }),
  );

  const shoeSuedeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b7f9a,
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.6,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0x88b9cc),
    }),
  );

  const shoeAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe26d4f,
      roughness: 0.48,
      metalness: 0.0,
      sheen: 0.3,
      sheenRoughness: 0.65,
    }),
  );

  const shoeSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe4e8ec,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );

  const enableShadow = (mesh: THREE.Mesh, cast = true, receive = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  };

  // --- SOFT STUDIO CONTACT SHADOW ---
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(0.96, 0.74));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    }),
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.002, 0.01);
  root.add(shadowPlane);

  // --- BODY ROOT (animated for subtle breathing / cheerful bounce) ---
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bodyRoot';
  root.add(bodyGroup);

  // --- LEGS & MODERN SCULPTED SNEAKERS (bottom exactly at y = 0) ---
  const legProfile = [
    new THREE.Vector2(0.0, 0.115),
    new THREE.Vector2(0.056, 0.12),
    new THREE.Vector2(0.068, 0.16),
    new THREE.Vector2(0.074, 0.25),
    new THREE.Vector2(0.082, 0.34),
    new THREE.Vector2(0.09, 0.405),
    new THREE.Vector2(0.0, 0.415),
  ];
  const legGeo = trackGeo(new THREE.LatheGeometry(legProfile, 22));

  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.106, 0, 0);

    // Sculpted vulcanized rubber sole (flush on y = 0)
    const soleShape = new THREE.Shape();
    soleShape.moveTo(-0.06, -0.065);
    soleShape.quadraticCurveTo(-0.07, 0.03, -0.052, 0.095);
    soleShape.quadraticCurveTo(0, 0.128, 0.052, 0.095);
    soleShape.quadraticCurveTo(0.07, 0.03, 0.06, -0.065);
    soleShape.quadraticCurveTo(0, -0.095, -0.06, -0.065);

    const soleGeo = trackGeo(
      new THREE.ExtrudeGeometry(soleShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.006,
        bevelThickness: 0.006,
      }),
    );
    soleGeo.rotateX(-Math.PI / 2);
    const sole = enableShadow(new THREE.Mesh(soleGeo, shoeSoleMat), true, true);
    sole.position.set(0, 0.006, 0.02);
    legGroup.add(sole);

    // Coral foxing stripe around mid-sole
    const foxGeo = trackGeo(new THREE.TorusGeometry(0.064, 0.005, 8, 22));
    foxGeo.scale(0.95, 1.48, 1);
    const fox = new THREE.Mesh(foxGeo, shoeAccentMat);
    fox.rotation.x = Math.PI / 2;
    fox.position.set(0, 0.034, 0.03);
    legGroup.add(fox);

    // Rounded canvas sneaker upper
    const upperGeo = trackGeo(
      new THREE.SphereGeometry(0.066, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    );
    upperGeo.scale(0.95, 1.05, 1.48);
    const upper = enableShadow(new THREE.Mesh(upperGeo, shoeUpperMat));
    upper.position.set(0, 0.031, 0.032);
    legGroup.add(upper);

    // Suede side accent panels
    const sidePanelGeo = trackGeo(new THREE.SphereGeometry(0.045, 14, 10));
    sidePanelGeo.scale(0.45, 0.65, 1.25);
    const outerPanel = new THREE.Mesh(sidePanelGeo, shoeSuedeMat);
    outerPanel.position.set(side * 0.052, 0.055, 0.028);
    legGroup.add(outerPanel);

    // Padded sneaker collar & coral heel tab
    const collarGeo = trackGeo(new THREE.TorusGeometry(0.053, 0.015, 10, 18));
    const shoeCollar = enableShadow(new THREE.Mesh(collarGeo, shoeSuedeMat));
    shoeCollar.rotation.x = Math.PI / 2 - 0.12;
    shoeCollar.position.set(0, 0.095, -0.008);
    legGroup.add(shoeCollar);

    const heelGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.028, 6, 10));
    const heel = enableShadow(new THREE.Mesh(heelGeo, shoeAccentMat));
    heel.rotation.z = Math.PI / 2;
    heel.position.set(0, 0.072, -0.055);
    legGroup.add(heel);

    // Sculpted white lace bars across vamp
    for (let i = 0; i < 2; i++) {
      const laceGeo = trackGeo(new THREE.CapsuleGeometry(0.005, 0.052, 4, 8));
      const lace = new THREE.Mesh(laceGeo, shoeSoleMat);
      lace.rotation.z = Math.PI / 2;
      lace.position.set(0, 0.088 - i * 0.011, 0.052 + i * 0.024);
      legGroup.add(lace);
    }

    // Soft ribbed sock
    const sockGeo = trackGeo(new THREE.CylinderGeometry(0.051, 0.053, 0.04, 18));
    const sock = enableShadow(new THREE.Mesh(sockGeo, ribCollarMat));
    sock.position.set(0, 0.11, -0.002);
    legGroup.add(sock);

    // Rolled denim ankle cuff
    const cuffGeo = trackGeo(new THREE.TorusGeometry(0.062, 0.017, 12, 22));
    const cuff = enableShadow(new THREE.Mesh(cuffGeo, denimCuffMat));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.132, 0);
    legGroup.add(cuff);

    // Continuous tapered denim pant leg
    const pant = enableShadow(new THREE.Mesh(legGeo, denimMat));
    pant.rotation.z = side * -0.03;
    legGroup.add(pant);

    return legGroup;
  };

  root.add(makeLeg(-1));
  root.add(makeLeg(1));

  // --- CONTINUOUS SCULPTED TORSO & LAYERED MODERN OUTFIT ---
  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'torsoPivot';
  torsoPivot.position.set(0, 0.36, 0);
  bodyGroup.add(torsoPivot);

  // Seamless lathe torso (rounded child hips, gentle tummy, natural sloping shoulders)
  const sweaterProfile = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.17, 0.04),
    new THREE.Vector2(0.198, 0.12),
    new THREE.Vector2(0.192, 0.22),
    new THREE.Vector2(0.184, 0.32),
    new THREE.Vector2(0.168, 0.39),
    new THREE.Vector2(0.115, 0.43),
    new THREE.Vector2(0.072, 0.44),
    new THREE.Vector2(0.0, 0.44),
  ];
  const sweaterGeo = trackGeo(new THREE.LatheGeometry(sweaterProfile, 30));
  sweaterGeo.scale(1.06, 1, 0.85);
  const sweater = enableShadow(new THREE.Mesh(sweaterGeo, sweaterMat));
  torsoPivot.add(sweater);

  // Cozy ribbed crewneck collar
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.088, 0.021, 12, 26));
  collarGeo.scale(1.04, 0.9, 1);
  const collar = enableShadow(new THREE.Mesh(collarGeo, ribCollarMat));
  collar.rotation.x = Math.PI / 2 + 0.08;
  collar.position.set(0, 0.43, 0.008);
  torsoPivot.add(collar);

  // Seamless sculpted denim overalls lower half (hips & rounded shorts base)
  const overallsLowerProfile = [
    new THREE.Vector2(0.0, -0.025),
    new THREE.Vector2(0.145, -0.015),
    new THREE.Vector2(0.205, 0.03),
    new THREE.Vector2(0.214, 0.11),
    new THREE.Vector2(0.202, 0.178),
    new THREE.Vector2(0.188, 0.184),
    new THREE.Vector2(0.0, 0.184),
  ];
  const overallsLowerGeo = trackGeo(new THREE.LatheGeometry(overallsLowerProfile, 30));
  overallsLowerGeo.scale(1.05, 1, 0.88);
  const overallsLower = enableShadow(new THREE.Mesh(overallsLowerGeo, denimMat));
  torsoPivot.add(overallsLower);

  // Subtle stitched waistband trim
  const waistTrimGeo = trackGeo(new THREE.TorusGeometry(0.194, 0.007, 8, 30));
  waistTrimGeo.scale(1.05, 0.87, 1);
  const waistTrim = new THREE.Mesh(waistTrimGeo, stitchMat);
  waistTrim.rotation.x = Math.PI / 2;
  waistTrim.position.set(0, 0.178, 0);
  torsoPivot.add(waistTrim);

  // Rounded side hip buttons for tailored craft detail
  for (const side of [-1, 1] as const) {
    const hipBtnGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 16));
    const hipBtn = enableShadow(new THREE.Mesh(hipBtnGeo, brassButtonMat));
    hipBtn.rotation.z = Math.PI / 2;
    hipBtn.position.set(side * 0.21, 0.145, 0.02);
    torsoPivot.add(hipBtn);
  }

  // Soft curved denim bib front panel with beveled edges & ochre stitching
  const bibShape = new THREE.Shape();
  bibShape.moveTo(-0.112, -0.085);
  bibShape.lineTo(0.112, -0.085);
  bibShape.quadraticCurveTo(0.128, 0.075, 0.098, 0.12);
  bibShape.quadraticCurveTo(0, 0.13, -0.098, 0.12);
  bibShape.quadraticCurveTo(-0.128, 0.075, -0.112, -0.085);

  const bibGeo = trackGeo(
    new THREE.ExtrudeGeometry(bibShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.013,
      bevelThickness: 0.012,
    }),
  );
  // Gently bend bib vertices to hug the curved chest organically
  const bibPos = bibGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bibPos.count; i++) {
    const bx = bibPos.getX(i);
    const bz = bibPos.getZ(i);
    bibPos.setZ(i, bz - bx * bx * 1.1);
  }
  bibPos.needsUpdate = true;
  bibGeo.computeVertexNormals();

  const bib = enableShadow(new THREE.Mesh(bibGeo, bibMat));
  bib.position.set(0, 0.23, 0.146);
  bib.rotation.x = -0.06;
  torsoPivot.add(bib);

  // Curved front kangaroo pocket with subtle stitched flap
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-0.06, 0.042);
  pocketShape.lineTo(0.06, 0.042);
  pocketShape.lineTo(0.056, -0.018);
  pocketShape.quadraticCurveTo(0, -0.052, -0.056, -0.018);
  pocketShape.closePath();

  const pocketGeo = trackGeo(
    new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.006,
      bevelThickness: 0.006,
    }),
  );
  const pocket = enableShadow(new THREE.Mesh(pocketGeo, denimCuffMat));
  pocket.position.set(0, 0.228, 0.184);
  pocket.rotation.x = -0.06;
  torsoPivot.add(pocket);

  // Tiny cheerful stitched pocket accent line
  const pocketLineGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.006, 0.006));
  const pocketLine = new THREE.Mesh(pocketLineGeo, stitchMat);
  pocketLine.position.set(0, 0.258, 0.199);
  pocketLine.rotation.x = -0.06;
  torsoPivot.add(pocketLine);

  // Curved denim shoulder straps & sculpted antique-brass button clasps
  const makeStrap = (side: -1 | 1) => {
    const strapGeo = trackGeo(
      createTaperedCurveGeometry(
        [
          new THREE.Vector3(side * 0.09, 0.34, 0.16),
          new THREE.Vector3(side * 0.104, 0.432, 0.065),
          new THREE.Vector3(side * 0.105, 0.432, -0.055),
          new THREE.Vector3(side * 0.096, 0.18, -0.162),
        ],
        () => 0.024,
        20,
        10,
        0.55,
      ),
    );
    const strap = enableShadow(new THREE.Mesh(strapGeo, denimMat));
    torsoPivot.add(strap);

    // Beveled antique-brass button with inner rim
    const btnOuterGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.014, 20));
    const btnOuter = enableShadow(new THREE.Mesh(btnOuterGeo, brassButtonMat));
    btnOuter.rotation.x = Math.PI / 2 - 0.12;
    btnOuter.position.set(side * 0.088, 0.33, 0.178);
    torsoPivot.add(btnOuter);

    const btnRimGeo = trackGeo(new THREE.TorusGeometry(0.014, 0.004, 8, 18));
    const btnRim = new THREE.Mesh(btnRimGeo, brassButtonMat);
    btnRim.rotation.x = -0.12;
    btnRim.position.set(side * 0.088, 0.33, 0.185);
    torsoPivot.add(btnRim);
  };
  makeStrap(-1);
  makeStrap(1);

  // --- SEAMLESS ARTICULATED ARMS, RIBBED CUFFS & SCULPTED HANDS ---
  const upperSleeveProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.05, -0.005),
    new THREE.Vector2(0.06, -0.045),
    new THREE.Vector2(0.055, -0.11),
    new THREE.Vector2(0.048, -0.168),
    new THREE.Vector2(0.0, -0.172),
  ];
  const upperSleeveGeo = trackGeo(new THREE.LatheGeometry(upperSleeveProfile, 18));

  const forearmSleeveProfile = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.046, 0.01),
    new THREE.Vector2(0.048, -0.04),
    new THREE.Vector2(0.043, -0.105),
    new THREE.Vector2(0.038, -0.125),
    new THREE.Vector2(0.0, -0.126),
  ];
  const forearmSleeveGeo = trackGeo(new THREE.LatheGeometry(forearmSleeveProfile, 18));

  const makeArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.186, 0.365, 0);
    torsoPivot.add(shoulderPivot);

    // Rounded sweater shoulder cap tucked inside torso (zero seam break on raise/wave!)
    const shoulderBallGeo = trackGeo(new THREE.SphereGeometry(0.068, 18, 14));
    const shoulderBall = enableShadow(new THREE.Mesh(shoulderBallGeo, sweaterMat));
    shoulderBall.position.set(side * 0.008, -0.018, 0);
    shoulderPivot.add(shoulderBall);

    // Continuous tapered upper sleeve
    const upperSleeve = enableShadow(new THREE.Mesh(upperSleeveGeo, sweaterMat));
    upperSleeve.position.set(side * 0.018, -0.01, 0);
    upperSleeve.rotation.z = side * 0.11;
    shoulderPivot.add(upperSleeve);

    // Elbow pivot nested inside upper sleeve
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.034, -0.168, 0.004);
    shoulderPivot.add(elbowPivot);

    // Cozy long-sleeve forearm
    const forearm = enableShadow(new THREE.Mesh(forearmSleeveGeo, sweaterMat));
    forearm.position.set(0, 0, 0.004);
    forearm.rotation.x = -0.14;
    elbowPivot.add(forearm);

    // Soft ribbed knit wrist cuff
    const wristCuffGeo = trackGeo(new THREE.TorusGeometry(0.039, 0.012, 10, 18));
    const wristCuff = enableShadow(new THREE.Mesh(wristCuffGeo, ribCollarMat));
    wristCuff.rotation.x = Math.PI / 2 - 0.14;
    wristCuff.position.set(0, -0.118, 0.018);
    elbowPivot.add(wristCuff);

    // Warm skin wrist transition
    const wristGeo = trackGeo(new THREE.CylinderGeometry(0.029, 0.031, 0.03, 14));
    const wrist = enableShadow(new THREE.Mesh(wristGeo, bodySkinMat));
    wrist.position.set(0, -0.132, 0.02);
    elbowPivot.add(wrist);

    // Sculpted palm with gentle knuckle taper
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.156, 0.026);
    handGroup.rotation.x = -0.12;
    elbowPivot.add(handGroup);

    const palmGeo = trackGeo(new THREE.SphereGeometry(0.038, 16, 14));
    palmGeo.scale(0.98, 1.04, 0.68);
    const palm = enableShadow(new THREE.Mesh(palmGeo, bodySkinMat));
    handGroup.add(palm);

    // Soft sculpted fingers (child-friendly cute proportions)
    const fingerSpecs = [
      { x: -side * 0.021, y: -0.042, z: 0.003, len: 0.026, r: 0.011, rz: side * 0.08 },
      { x: -side * 0.006, y: -0.046, z: 0.004, len: 0.03, r: 0.0115, rz: 0 },
      { x: side * 0.01, y: -0.044, z: 0.003, len: 0.028, r: 0.011, rz: -side * 0.06 },
      { x: side * 0.024, y: -0.037, z: 0.0, len: 0.021, r: 0.0095, rz: -side * 0.14 },
    ];
    for (const f of fingerSpecs) {
      const fGeo = trackGeo(new THREE.CapsuleGeometry(f.r, f.len, 5, 8));
      const finger = enableShadow(new THREE.Mesh(fGeo, bodySkinMat));
      finger.position.set(f.x, f.y, f.z);
      finger.rotation.z = f.rz;
      finger.rotation.x = 0.22;
      handGroup.add(finger);
    }

    // Soft opposable thumb
    const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.0125, 0.025, 6, 10));
    const thumb = enableShadow(new THREE.Mesh(thumbGeo, bodySkinMat));
    thumb.position.set(-side * 0.034, -0.008, 0.012);
    thumb.rotation.z = side * 0.68;
    thumb.rotation.x = 0.25;
    handGroup.add(thumb);

    return { shoulderPivot, elbowPivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // --- NECK & SCULPTED HEAD ---
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.425, 0);
  torsoPivot.add(neckPivot);

  const neckProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.066, 0.005),
    new THREE.Vector2(0.056, 0.05),
    new THREE.Vector2(0.053, 0.095),
    new THREE.Vector2(0.0, 0.105),
  ];
  const neckGeo = trackGeo(new THREE.LatheGeometry(neckProfile, 20));
  const neck = enableShadow(new THREE.Mesh(neckGeo, bodySkinMat));
  neckPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, 0.075, 0);
  neckPivot.add(headPivot);

  // Continuous sculpted animated-film head (zero detached cheek balls!)
  const headGeo = trackGeo(createSculptedHeadGeometry());
  const headMesh = enableShadow(new THREE.Mesh(headGeo, headSkinMat));
  headMesh.position.set(0, 0.23, 0);
  // Rotate so SphereGeometry +Z UV face zone points cleanly forward (+Z)
  headMesh.rotation.y = 0;
  headPivot.add(headMesh);

  // Sculpted ears with soft curved outer helix rim and warm inner concha
  const makeEar = (side: -1 | 1) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.252, 0.215, -0.014);
    earGroup.rotation.y = side * -0.18;

    const earShellGeo = trackGeo(new THREE.SphereGeometry(0.054, 18, 14));
    earShellGeo.scale(0.48, 1.12, 0.84);
    const earShell = enableShadow(new THREE.Mesh(earShellGeo, bodySkinMat));
    earGroup.add(earShell);

    const helixGeo = trackGeo(
      new THREE.TorusGeometry(0.04, 0.012, 10, 18, Math.PI * 1.35),
    );
    const helix = enableShadow(new THREE.Mesh(helixGeo, bodySkinMat));
    helix.rotation.y = side * (Math.PI / 2);
    helix.rotation.z = side > 0 ? -0.4 : 0.4;
    helix.position.set(side * 0.006, 0.006, 0);
    earGroup.add(helix);

    const conchaGeo = trackGeo(new THREE.SphereGeometry(0.028, 12, 10));
    conchaGeo.scale(0.36, 0.82, 0.62);
    const concha = new THREE.Mesh(conchaGeo, innerEarMat);
    concha.position.set(side * 0.014, -0.002, 0.012);
    earGroup.add(concha);

    headPivot.add(earGroup);
  };
  makeEar(-1);
  makeEar(1);

  // Cute sculpted child button nose (teardrop curve sitting softly on the face bridge)
  const noseGeo = trackGeo(new THREE.SphereGeometry(0.029, 18, 14));
  const nosePos = noseGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < nosePos.count; i++) {
    const nx = nosePos.getX(i);
    const ny = nosePos.getY(i);
    const nz = nosePos.getZ(i);
    const bridgeT = THREE.MathUtils.clamp(ny / 0.029, -1, 1);
    const scaleX = THREE.MathUtils.lerp(1.18, 0.72, (bridgeT + 1) * 0.5);
    const zPush = bridgeT < 0 ? 0.008 * (1 + bridgeT) : 0;
    nosePos.setXYZ(i, nx * scaleX, ny * 0.92, nz * 1.05 + zPush);
  }
  nosePos.needsUpdate = true;
  noseGeo.computeVertexNormals();
  const nose = enableShadow(new THREE.Mesh(noseGeo, noseSkinMat));
  nose.position.set(0, 0.19, 0.244);
  headPivot.add(nose);

  // --- EXPRESSIVE LARGE ANIMATED-FILM EYES, LASHES, LIDS & TAPERED BROWS ---
  const makeEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.092, 0.244, 0.196);
    eyeSocket.rotation.y = side * 0.2;
    headPivot.add(eyeSocket);

    const eyeBallGeo = trackGeo(new THREE.SphereGeometry(0.062, 28, 22));
    const eyeBall = new THREE.Mesh(eyeBallGeo, eyeBallMat);
    eyeBall.rotation.y = -Math.PI / 2;
    eyeSocket.add(eyeBall);

    // Sculpted upper eyelash line hugging the eye curve for unmistakable warmth & appeal
    const lashCurvePts = [
      new THREE.Vector3(-side * 0.048, 0.024, 0.044),
      new THREE.Vector3(-side * 0.015, 0.044, 0.056),
      new THREE.Vector3(side * 0.024, 0.042, 0.053),
      new THREE.Vector3(side * 0.054, 0.022, 0.036),
    ];
    const lashGeo = trackGeo(
      createTaperedCurveGeometry(
        lashCurvePts,
        (t) => THREE.MathUtils.lerp(0.004, 0.0095, Math.sin(Math.pow(t, 0.85) * Math.PI)),
        16,
        8,
        0.75,
      ),
    );
    const upperLash = new THREE.Mesh(lashGeo, lashMat);
    upperLash.position.z = 0.004;
    eyeSocket.add(upperLash);

    // Upper eyelid dome smoothly tucked inside the socket recess
    const upperLidGeo = trackGeo(
      new THREE.SphereGeometry(0.0655, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    );
    const upperLid = new THREE.Mesh(upperLidGeo, eyelidMat);
    upperLid.rotation.x = -0.98;
    eyeSocket.add(upperLid);

    // Lower eyelid dome for natural smiling eye-squints
    const lowerLidGeo = trackGeo(
      new THREE.SphereGeometry(0.0645, 22, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38),
    );
    const lowerLid = new THREE.Mesh(lowerLidGeo, eyelidMat);
    lowerLid.rotation.x = 0.66;
    eyeSocket.add(lowerLid);

    // Sculpted tapered friendly eyebrow (fuller near nose, graceful taper outward)
    const browPts = [
      new THREE.Vector3(-side * 0.044, 0.002, 0.008),
      new THREE.Vector3(-side * 0.01, 0.016, 0.016),
      new THREE.Vector3(side * 0.024, 0.012, 0.01),
      new THREE.Vector3(side * 0.046, -0.004, -0.008),
    ];
    const browGeo = trackGeo(
      createTaperedCurveGeometry(
        browPts,
        (t) => THREE.MathUtils.lerp(0.013, 0.006, Math.pow(t, 1.15)),
        14,
        8,
        0.68,
      ),
    );
    const brow = enableShadow(new THREE.Mesh(browGeo, browMat), false, false);
    brow.position.set(0, 0.088, 0.026);
    eyeSocket.add(brow);

    return { eyeSocket, eyeBall, upperLid, lowerLid, upperLash, brow };
  };

  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  // --- INTEGRATED EXPRESSIVE MOUTH (smooth lips, curved teeth arc, tongue) ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, 0.125, 0.228);
  headPivot.add(mouthGroup);

  // Natural resting smile curve hugging the flattened mouth pocket
  const smileGeo = trackGeo(
    createTaperedCurveGeometry(
      [
        new THREE.Vector3(-0.056, 0.014, -0.016),
        new THREE.Vector3(-0.026, -0.006, -0.001),
        new THREE.Vector3(0.0, -0.011, 0.004),
        new THREE.Vector3(0.026, -0.006, -0.001),
        new THREE.Vector3(0.056, 0.014, -0.016),
      ],
      (t) => THREE.MathUtils.lerp(0.004, 0.0078, Math.sin(t * Math.PI)),
      16,
      8,
      0.7,
    ),
  );
  const smileLine = new THREE.Mesh(smileGeo, lipMat);
  mouthGroup.add(smileLine);

  // Open mouth group scaled cleanly by audio amplitude
  const openMouthGroup = new THREE.Group();
  openMouthGroup.position.set(0, -0.004, -0.002);
  openMouthGroup.scale.set(1, 0.001, 1);
  openMouthGroup.visible = false;
  mouthGroup.add(openMouthGroup);

  // Soft sculpted lip surround
  const lipRingGeo = trackGeo(new THREE.TorusGeometry(0.04, 0.0082, 10, 24));
  lipRingGeo.scale(1.16, 0.78, 0.65);
  const lipRing = new THREE.Mesh(lipRingGeo, lipMat);
  openMouthGroup.add(lipRing);

  // Warm shadowed interior cavity
  const cavityGeo = trackGeo(new THREE.SphereGeometry(0.04, 18, 14));
  cavityGeo.scale(1.12, 0.74, 0.45);
  const cavity = new THREE.Mesh(cavityGeo, mouthCavityMat);
  cavity.position.set(0, 0, -0.008);
  openMouthGroup.add(cavity);

  // Curved upper teeth arc (looks cute & soft, never boxy!)
  const teethGeo = trackGeo(
    new THREE.TorusGeometry(0.036, 0.009, 8, 16, Math.PI * 0.72),
  );
  teethGeo.scale(1.1, 0.55, 0.6);
  const teeth = new THREE.Mesh(teethGeo, teethMat);
  teeth.position.set(0, 0.008, 0.001);
  teeth.rotation.z = Math.PI * 0.14;
  openMouthGroup.add(teeth);

  // Cute rounded pink tongue inside bottom rim
  const tongueGeo = trackGeo(new THREE.SphereGeometry(0.028, 14, 10));
  tongueGeo.scale(1.16, 0.5, 0.8);
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.position.set(0, -0.018, 0.004);
  openMouthGroup.add(tongue);

  // --- SCULPTED STYLIZED VOLUMETRIC HAIR (18 tapered sculpted locks!) ---
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.238, -0.014);
  headPivot.add(hairGroup);

  // Inner fitted cranium hair cap (seamless hairline coverage behind sculpted locks)
  const capGeo = trackGeo(
    new THREE.SphereGeometry(0.262, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.6),
  );
  capGeo.scale(1.06, 1.03, 1.02);
  const cap = enableShadow(new THREE.Mesh(capGeo, hairMat));
  cap.rotation.x = -0.3;
  cap.position.set(0, 0.015, -0.018);
  hairGroup.add(cap);

  // Lower nape fullness volume
  const napeGeo = trackGeo(new THREE.SphereGeometry(0.236, 22, 16));
  napeGeo.scale(1.04, 0.88, 0.84);
  const nape = enableShadow(new THREE.Mesh(napeGeo, hairMat));
  nape.position.set(0, -0.048, -0.072);
  hairGroup.add(nape);

  // Helper to attach a sculpted tapered hair lock
  const addLock = (
    pts: Array<[number, number, number]>,
    w: number,
    h: number,
    tip = 0.14,
  ) => {
    const geo = trackGeo(
      createHairLockGeometry(
        pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        w,
        h,
        tip,
        14,
        9,
        0.16,
      ),
    );
    const lock = enableShadow(new THREE.Mesh(geo, hairMat));
    hairGroup.add(lock);
  };

  // Swept front bangs framing forehead softly without hiding the expressive brows/eyes
  addLock(
    [
      [-0.06, 0.265, 0.04],
      [-0.125, 0.225, 0.175],
      [-0.165, 0.145, 0.225],
      [-0.185, 0.072, 0.215],
    ],
    0.056,
    0.036,
  );
  addLock(
    [
      [-0.02, 0.275, 0.06],
      [-0.065, 0.235, 0.198],
      [-0.095, 0.158, 0.242],
      [-0.078, 0.095, 0.246],
    ],
    0.062,
    0.038,
  );
  addLock(
    [
      [0.025, 0.278, 0.065],
      [0.03, 0.242, 0.205],
      [0.015, 0.162, 0.248],
      [-0.028, 0.112, 0.248],
    ],
    0.064,
    0.04,
  );
  addLock(
    [
      [0.068, 0.268, 0.05],
      [0.118, 0.228, 0.188],
      [0.135, 0.158, 0.235],
      [0.108, 0.098, 0.236],
    ],
    0.058,
    0.037,
  );
  addLock(
    [
      [0.11, 0.245, 0.02],
      [0.178, 0.195, 0.155],
      [0.205, 0.125, 0.196],
      [0.212, 0.052, 0.178],
    ],
    0.052,
    0.035,
  );

  // Cute temple / sideburn locks curving neatly around the ears
  addLock(
    [
      [-0.17, 0.19, 0.03],
      [-0.248, 0.11, 0.088],
      [-0.262, 0.025, 0.078],
      [-0.246, -0.045, 0.055],
    ],
    0.044,
    0.032,
  );
  addLock(
    [
      [0.17, 0.19, 0.03],
      [0.248, 0.11, 0.088],
      [0.262, 0.025, 0.078],
      [0.246, -0.045, 0.055],
    ],
    0.044,
    0.032,
  );

  // Upper crown volume layers for a lush, dynamic film silhouette
  addLock(
    [
      [-0.02, 0.25, -0.06],
      [-0.09, 0.295, 0.02],
      [-0.16, 0.255, 0.09],
      [-0.22, 0.18, 0.1],
    ],
    0.068,
    0.042,
  );
  addLock(
    [
      [0.01, 0.25, -0.05],
      [0.08, 0.302, 0.025],
      [0.16, 0.255, 0.08],
      [0.225, 0.175, 0.085],
    ],
    0.068,
    0.042,
  );
  addLock(
    [
      [-0.03, 0.255, -0.09],
      [-0.05, 0.295, -0.02],
      [-0.02, 0.28, 0.09],
      [0.03, 0.23, 0.17],
    ],
    0.066,
    0.044,
  );

  // Playful hero cowlick tufts at the crown (height calibrated around y = 1.46m!)
  addLock(
    [
      [0.0, 0.245, -0.01],
      [0.022, 0.305, 0.022],
      [0.076, 0.328, 0.024],
      [0.128, 0.296, 0.01],
    ],
    0.038,
    0.028,
    0.1,
  );
  addLock(
    [
      [-0.02, 0.24, -0.02],
      [-0.036, 0.298, -0.005],
      [-0.082, 0.312, 0.01],
      [-0.118, 0.282, 0.01],
    ],
    0.032,
    0.024,
    0.12,
  );

  // Back & side volume locks (so 3/4 angles & gentle head turns look sculpted all around)
  addLock(
    [
      [-0.06, 0.24, -0.06],
      [-0.14, 0.18, -0.18],
      [-0.17, 0.05, -0.225],
      [-0.14, -0.065, -0.195],
    ],
    0.064,
    0.038,
  );
  addLock(
    [
      [0.06, 0.24, -0.06],
      [0.14, 0.18, -0.18],
      [0.17, 0.05, -0.225],
      [0.14, -0.065, -0.195],
    ],
    0.064,
    0.038,
  );
  addLock(
    [
      [0.0, 0.245, -0.08],
      [0.0, 0.16, -0.21],
      [0.0, 0.02, -0.245],
      [0.0, -0.095, -0.205],
    ],
    0.072,
    0.042,
  );
  addLock(
    [
      [-0.12, 0.2, -0.04],
      [-0.23, 0.12, -0.08],
      [-0.255, 0.0, -0.08],
      [-0.22, -0.085, -0.06],
    ],
    0.054,
    0.035,
  );
  addLock(
    [
      [0.12, 0.2, -0.04],
      [0.23, 0.12, -0.08],
      [0.255, 0.0, -0.08],
      [0.22, -0.085, -0.06],
    ],
    0.054,
    0.035,
  );

  // --- SMOOTH DAMPED ANIMATION STATE (100% preserved CharacterRig contract) ---
  const anim = {
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    eyeYaw: 0,
    eyePitch: 0,
    mouthOpen: 0,
    mouthWidth: 1,
    smileBoost: 0,
    browLift: 0,
    browTilt: 0,
    leftUpperZ: -0.22,
    rightUpperZ: 0.22,
    leftUpperX: 0,
    rightUpperX: 0,
    leftElbowX: -0.18,
    rightElbowX: -0.18,
    bodyBounceY: 0,
    torsoLeanX: 0,
    torsoSwayZ: 0,
    squashY: 1,
  };

  const damp = THREE.MathUtils.damp;

  function update(state: AvatarRuntimeState) {
    const t = state.elapsed;
    const dt = Math.min(state.delta, 0.05);

    // 1. Subtle breathing & alive idle rhythm
    const breath = Math.sin(t * 2.15);
    const breathFast = Math.sin(t * 4.4);
    let targetBodyY = breath * 0.007;
    let targetSquashY = 1 + breath * 0.006;
    let targetTorsoLeanX = 0.02;
    let targetTorsoSwayZ = Math.sin(t * 0.9) * 0.016;

    // 2. Head & gaze targets
    let targetHeadYaw = Math.sin(t * 0.65) * 0.052;
    let targetHeadPitch = Math.sin(t * 0.9) * 0.025;
    let targetHeadRoll = Math.sin(t * 0.55) * 0.03;
    let targetEyeYaw = 0;
    let targetEyePitch = 0;

    if (state.lookTarget === 'left') {
      targetHeadYaw = -0.24;
      targetEyeYaw = -0.24;
    } else if (state.lookTarget === 'right') {
      targetHeadYaw = 0.24;
      targetEyeYaw = 0.24;
    } else if (state.lookTarget === 'up') {
      targetHeadPitch = -0.15;
      targetEyePitch = -0.18;
    }

    // 3. Expressions & welcoming arm posture
    let targetSmileBoost = 0.22;
    let targetBrowLift = 0;
    let targetBrowTilt = 0;

    let targetLeftUpperZ = -0.23 - breath * 0.022;
    let targetRightUpperZ = 0.23 + breath * 0.022;
    let targetLeftUpperX = -0.05;
    let targetRightUpperX = -0.05;
    let targetLeftElbowX = -0.22;
    let targetRightElbowX = -0.22;

    if (state.emotion === 'happy') {
      targetSmileBoost = 0.95;
      targetBrowLift = 0.015;
      targetBodyY += Math.abs(Math.sin(t * 3.8)) * 0.012;
    } else if (state.emotion === 'surprised') {
      targetSmileBoost = 0.1;
      targetBrowLift = 0.026;
      targetHeadPitch -= 0.06;
    } else if (state.emotion === 'thinking' || state.isProcessing) {
      targetSmileBoost = -0.08;
      targetBrowTilt = 0.18;
      targetBrowLift = 0.008;
      targetHeadRoll = 0.13;
      targetHeadYaw = 0.15;
      targetHeadPitch = -0.07;
      targetEyeYaw = 0.2;
      targetEyePitch = -0.2;
      targetRightUpperZ = 0.42;
      targetRightUpperX = -0.78;
      targetRightElbowX = -1.1;
    }

    if (state.isListening) {
      const listenPulse = Math.min(1, state.listenerAmplitude * 1.4);
      targetTorsoLeanX = 0.07 + listenPulse * 0.04;
      targetHeadRoll = -0.07 + Math.sin(t * 1.4) * 0.022;
      targetHeadPitch = 0.045 + Math.sin(t * 2.2) * listenPulse * 0.045;
      targetBrowLift = 0.012 + listenPulse * 0.01;
      targetSmileBoost = 0.48;
    }

    if (state.isSpeaking) {
      const speechEnergy = state.speechAmplitude;
      targetHeadPitch += Math.sin(t * 5.2) * 0.042 * (0.35 + speechEnergy);
      targetHeadYaw += Math.sin(t * 2.7) * 0.055;
      targetHeadRoll += Math.cos(t * 3.1) * 0.032;
      targetBodyY += speechEnergy * 0.013;
      targetSmileBoost = Math.max(targetSmileBoost, 0.58);
      targetLeftUpperZ = -0.32 - speechEnergy * 0.14;
      targetRightUpperZ = 0.32 + speechEnergy * 0.16;
      targetLeftUpperX = -0.26 - Math.sin(t * 4.1) * 0.17 * (0.4 + speechEnergy);
      targetRightUpperX = -0.3 - Math.cos(t * 3.6) * 0.2 * (0.4 + speechEnergy);
      targetLeftElbowX = -0.56 - speechEnergy * 0.2;
      targetRightElbowX = -0.6 - speechEnergy * 0.22;
    }

    // 4. Layered gesture overlays
    if (state.gesture === 'wave') {
      targetRightUpperZ = 1.98;
      targetRightUpperX = -0.18;
      targetRightElbowX = -0.45 + Math.sin(t * 10.5) * 0.3;
      targetHeadRoll = -0.085;
      targetSmileBoost = 1.0;
    } else if (state.gesture === 'nod') {
      targetHeadPitch += Math.sin(t * 7.2) * 0.145;
    } else if (state.gesture === 'tilt') {
      targetHeadRoll = 0.18;
      targetBrowLift = 0.016;
    } else if (state.gesture === 'celebrate') {
      targetLeftUpperZ = -2.08;
      targetRightUpperZ = 2.08;
      targetLeftElbowX = -0.24 + breathFast * 0.1;
      targetRightElbowX = -0.24 - breathFast * 0.1;
      targetBodyY += Math.abs(Math.sin(t * 6.5)) * 0.035;
      targetSquashY = 1 + Math.sin(t * 6.5) * 0.022;
      targetSmileBoost = 1.0;
    }

    // 5. Lip-sync target driven by real audio amplitude
    let targetMouthOpen = 0;
    let targetMouthWidth = 1;
    if (state.isSpeaking) {
      targetMouthOpen = THREE.MathUtils.clamp(state.speechAmplitude * 1.38, 0.08, 1.18);
      targetMouthWidth = 0.94 + Math.sin(t * 9.5) * 0.14;
    } else if (state.emotion === 'surprised') {
      targetMouthOpen = 0.72;
      targetMouthWidth = 0.65;
    }

    // Smooth exponential damping across all joints
    anim.headYaw = damp(anim.headYaw, targetHeadYaw, 5.5, dt);
    anim.headPitch = damp(anim.headPitch, targetHeadPitch, 5.5, dt);
    anim.headRoll = damp(anim.headRoll, targetHeadRoll, 5.0, dt);
    anim.eyeYaw = damp(anim.eyeYaw, targetEyeYaw, 9.0, dt);
    anim.eyePitch = damp(anim.eyePitch, targetEyePitch, 9.0, dt);
    anim.mouthOpen = damp(anim.mouthOpen, targetMouthOpen, 18.0, dt);
    anim.mouthWidth = damp(anim.mouthWidth, targetMouthWidth, 14.0, dt);
    anim.smileBoost = damp(anim.smileBoost, targetSmileBoost, 6.0, dt);
    anim.browLift = damp(anim.browLift, targetBrowLift, 7.0, dt);
    anim.browTilt = damp(anim.browTilt, targetBrowTilt, 7.0, dt);
    anim.leftUpperZ = damp(anim.leftUpperZ, targetLeftUpperZ, 6.0, dt);
    anim.rightUpperZ = damp(anim.rightUpperZ, targetRightUpperZ, 6.0, dt);
    anim.leftUpperX = damp(anim.leftUpperX, targetLeftUpperX, 6.0, dt);
    anim.rightUpperX = damp(anim.rightUpperX, targetRightUpperX, 6.0, dt);
    anim.leftElbowX = damp(anim.leftElbowX, targetLeftElbowX, 7.0, dt);
    anim.rightElbowX = damp(anim.rightElbowX, targetRightElbowX, 7.0, dt);
    anim.bodyBounceY = damp(anim.bodyBounceY, targetBodyY, 7.0, dt);
    anim.torsoLeanX = damp(anim.torsoLeanX, targetTorsoLeanX, 4.5, dt);
    anim.torsoSwayZ = damp(anim.torsoSwayZ, targetTorsoSwayZ, 4.5, dt);
    anim.squashY = damp(anim.squashY, targetSquashY, 8.0, dt);

    bodyGroup.position.y = anim.bodyBounceY;
    torsoPivot.rotation.set(anim.torsoLeanX, 0, anim.torsoSwayZ);
    torsoPivot.scale.set(1 / Math.sqrt(anim.squashY), anim.squashY, 1 / Math.sqrt(anim.squashY));

    neckPivot.rotation.set(anim.headPitch * 0.35, anim.headYaw * 0.3, anim.headRoll * 0.25);
    headPivot.rotation.set(anim.headPitch * 0.7, anim.headYaw * 0.72, anim.headRoll * 0.75);

    leftArm.shoulderPivot.rotation.set(anim.leftUpperX, 0, anim.leftUpperZ);
    rightArm.shoulderPivot.rotation.set(anim.rightUpperX, 0, anim.rightUpperZ);
    leftArm.elbowPivot.rotation.set(anim.leftElbowX, 0, 0);
    rightArm.elbowPivot.rotation.set(anim.rightElbowX, 0, 0);

    // Eyes: gaze + blinking + lash drop + warm smile squint
    const eyeSquint = Math.max(0, anim.smileBoost) * 0.14;
    const upperLidAngle = THREE.MathUtils.lerp(-0.98, 0.28, state.blinkWeight);
    const lowerLidAngle = THREE.MathUtils.lerp(0.68, 0.3, eyeSquint);

    leftEye.upperLid.rotation.x = upperLidAngle;
    rightEye.upperLid.rotation.x = upperLidAngle;
    leftEye.lowerLid.rotation.x = lowerLidAngle;
    rightEye.lowerLid.rotation.x = lowerLidAngle;

    // Upper lashes gently lower in sync during a blink
    const lashDrop = state.blinkWeight * 0.036;
    leftEye.upperLash.position.y = -lashDrop;
    rightEye.upperLash.position.y = -lashDrop;

    leftEye.eyeBall.rotation.set(anim.eyePitch * 0.45, -Math.PI / 2 + anim.eyeYaw * 0.45, 0);
    rightEye.eyeBall.rotation.set(anim.eyePitch * 0.45, -Math.PI / 2 + anim.eyeYaw * 0.45, 0);

    leftEye.brow.position.y = 0.088 + anim.browLift;
    rightEye.brow.position.y = 0.088 + anim.browLift + (state.isProcessing ? 0.008 : 0);
    leftEye.brow.rotation.z = -anim.browTilt;
    rightEye.brow.rotation.z = anim.browTilt * 0.4;

    // Articulated mouth lip-sync & gentle resting smile
    if (anim.mouthOpen > 0.045) {
      openMouthGroup.visible = true;
      smileLine.visible = false;
      openMouthGroup.scale.set(
        anim.mouthWidth,
        THREE.MathUtils.clamp(anim.mouthOpen, 0.12, 1.18),
        1,
      );
    } else {
      openMouthGroup.visible = false;
      smileLine.visible = true;
      smileLine.scale.set(
        0.96 + Math.max(0, anim.smileBoost) * 0.2,
        0.78 + anim.smileBoost * 0.48,
        1,
      );
    }
  }

  function dispose() {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }

  return {
    sourceType: 'procedural',
    displayName: 'Léo (Personagem 3D)',
    root,
    update,
    dispose,
  };
}
