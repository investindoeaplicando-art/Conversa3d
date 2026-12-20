import * as THREE from 'three';
import type { AvatarRuntimeState, CharacterRig } from '../types/character';

/**
 * Generates crisp procedural canvas textures so the default 3D child character
 * has warm, tactile surfaces (knit stripes, denim weave, rich eyes, soft blush)
 * with zero external asset dependencies or 404s.
 */
function createIrisTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Clean sclera base
  ctx.fillStyle = '#FCFBF8';
  ctx.fillRect(0, 0, size, size);

  // Subtle upper sclera shadow for depth
  const scleraGrad = ctx.createLinearGradient(0, 0, 0, size);
  scleraGrad.addColorStop(0, 'rgba(180, 175, 190, 0.25)');
  scleraGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Outer iris dark limbal ring
  const irisR = size * 0.36;
  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.22, cx, cy, irisR);
  irisGrad.addColorStop(0, '#9E6135');
  irisGrad.addColorStop(0.55, '#6B3B1E');
  irisGrad.addColorStop(0.86, '#3D2010');
  irisGrad.addColorStop(1, '#261209');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Subtle radial iris fibers for lifelike sparkle
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    ctx.rotate((Math.PI * 2) / 48);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(218, 160, 96, 0.26)' : 'rgba(60, 28, 12, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(irisR * 0.38, 0);
    ctx.lineTo(irisR * 0.88, 0);
    ctx.stroke();
    void angle;
  }
  ctx.restore();

  // Deep warm pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#17100D';
  ctx.fill();

  // Primary bright catchlight (top-left)
  ctx.beginPath();
  ctx.ellipse(cx - irisR * 0.3, cy - irisR * 0.32, irisR * 0.21, irisR * 0.16, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Secondary tiny catchlight (bottom-right)
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.28, cy + irisR * 0.28, irisR * 0.085, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createStripedShirtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFF7E4';
  ctx.fillRect(0, 0, size, size);

  // Soft sunny gold stripes
  ctx.fillStyle = '#F2C14E';
  const stripeH = 26;
  for (let y = 0; y < size; y += stripeH * 2) {
    ctx.fillRect(0, y, size, stripeH);
  }

  // Subtle knitted cotton texture lines
  ctx.fillStyle = 'rgba(130, 95, 45, 0.045)';
  for (let x = 0; x < size; x += 6) {
    ctx.fillRect(x, 0, 2, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.5);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createDenimTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#337A97';
  ctx.fillRect(0, 0, size, size);

  // Diagonal woven twill lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(14, 42, 58, 0.08)';
  for (let i = -size; i < size * 2; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - size, size);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createHairTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#6E462C');
  grad.addColorStop(0.5, '#593722');
  grad.addColorStop(1, '#442818');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft hair strand variation
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(165, 118, 78, 0.14)' : 'rgba(32, 16, 8, 0.12)';
    ctx.fillRect(x, 0, 2, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createBlushTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, r * 0.05, r, r, r);
  grad.addColorStop(0, 'rgba(240, 128, 122, 0.52)');
  grad.addColorStop(0.55, 'rgba(240, 128, 122, 0.2)');
  grad.addColorStop(1, 'rgba(240, 128, 122, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, r * 0.1, r, r, r);
  grad.addColorStop(0, 'rgba(30, 41, 59, 0.24)');
  grad.addColorStop(0.5, 'rgba(30, 41, 59, 0.10)');
  grad.addColorStop(0.85, 'rgba(30, 41, 59, 0.02)');
  grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds an expressive, welcoming, multi-part stylized 3D child character ("Léo")
 * grounded flush at y = 0, used as the immediate default avatar until the user
 * optionally loads a custom .vrm file.
 */
export function createProceduralChildAvatar(maxAnisotropy = 4): CharacterRig {
  const root = new THREE.Group();
  root.name = 'ProceduralChildAvatar_Leo';

  // Textures & disposable pool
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

  const irisTex = trackTex(createIrisTexture(maxAnisotropy));
  const shirtTex = trackTex(createStripedShirtTexture(maxAnisotropy));
  const denimTex = trackTex(createDenimTexture(maxAnisotropy));
  const hairTex = trackTex(createHairTexture(maxAnisotropy));
  const blushTex = trackTex(createBlushTexture());
  const shadowTex = trackTex(createContactShadowTexture());

  // Calibrated PBR materials with clear roughness separation
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7cbb0,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  const innerEarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9a68b,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hairTex,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2e1c,
      roughness: 0.7,
      metalness: 0.0,
    }),
  );
  const eyeBallMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    }),
  );
  const eyelidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2bf9f,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  const blushMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: blushTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  const lipLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc96c61,
      roughness: 0.52,
      metalness: 0.0,
    }),
  );
  const mouthCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c1f24,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const tongueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe97c82,
      roughness: 0.55,
      metalness: 0.0,
    }),
  );
  const teethMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffaf2,
      roughness: 0.35,
      metalness: 0.0,
    }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: shirtTex,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const denimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: denimTex,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const denimCuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x539ab5,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const brassButtonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2b150,
      roughness: 0.22,
      metalness: 0.9,
      clearcoat: 0.4,
    }),
  );
  const shoeUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbfaf7,
      roughness: 0.48,
      metalness: 0.0,
    }),
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe76f51,
      roughness: 0.45,
      metalness: 0.0,
    }),
  );
  const shoeSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe3e8,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );

  // Helper to mark shadows
  const enableShadow = (mesh: THREE.Mesh, cast = true, receive = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  };

  // Soft studio contact shadow grounded at y = 0.002
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.72));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    }),
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.002, 0.01);
  root.add(shadowPlane);

  // --- BODY ROOT (animated for subtle breathing / bounce) ---
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bodyRoot';
  root.add(bodyGroup);

  // --- LEGS & SNEAKERS (planted firmly at y = 0) ---
  const legSpread = 0.115;
  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * legSpread, 0, 0);

    // Sneaker rubber sole (bottom at y = 0)
    const soleGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.078, 0.036, 20));
    soleGeo.scale(0.92, 1, 1.48);
    const sole = enableShadow(new THREE.Mesh(soleGeo, shoeSoleMat), true, true);
    sole.position.set(0, 0.018, 0.042);
    legGroup.add(sole);

    // Sneaker body
    const shoeBodyGeo = trackGeo(new THREE.SphereGeometry(0.072, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56));
    shoeBodyGeo.scale(0.9, 1.08, 1.46);
    const shoeBody = enableShadow(new THREE.Mesh(shoeBodyGeo, shoeUpperMat));
    shoeBody.position.set(0, 0.032, 0.042);
    legGroup.add(shoeBody);

    // Coral heel accent tab
    const heelGeo = trackGeo(new THREE.SphereGeometry(0.042, 14, 12));
    heelGeo.scale(1.05, 0.85, 0.72);
    const heel = enableShadow(new THREE.Mesh(heelGeo, shoeAccentMat));
    heel.position.set(0, 0.068, -0.04);
    legGroup.add(heel);

    // Ankle sock rim
    const sockGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.058, 0.045, 18));
    const sock = enableShadow(new THREE.Mesh(sockGeo, collarMat));
    sock.position.set(0, 0.102, 0);
    legGroup.add(sock);

    // Rolled denim cuff
    const cuffGeo = trackGeo(new THREE.TorusGeometry(0.064, 0.018, 12, 22));
    const cuff = enableShadow(new THREE.Mesh(cuffGeo, denimCuffMat));
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.128, 0);
    legGroup.add(cuff);

    // Leg pant cylinder
    const pantGeo = trackGeo(new THREE.CylinderGeometry(0.074, 0.064, 0.25, 20));
    const pant = enableShadow(new THREE.Mesh(pantGeo, denimMat));
    pant.position.set(0, 0.255, 0);
    legGroup.add(pant);

    return legGroup;
  };

  root.add(makeLeg(-1));
  root.add(makeLeg(1));

  // --- TORSO & OVERALLS ---
  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'torsoPivot';
  torsoPivot.position.set(0, 0.36, 0);
  bodyGroup.add(torsoPivot);

  // Pelvis / denim shorts base
  const pelvisGeo = trackGeo(new THREE.SphereGeometry(0.205, 24, 18));
  pelvisGeo.scale(1.04, 0.74, 0.86);
  const pelvis = enableShadow(new THREE.Mesh(pelvisGeo, denimMat));
  pelvis.position.set(0, 0.06, 0);
  torsoPivot.add(pelvis);

  // Upper striped knit shirt torso
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.195, 0.34, 24));
  torsoGeo.scale(1.04, 1, 0.84);
  const torso = enableShadow(new THREE.Mesh(torsoGeo, shirtMat));
  torso.position.set(0, 0.24, 0);
  torsoPivot.add(torso);

  // Rounded shoulder cap
  const shoulderCapGeo = trackGeo(new THREE.SphereGeometry(0.172, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55));
  shoulderCapGeo.scale(1.08, 0.6, 0.84);
  const shoulderCap = enableShadow(new THREE.Mesh(shoulderCapGeo, shirtMat));
  shoulderCap.position.set(0, 0.38, 0);
  torsoPivot.add(shoulderCap);

  // Cream neckline collar
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.085, 0.022, 12, 24));
  const collar = enableShadow(new THREE.Mesh(collarGeo, collarMat));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.435, 0.01);
  torsoPivot.add(collar);

  // Overall bib front panel
  const bibShape = new THREE.Shape();
  bibShape.moveTo(-0.115, -0.09);
  bibShape.lineTo(0.115, -0.09);
  bibShape.quadraticCurveTo(0.125, 0.08, 0.1, 0.115);
  bibShape.lineTo(-0.1, 0.115);
  bibShape.quadraticCurveTo(-0.125, 0.08, -0.115, -0.09);

  const bibGeo = trackGeo(
    new THREE.ExtrudeGeometry(bibShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012,
    }),
  );
  const bib = enableShadow(new THREE.Mesh(bibGeo, denimMat));
  bib.position.set(0, 0.21, 0.132);
  bib.rotation.x = -0.08;
  torsoPivot.add(bib);

  // Front denim pocket
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-0.056, 0.035);
  pocketShape.lineTo(0.056, 0.035);
  pocketShape.lineTo(0.056, -0.022);
  pocketShape.quadraticCurveTo(0, -0.055, -0.056, -0.022);
  pocketShape.closePath();

  const pocketGeo = trackGeo(
    new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.006,
      bevelThickness: 0.006,
    }),
  );
  const pocket = enableShadow(new THREE.Mesh(pocketGeo, denimCuffMat));
  pocket.position.set(0, 0.21, 0.172);
  pocket.rotation.x = -0.08;
  torsoPivot.add(pocket);

  // Overall shoulder straps + brass buttons
  const makeStrap = (side: -1 | 1) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.095, 0.32, 0.155),
      new THREE.Vector3(side * 0.105, 0.448, 0.055),
      new THREE.Vector3(side * 0.105, 0.445, -0.065),
      new THREE.Vector3(side * 0.1, 0.18, -0.152),
    ]);
    const strapGeo = trackGeo(new THREE.TubeGeometry(curve, 20, 0.024, 10, false));
    strapGeo.scale(1, 1, 0.72);
    const strap = enableShadow(new THREE.Mesh(strapGeo, denimMat));
    torsoPivot.add(strap);

    // Metallic brass button on front bib corner
    const buttonGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 18));
    const button = enableShadow(new THREE.Mesh(buttonGeo, brassButtonMat));
    button.rotation.x = Math.PI / 2 - 0.1;
    button.position.set(side * 0.095, 0.312, 0.172);
    torsoPivot.add(button);
  };
  makeStrap(-1);
  makeStrap(1);

  // --- ARTICULATED ARMS & HANDS ---
  const makeArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.205, 0.375, 0);
    torsoPivot.add(shoulderPivot);

    // Soft shirt sleeve cap
    const sleeveGeo = trackGeo(new THREE.SphereGeometry(0.068, 16, 14));
    sleeveGeo.scale(1.05, 1.15, 0.95);
    const sleeve = enableShadow(new THREE.Mesh(sleeveGeo, shirtMat));
    sleeve.position.set(side * 0.022, -0.032, 0);
    shoulderPivot.add(sleeve);

    // Upper arm
    const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.044, 0.145, 16));
    const upperArm = enableShadow(new THREE.Mesh(upperArmGeo, skinMat));
    upperArm.position.set(side * 0.032, -0.115, 0);
    upperArm.rotation.z = side * 0.14;
    shoulderPivot.add(upperArm);

    // Elbow pivot
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.042, -0.185, 0.005);
    shoulderPivot.add(elbowPivot);

    const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.043, 0.038, 0.135, 16));
    const forearm = enableShadow(new THREE.Mesh(forearmGeo, skinMat));
    forearm.position.set(0, -0.068, 0.01);
    forearm.rotation.x = -0.15;
    elbowPivot.add(forearm);

    // Cute rounded hand palm
    const handGeo = trackGeo(new THREE.SphereGeometry(0.046, 16, 14));
    handGeo.scale(0.95, 1.08, 0.78);
    const hand = enableShadow(new THREE.Mesh(handGeo, skinMat));
    hand.position.set(0, -0.152, 0.024);
    elbowPivot.add(hand);

    // Thumb silhouette
    const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.015, 0.028, 6, 10));
    const thumb = enableShadow(new THREE.Mesh(thumbGeo, skinMat));
    thumb.position.set(-side * 0.038, -0.138, 0.038);
    thumb.rotation.z = side * 0.55;
    elbowPivot.add(thumb);

    return { shoulderPivot, elbowPivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // --- NECK & HEAD ---
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.43, 0);
  torsoPivot.add(neckPivot);

  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.066, 0.1, 18));
  const neck = enableShadow(new THREE.Mesh(neckGeo, skinMat));
  neck.position.set(0, 0.04, 0);
  neckPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0, 0.08, 0);
  neckPivot.add(headPivot);

  // Cute oversized stylized child head
  const headRadius = 0.258;
  const headGeo = trackGeo(new THREE.SphereGeometry(headRadius, 36, 28));
  headGeo.scale(1.06, 0.99, 1.02);
  const headMesh = enableShadow(new THREE.Mesh(headGeo, skinMat));
  headMesh.position.set(0, 0.23, 0);
  headPivot.add(headMesh);

  // Rounded cheeks accent volume (soft fuller lower face)
  const cheekVolGeo = trackGeo(new THREE.SphereGeometry(0.115, 18, 14));
  cheekVolGeo.scale(1.05, 0.85, 0.72);
  const leftCheekVol = enableShadow(new THREE.Mesh(cheekVolGeo, skinMat));
  leftCheekVol.position.set(-0.145, 0.175, 0.145);
  headPivot.add(leftCheekVol);
  const rightCheekVol = enableShadow(new THREE.Mesh(cheekVolGeo, skinMat));
  rightCheekVol.position.set(0.145, 0.175, 0.145);
  headPivot.add(rightCheekVol);

  // Rosy blush decals
  const blushGeo = trackGeo(new THREE.PlaneGeometry(0.11, 0.075));
  const leftBlush = new THREE.Mesh(blushGeo, blushMat);
  leftBlush.position.set(-0.14, 0.175, 0.236);
  leftBlush.rotation.y = -0.34;
  headPivot.add(leftBlush);
  const rightBlush = new THREE.Mesh(blushGeo, blushMat);
  rightBlush.position.set(0.14, 0.175, 0.236);
  rightBlush.rotation.y = 0.34;
  headPivot.add(rightBlush);

  // Ears with warm inner recess
  const makeEar = (side: -1 | 1) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.268, 0.215, -0.015);

    const earGeo = trackGeo(new THREE.SphereGeometry(0.056, 16, 14));
    earGeo.scale(0.58, 1.08, 0.82);
    const ear = enableShadow(new THREE.Mesh(earGeo, skinMat));
    earGroup.add(ear);

    const innerGeo = trackGeo(new THREE.SphereGeometry(0.032, 12, 10));
    innerGeo.scale(0.45, 0.85, 0.65);
    const inner = new THREE.Mesh(innerGeo, innerEarMat);
    inner.position.set(side * 0.012, 0, 0.015);
    earGroup.add(inner);

    headPivot.add(earGroup);
  };
  makeEar(-1);
  makeEar(1);

  // Soft button nose
  const noseGeo = trackGeo(new THREE.SphereGeometry(0.032, 16, 14));
  noseGeo.scale(1.12, 0.88, 0.96);
  const nose = enableShadow(new THREE.Mesh(noseGeo, innerEarMat));
  nose.position.set(0, 0.195, 0.264);
  headPivot.add(nose);

  // --- EXPRESSIVE EYES + GAZE + EYELIDS ---
  const makeEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.095, 0.242, 0.218);
    eyeSocket.rotation.y = side * 0.18;
    headPivot.add(eyeSocket);

    const eyeBallGeo = trackGeo(new THREE.SphereGeometry(0.06, 24, 20));
    const eyeBall = new THREE.Mesh(eyeBallGeo, eyeBallMat);
    // Rotate sphere UV front (+X/+Z alignment for SphereGeometry so iris faces +Z)
    eyeBall.rotation.y = -Math.PI / 2;
    eyeSocket.add(eyeBall);

    // Upper eyelid dome covering top half when blinking
    const upperLidGeo = trackGeo(
      new THREE.SphereGeometry(0.0645, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    );
    const upperLid = new THREE.Mesh(upperLidGeo, eyelidMat);
    upperLid.rotation.x = -0.95; // open position tucked above eye
    eyeSocket.add(upperLid);

    // Subtle soft lower lid for smiling squints
    const lowerLidGeo = trackGeo(
      new THREE.SphereGeometry(0.0635, 20, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38),
    );
    const lowerLid = new THREE.Mesh(lowerLidGeo, eyelidMat);
    lowerLid.rotation.x = 0.62;
    eyeSocket.add(lowerLid);

    // Curved friendly eyebrow
    const browCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.042, 0, 0),
      new THREE.Vector3(0, 0.016, 0.008),
      new THREE.Vector3(0.042, 0, 0),
    );
    const browGeo = trackGeo(new THREE.TubeGeometry(browCurve, 12, 0.011, 8, false));
    const brow = enableShadow(new THREE.Mesh(browGeo, browMat), false, false);
    brow.position.set(0, 0.088, 0.025);
    eyeSocket.add(brow);

    return { eyeSocket, eyeBall, upperLid, lowerLid, brow };
  };

  const leftEye = makeEye(-1);
  const rightEye = makeEye(1);

  // --- ARTICULATED MOUTH (lip-sync + expressions) ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, 0.128, 0.242);
  headPivot.add(mouthGroup);

  // Closed friendly smile arc
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.056, 0.012, -0.014),
    new THREE.Vector3(0, -0.014, 0.008),
    new THREE.Vector3(0.056, 0.012, -0.014),
  );
  const smileGeo = trackGeo(new THREE.TubeGeometry(smileCurve, 16, 0.0075, 8, false));
  const smileLine = new THREE.Mesh(smileGeo, lipLineMat);
  mouthGroup.add(smileLine);

  // Open mouth cavity group (scaled smoothly during speech)
  const openMouthGroup = new THREE.Group();
  openMouthGroup.position.set(0, -0.006, 0.002);
  openMouthGroup.scale.set(1, 0.001, 1);
  openMouthGroup.visible = false;
  mouthGroup.add(openMouthGroup);

  // Soft lip rim around open mouth
  const lipRingGeo = trackGeo(new THREE.TorusGeometry(0.042, 0.0085, 10, 22));
  lipRingGeo.scale(1.12, 0.78, 0.75);
  const lipRing = new THREE.Mesh(lipRingGeo, lipLineMat);
  openMouthGroup.add(lipRing);

  // Warm dark cavity backing
  const cavityGeo = trackGeo(new THREE.SphereGeometry(0.042, 18, 14));
  cavityGeo.scale(1.08, 0.75, 0.48);
  const cavity = new THREE.Mesh(cavityGeo, mouthCavityMat);
  cavity.position.set(0, 0, -0.008);
  openMouthGroup.add(cavity);

  // Subtle upper teeth hint
  const teethGeo = trackGeo(new THREE.BoxGeometry(0.052, 0.016, 0.014));
  const teeth = new THREE.Mesh(teethGeo, teethMat);
  teeth.position.set(0, 0.017, 0.004);
  openMouthGroup.add(teeth);

  // Friendly tongue hint
  const tongueGeo = trackGeo(new THREE.SphereGeometry(0.028, 14, 10));
  tongueGeo.scale(1.15, 0.55, 0.85);
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.position.set(0, -0.019, 0.005);
  openMouthGroup.add(tongue);

  // --- SCULPTED LAYERED HAIR ---
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.252, -0.02);
  headPivot.add(hairGroup);

  // Main hair crown cap
  const crownGeo = trackGeo(new THREE.SphereGeometry(0.278, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.58));
  crownGeo.scale(1.07, 1.0, 1.04);
  const crown = enableShadow(new THREE.Mesh(crownGeo, hairMat));
  crown.rotation.x = -0.22;
  hairGroup.add(crown);

  // Back hair fullness
  const backHairGeo = trackGeo(new THREE.SphereGeometry(0.245, 22, 18));
  backHairGeo.scale(1.06, 0.9, 0.85);
  const backHair = enableShadow(new THREE.Mesh(backHairGeo, hairMat));
  backHair.position.set(0, -0.045, -0.068);
  hairGroup.add(backHair);

  // Sweeping fringe tufts framing the forehead warmly
  const tuftSpecs = [
    { pos: [-0.145, 0.11, 0.205], scale: [0.09, 0.072, 0.065], rot: [0.25, -0.35, -0.45] },
    { pos: [-0.045, 0.14, 0.238], scale: [0.1, 0.068, 0.065], rot: [0.3, -0.1, -0.2] },
    { pos: [0.07, 0.135, 0.235], scale: [0.095, 0.065, 0.062], rot: [0.3, 0.18, 0.25] },
    { pos: [0.165, 0.105, 0.195], scale: [0.088, 0.072, 0.062], rot: [0.22, 0.38, 0.42] },
    // Sideburns near ears
    { pos: [-0.252, 0.015, 0.055], scale: [0.048, 0.105, 0.068], rot: [0.1, 0, -0.12] },
    { pos: [0.252, 0.015, 0.055], scale: [0.048, 0.105, 0.068], rot: [0.1, 0, 0.12] },
  ];
  for (const spec of tuftSpecs) {
    const tGeo = trackGeo(new THREE.SphereGeometry(1, 16, 12));
    tGeo.scale(spec.scale[0], spec.scale[1], spec.scale[2]);
    const tuft = enableShadow(new THREE.Mesh(tGeo, hairMat));
    tuft.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    tuft.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    hairGroup.add(tuft);
  }

  // Playful little cowlick curl on top of the head
  const cowlickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.245, 0.02),
    new THREE.Vector3(0.03, 0.315, 0.04),
    new THREE.Vector3(0.085, 0.325, 0.025),
    new THREE.Vector3(0.11, 0.29, 0.01),
  ]);
  const cowlickGeo = trackGeo(new THREE.TubeGeometry(cowlickCurve, 14, 0.024, 10, false));
  const cowlick = enableShadow(new THREE.Mesh(cowlickGeo, hairMat));
  hairGroup.add(cowlick);

  // Smooth state values damped per frame (zero abrupt snaps)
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

    // 1. Subtle breathing & idle presence
    const breath = Math.sin(t * 2.15);
    const breathFast = Math.sin(t * 4.4);
    let targetBodyY = breath * 0.008;
    let targetSquashY = 1 + breath * 0.007;
    let targetTorsoLeanX = 0.02;
    let targetTorsoSwayZ = Math.sin(t * 0.9) * 0.018;

    // 2. Head & gaze targets based on conversation state
    let targetHeadYaw = Math.sin(t * 0.65) * 0.055;
    let targetHeadPitch = Math.sin(t * 0.9) * 0.028;
    let targetHeadRoll = Math.sin(t * 0.55) * 0.032;
    let targetEyeYaw = 0;
    let targetEyePitch = 0;

    if (state.lookTarget === 'left') {
      targetHeadYaw = -0.24;
      targetEyeYaw = -0.24;
    } else if (state.lookTarget === 'right') {
      targetHeadYaw = 0.24;
      targetEyeYaw = 0.24;
    } else if (state.lookTarget === 'up') {
      targetHeadPitch = -0.16;
      targetEyePitch = -0.18;
    }

    // 3. Facial expressions & posture per state
    let targetSmileBoost = 0.15;
    let targetBrowLift = 0;
    let targetBrowTilt = 0;

    let targetLeftUpperZ = -0.24 - breath * 0.025;
    let targetRightUpperZ = 0.24 + breath * 0.025;
    let targetLeftUpperX = -0.05;
    let targetRightUpperX = -0.05;
    let targetLeftElbowX = -0.22;
    let targetRightElbowX = -0.22;

    if (state.emotion === 'happy') {
      targetSmileBoost = 0.95;
      targetBrowLift = 0.016;
      targetBodyY += Math.abs(Math.sin(t * 3.8)) * 0.014;
    } else if (state.emotion === 'surprised') {
      targetSmileBoost = 0.1;
      targetBrowLift = 0.028;
      targetHeadPitch -= 0.06;
    } else if (state.emotion === 'thinking' || state.isProcessing) {
      targetSmileBoost = -0.08;
      targetBrowTilt = 0.18;
      targetBrowLift = 0.008;
      targetHeadRoll = 0.14;
      targetHeadYaw = 0.16;
      targetHeadPitch = -0.08;
      targetEyeYaw = 0.2;
      targetEyePitch = -0.22;
      // Hand gently raised thoughtfully near chin
      targetRightUpperZ = 0.42;
      targetRightUpperX = -0.78;
      targetRightElbowX = -1.1;
    }

    if (state.isListening) {
      const listenPulse = Math.min(1, state.listenerAmplitude * 1.4);
      targetTorsoLeanX = 0.08 + listenPulse * 0.04;
      targetHeadRoll = -0.075 + Math.sin(t * 1.4) * 0.025;
      targetHeadPitch = 0.05 + Math.sin(t * 2.2) * listenPulse * 0.05;
      targetBrowLift = 0.012 + listenPulse * 0.01;
      targetSmileBoost = 0.42;
    }

    if (state.isSpeaking) {
      const speechEnergy = state.speechAmplitude;
      targetHeadPitch += Math.sin(t * 5.2) * 0.045 * (0.35 + speechEnergy);
      targetHeadYaw += Math.sin(t * 2.7) * 0.06;
      targetHeadRoll += Math.cos(t * 3.1) * 0.035;
      targetBodyY += speechEnergy * 0.014;
      targetSmileBoost = Math.max(targetSmileBoost, 0.55);
      // Warm conversational arm movement while speaking
      targetLeftUpperZ = -0.34 - speechEnergy * 0.14;
      targetRightUpperZ = 0.34 + speechEnergy * 0.16;
      targetLeftUpperX = -0.28 - Math.sin(t * 4.1) * 0.18 * (0.4 + speechEnergy);
      targetRightUpperX = -0.32 - Math.cos(t * 3.6) * 0.22 * (0.4 + speechEnergy);
      targetLeftElbowX = -0.58 - speechEnergy * 0.2;
      targetRightElbowX = -0.62 - speechEnergy * 0.22;
    }

    // 4. Layered gesture overlays
    if (state.gesture === 'wave') {
      targetRightUpperZ = 2.05;
      targetRightUpperX = -0.18;
      targetRightElbowX = -0.45 + Math.sin(t * 10.5) * 0.32;
      targetHeadRoll = -0.09;
      targetSmileBoost = 1.0;
    } else if (state.gesture === 'nod') {
      targetHeadPitch += Math.sin(t * 7.2) * 0.15;
    } else if (state.gesture === 'tilt') {
      targetHeadRoll = 0.19;
      targetBrowLift = 0.018;
    } else if (state.gesture === 'celebrate') {
      targetLeftUpperZ = -2.15;
      targetRightUpperZ = 2.15;
      targetLeftElbowX = -0.25 + breathFast * 0.1;
      targetRightElbowX = -0.25 - breathFast * 0.1;
      targetBodyY += Math.abs(Math.sin(t * 6.5)) * 0.038;
      targetSquashY = 1 + Math.sin(t * 6.5) * 0.025;
      targetSmileBoost = 1.0;
    }

    // 5. Lip-sync target (driven by real audio amplitude)
    let targetMouthOpen = 0;
    let targetMouthWidth = 1;
    if (state.isSpeaking) {
      targetMouthOpen = THREE.MathUtils.clamp(state.speechAmplitude * 1.38, 0.08, 1.18);
      targetMouthWidth = 0.92 + Math.sin(t * 9.5) * 0.14;
    } else if (state.emotion === 'surprised') {
      targetMouthOpen = 0.72;
      targetMouthWidth = 0.65;
    }

    // Apply smooth exponential damping to every joint & expression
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

    // Apply transforms to rig nodes
    bodyGroup.position.y = anim.bodyBounceY;
    torsoPivot.rotation.set(anim.torsoLeanX, 0, anim.torsoSwayZ);
    torsoPivot.scale.set(1 / Math.sqrt(anim.squashY), anim.squashY, 1 / Math.sqrt(anim.squashY));

    neckPivot.rotation.set(anim.headPitch * 0.35, anim.headYaw * 0.3, anim.headRoll * 0.25);
    headPivot.rotation.set(anim.headPitch * 0.7, anim.headYaw * 0.72, anim.headRoll * 0.75);

    leftArm.shoulderPivot.rotation.set(anim.leftUpperX, 0, anim.leftUpperZ);
    rightArm.shoulderPivot.rotation.set(anim.rightUpperX, 0, anim.rightUpperZ);
    leftArm.elbowPivot.rotation.set(anim.leftElbowX, 0, 0);
    rightArm.elbowPivot.rotation.set(anim.rightElbowX, 0, 0);

    // Eyes: gaze + natural blink + gentle smile squint
    const eyeSquint = Math.max(0, anim.smileBoost) * 0.14;
    const upperLidAngle = THREE.MathUtils.lerp(-0.98, 0.25, state.blinkWeight);
    const lowerLidAngle = THREE.MathUtils.lerp(0.68, 0.28, eyeSquint);

    leftEye.upperLid.rotation.x = upperLidAngle;
    rightEye.upperLid.rotation.x = upperLidAngle;
    leftEye.lowerLid.rotation.x = lowerLidAngle;
    rightEye.lowerLid.rotation.x = lowerLidAngle;

    leftEye.eyeBall.rotation.set(anim.eyePitch * 0.45, -Math.PI / 2 + anim.eyeYaw * 0.45, 0);
    rightEye.eyeBall.rotation.set(anim.eyePitch * 0.45, -Math.PI / 2 + anim.eyeYaw * 0.45, 0);

    leftEye.brow.position.y = 0.088 + anim.browLift;
    rightEye.brow.position.y = 0.088 + anim.browLift + (state.isProcessing ? 0.008 : 0);
    leftEye.brow.rotation.z = -anim.browTilt;
    rightEye.brow.rotation.z = anim.browTilt * 0.4;

    // Blush warmth reacts to happiness
    blushMat.opacity = 0.65 + Math.max(0, anim.smileBoost) * 0.35;

    // Mouth lip-sync & smile blend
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
      smileLine.scale.set(0.95 + Math.max(0, anim.smileBoost) * 0.22, 0.72 + anim.smileBoost * 0.55, 1);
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
