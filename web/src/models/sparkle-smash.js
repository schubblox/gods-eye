import * as THREE from 'three';

export const SPARKLE_SMASH_DEFAULTS = {
  snoutColor: '#F5F3F7',
  frontColor: '#F294BE',
  midColor: '#9867D6',
  rearColor: '#3B6FE8',
  maneColorA: '#E83EA0',
  maneColorB: '#2A95F5',
  tailColor: '#2B8BF2',
  hornColor: '#FACC15',
  rimRingColor: '#8B4CE6',
  chassisColor: '#1F242E',
  tireColor: '#212429',
  shockColor: '#A855F7',
  wheelScale: 1.0,
  bodyLift: 0.0,
  hornScale: 1.0,
  jumpPitch: 12,
  wheelSpin: 0.55,
  suspensionBounce: 0.45,
  hornGlow: 0.45,
  headlights: true,
  showMane: true,
  showTail: true,
  showExhaust: true,
  showDecals: true,
  clearcoat: 0.72,
  paintPreset: 'classic',
};

export const SPARKLE_SMASH_PRESETS = {
  classic: {
    label: 'Classic Sparkle',
    snoutColor: '#F5F3F7',
    frontColor: '#F294BE',
    midColor: '#9867D6',
    rearColor: '#3B6FE8',
    maneColorA: '#E83EA0',
    maneColorB: '#2A95F5',
    tailColor: '#2B8BF2',
    hornColor: '#FACC15',
    rimRingColor: '#8B4CE6',
    shockColor: '#A855F7',
  },
  neon: {
    label: 'Cyber Neon',
    snoutColor: '#E5E7EB',
    frontColor: '#FF4FD8',
    midColor: '#7C3AED',
    rearColor: '#06B6D4',
    maneColorA: '#FF3D9A',
    maneColorB: '#22D3EE',
    tailColor: '#22D3EE',
    hornColor: '#A3E635',
    rimRingColor: '#22D3EE',
    shockColor: '#FF4FD8',
  },
  royal: {
    label: 'Royal Gold',
    snoutColor: '#FFFBEB',
    frontColor: '#FB7185',
    midColor: '#6D28D9',
    rearColor: '#1E1B4B',
    maneColorA: '#F59E0B',
    maneColorB: '#C084FC',
    tailColor: '#F59E0B',
    hornColor: '#FDE047',
    rimRingColor: '#F59E0B',
    shockColor: '#F59E0B',
  },
  frost: {
    label: 'Frost Comet',
    snoutColor: '#F8FAFC',
    frontColor: '#7DD3FC',
    midColor: '#A78BFA',
    rearColor: '#1D4ED8',
    maneColorA: '#38BDF8',
    maneColorB: '#E0F2FE',
    tailColor: '#60A5FA',
    hornColor: '#E2E8F0',
    rimRingColor: '#38BDF8',
    shockColor: '#7DD3FC',
  },
};

function drawBodyTexture(params) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Horizontal gradient from rear (u=0 -> -X) to front snout (u=1 -> +X)
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0.0, params.rearColor);
  grad.addColorStop(0.32, params.midColor);
  grad.addColorStop(0.68, params.frontColor);
  grad.addColorStop(0.84, params.frontColor);
  grad.addColorStop(0.91, params.snoutColor);
  grad.addColorStop(1.0, params.snoutColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle glossy vertical shading along roofline and lower belly
  const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
  vGrad.addColorStop(0.45, 'rgba(255,255,255,0)');
  vGrad.addColorStop(1, 'rgba(18,10,36,0.24)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle sparkle specks across the paint
  for (let i = 0; i < 160; i++) {
    const sx = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 920;
    const sy = (Math.cos(i * 78.233) * 0.5 + 0.5) * 460 + 20;
    const r = (i % 5 === 0) ? 2.4 : 1.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,220,255,0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized dark snout contour line, fierce nostril & mouth grin on the front (u=0.83..0.99)
  ctx.save();
  // Cheek seam line
  ctx.strokeStyle = 'rgba(40,18,52,0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(855, 195);
  ctx.quadraticCurveTo(840, 295, 868, 390);
  ctx.stroke();

  // Fierce nostril
  ctx.fillStyle = '#1B1422';
  ctx.beginPath();
  ctx.ellipse(935, 292, 16, 11, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(938, 288, 5, 3, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Stylized fierce smirk / muzzle line
  ctx.strokeStyle = '#1B1422';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(995, 360);
  ctx.quadraticCurveTo(930, 386, 868, 358);
  ctx.stroke();

  // Little fierce white tooth grin hint
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(962, 368);
  ctx.lineTo(942, 375);
  ctx.lineTo(950, 386);
  ctx.closePath();
  ctx.fill();

  // Expressive angled unicorn eye above cheek
  ctx.fillStyle = '#16111F';
  ctx.beginPath();
  ctx.moveTo(760, 175);
  ctx.quadraticCurveTo(806, 142, 838, 178);
  ctx.quadraticCurveTo(796, 196, 760, 175);
  ctx.fill();
  ctx.fillStyle = '#F2F5FA';
  ctx.beginPath();
  ctx.ellipse(804, 170, 13, 9, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = params.midColor;
  ctx.beginPath();
  ctx.arc(808, 170, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0F0A18';
  ctx.beginPath();
  ctx.arc(810, 170, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(806, 166, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (params.showDecals) {
    // Sparkling stars around rear flank
    const drawStar = (cx, cy, ro, ri, fill) => {
      ctx.save();
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? ro : ri;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawStar(105, 190, 18, 5, 'rgba(255,255,255,0.85)');
    drawStar(288, 222, 13, 3.5, 'rgba(254,240,138,0.92)');
    drawStar(335, 345, 14, 4, 'rgba(255,255,255,0.82)');
    drawStar(150, 370, 11, 3, 'rgba(249,168,212,0.9)');

    // "Sparkle SMASH" flank decal
    ctx.save();
    ctx.translate(210, 290);
    ctx.rotate(-0.08);
    ctx.font = 'italic 700 32px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#1E1038';
    ctx.strokeText('Sparkle', 0, -24);
    ctx.fillStyle = '#F9A8D4';
    ctx.fillText('Sparkle', 0, -24);

    ctx.font = '900 46px "Space Grotesk", sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#0B1224';
    ctx.strokeText('SMASH', 4, 18);
    const smGrad = ctx.createLinearGradient(-75, -12, 85, 22);
    smGrad.addColorStop(0, '#FFFFFF');
    smGrad.addColorStop(0.5, '#FDE047');
    smGrad.addColorStop(1, '#F472B6');
    ctx.fillStyle = smGrad;
    ctx.fillText('SMASH', 4, 18);
    ctx.restore();

    // Small Monster Jam–style triangular crest near rear lower door
    ctx.save();
    ctx.translate(455, 345);
    ctx.beginPath();
    ctx.moveTo(-28, -22);
    ctx.lineTo(28, -22);
    ctx.lineTo(0, 26);
    ctx.closePath();
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FACC15';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MJ', 0, -2);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawTireSidewallTexture(tireColor, rimRingColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = tireColor;
  ctx.fillRect(0, 0, 512, 512);

  // Radial sidewall rubber bands
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Outer lug notches around sidewall rim
  ctx.fillStyle = '#131518';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
    ctx.rotate(a);
    ctx.fillRect(-16, -12, 32, 24);
    ctx.restore();
  }

  // Painted white "BKT" sidewall lettering (twice, opposite sides)
  const drawText = (angle) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#F3F4F6';
    ctx.font = '900 42px "Space Grotesk", "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BKT', 0, -184);
    ctx.restore();
  };
  drawText(0);
  drawText(Math.PI);

  // Inner subtle beadlock accent reflection ring
  ctx.strokeStyle = `${rimRingColor}44`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawSponsorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14171E';
  ctx.fillRect(0, 0, 512, 192);

  const badgeColors = ['#EF4444', '#FACC15', '#3B82F6', '#FFFFFF', '#F97316', '#A855F7', '#10B981', '#EC4899'];
  const labels = ['BKT', 'MJ', 'SPIN', 'NITRO', 'PRO', '4X4', 'V8', 'GEAR', 'MAX', 'REV', 'APEX', 'JAM'];
  let idx = 0;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      const bx = 18 + col * 80;
      const by = 18 + row * 54;
      const bg = badgeColors[(idx * 3 + row) % badgeColors.length];
      ctx.fillStyle = bg;
      ctx.fillRect(bx, by, 68, 40);
      ctx.fillStyle = bg === '#FFFFFF' || bg === '#FACC15' ? '#111827' : '#FFFFFF';
      ctx.font = '800 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[idx % labels.length], bx + 34, by + 21);
      idx += 1;
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMonsterWheel(tireMat, sidewallMat, rimDarkMat, rimRingMat, boltMat) {
  const wheel = new THREE.Group();
  const radius = 0.72;
  const width = 0.62;

  // Main tire carcass
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32, 1, false);
  tireGeo.rotateX(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, [tireMat, sidewallMat, sidewallMat]);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheel.add(tireMesh);

  // Heavy deep-tread chevron V-lugs around circumference
  const lugCount = 16;
  const lugGeo = new THREE.BoxGeometry(0.16, 0.085, 0.25);
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    for (const side of [-1, 1]) {
      const lug = new THREE.Mesh(lugGeo, tireMat);
      const rLug = radius + 0.015;
      lug.position.set(cos * rLug, sin * rLug, side * 0.145);
      lug.rotation.z = a + Math.PI / 2;
      lug.rotation.y = side * 0.42;
      lug.castShadow = true;
      wheel.add(lug);
    }
  }

  // Deep-dish black rim barrels & signature purple beadlock rings (both sides)
  for (const side of [-1, 1]) {
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.042, 12, 32), rimRingMat);
    rimRing.position.z = side * (width / 2 - 0.01);
    wheel.add(rimRing);

    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.31, 0.09, 24), rimDarkMat);
    dish.rotation.x = Math.PI / 2;
    dish.position.z = side * (width / 2 - 0.04);
    wheel.add(dish);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.11, 16), rimRingMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = side * (width / 2 - 0.01);
    wheel.add(hub);

    // Beadlock bolts
    const boltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.03, 6);
    boltGeo.rotateX(Math.PI / 2);
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(Math.cos(ba) * 0.37, Math.sin(ba) * 0.37, side * (width / 2 + 0.032));
      wheel.add(bolt);
    }
  }

  return wheel;
}

function createCoiloverShock(from, to, springMat, metalMat) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const group = new THREE.Group();
  group.position.copy(from);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, len, 10), metalMat);
  rod.position.y = len / 2;
  group.add(rod);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, len * 0.42, 12), metalMat);
  upper.position.y = len * 0.72;
  group.add(upper);

  // Helical coil spring
  const turns = 7;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * 0.068, len * (0.2 + t * 0.56), Math.sin(ang) * 0.068));
  }
  const springGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.017, 6, false);
  const spring = new THREE.Mesh(springGeo, springMat);
  group.add(spring);

  return group;
}

export function buildSparkleSmash(data = {}, _unusedMat = null) {
  const p = { ...SPARKLE_SMASH_DEFAULTS, ...(data.metadata?.params || {}) };
  const isWire = Boolean(data.wireframe);
  const root = new THREE.Group();
  const animParts = { sparkleSmash: true, wheels: [], params: p };

  // Dynamic tilt wrapper for monster jump pitch
  const pitchGroup = new THREE.Group();
  pitchGroup.rotation.z = THREE.MathUtils.degToRad(p.jumpPitch || 0);
  root.add(pitchGroup);
  animParts.pitchGroup = pitchGroup;

  // Materials
  const bodyTex = drawBodyTexture(p);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: bodyTex,
    metalness: Math.min(0.85, data.metalness ?? 0.24),
    roughness: Math.max(0.08, data.roughness ?? 0.22),
    clearcoat: p.clearcoat ?? 0.72,
    clearcoatRoughness: 0.16,
    wireframe: isWire,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: p.tireColor,
    roughness: 0.92,
    metalness: 0.04,
    wireframe: isWire,
  });

  const sidewallTex = drawTireSidewallTexture(p.tireColor, p.rimRingColor);
  const sidewallMat = new THREE.MeshStandardMaterial({
    map: sidewallTex,
    roughness: 0.85,
    metalness: 0.06,
    wireframe: isWire,
  });

  const rimDarkMat = new THREE.MeshStandardMaterial({
    color: '#17191E',
    metalness: 0.82,
    roughness: 0.26,
    wireframe: isWire,
  });

  const rimRingMat = new THREE.MeshStandardMaterial({
    color: p.rimRingColor,
    metalness: 0.72,
    roughness: 0.24,
    emissive: p.rimRingColor,
    emissiveIntensity: 0.12,
    wireframe: isWire,
  });

  const chassisMat = new THREE.MeshStandardMaterial({
    color: p.chassisColor,
    metalness: 0.78,
    roughness: 0.38,
    wireframe: isWire,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#D8DFE8',
    metalness: 0.95,
    roughness: 0.14,
    wireframe: isWire,
  });

  const shockMat = new THREE.MeshStandardMaterial({
    color: p.shockColor,
    metalness: 0.55,
    roughness: 0.28,
    emissive: p.shockColor,
    emissiveIntensity: 0.16,
    wireframe: isWire,
  });

  const hornMat = new THREE.MeshStandardMaterial({
    color: p.hornColor,
    metalness: 0.42,
    roughness: 0.24,
    emissive: p.hornColor,
    emissiveIntensity: p.hornGlow ?? 0.45,
    wireframe: isWire,
  });

  const windowMat = new THREE.MeshStandardMaterial({
    color: '#0D1017',
    metalness: 0.9,
    roughness: 0.12,
    transparent: true,
    opacity: 0.76,
    wireframe: isWire,
  });

  // ── 1. SUSPENSION, AXLES & 4 GIANT WHEELS ──────────────────────────────────
  const wheelY = 0.72 * p.wheelScale;
  const frontX = 1.1;
  const rearX = -1.1;
  const trackHalfZ = 0.92;

  const wheelPositions = [
    [frontX, wheelY, trackHalfZ],
    [frontX, wheelY, -trackHalfZ],
    [rearX, wheelY, trackHalfZ],
    [rearX, wheelY, -trackHalfZ],
  ];

  for (const [wx, wy, wz] of wheelPositions) {
    const wGroup = createMonsterWheel(tireMat, sidewallMat, rimDarkMat, rimRingMat, chromeMat);
    wGroup.position.set(wx, wy, wz);
    wGroup.scale.setScalar(p.wheelScale);
    pitchGroup.add(wGroup);
    animParts.wheels.push(wGroup);
  }

  // Heavy solid axles & differential housings
  for (const axX of [frontX, rearX]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, trackHalfZ * 2, 16), chassisMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(axX, wheelY, 0);
    axle.castShadow = true;
    pitchGroup.add(axle);

    const diff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), chassisMat);
    diff.position.set(axX, wheelY, 0);
    pitchGroup.add(diff);
  }

  // ── 2. SPRUNG BODY & CHASSIS GROUP ─────────────────────────────────────────
  const bodyWrap = new THREE.Group();
  const baseBodyY = 0.18 + (p.wheelScale - 1) * 0.42 + (p.bodyLift || 0);
  bodyWrap.position.y = baseBodyY;
  pitchGroup.add(bodyWrap);
  animParts.bodyWrap = bodyWrap;
  animParts.baseBodyY = baseBodyY;

  // Exposed lower tubular frame & belly pan with sponsor stickers
  const bellyGeo = new THREE.BoxGeometry(1.75, 0.44, 0.94);
  const sponsorTex = drawSponsorTexture();
  const sponsorMat = new THREE.MeshStandardMaterial({ map: sponsorTex, roughness: 0.45, metalness: 0.25, wireframe: isWire });
  const bellyMesh = new THREE.Mesh(bellyGeo, [chassisMat, chassisMat, chassisMat, chassisMat, sponsorMat, sponsorMat]);
  bellyMesh.position.set(0, 1.06, 0);
  bellyMesh.castShadow = true;
  bodyWrap.add(bellyMesh);

  // Diagonal 4-link bars from axles up to frame belly
  const linkCorners = [
    [frontX, wheelY - baseBodyY, 0.36, 0.25, 0.88, 0.32],
    [frontX, wheelY - baseBodyY, -0.36, 0.25, 0.88, -0.32],
    [rearX, wheelY - baseBodyY, 0.36, -0.25, 0.88, 0.32],
    [rearX, wheelY - baseBodyY, -0.36, -0.25, 0.88, -0.32],
  ];
  for (const [x1, y1, z1, x2, y2, z2] of linkCorners) {
    const a = new THREE.Vector3(x1, y1, z1);
    const b = new THREE.Vector3(x2, y2, z2);
    const len = a.distanceTo(b);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 8), chassisMat);
    bar.position.copy(a).lerp(b, 0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    bodyWrap.add(bar);
  }

  // 4 Angled Coilover Shocks
  for (const side of [-1, 1]) {
    bodyWrap.add(
      createCoiloverShock(
        new THREE.Vector3(frontX - 0.08, wheelY - baseBodyY + 0.08, side * 0.5),
        new THREE.Vector3(0.55, 1.38, side * 0.44),
        shockMat,
        chromeMat,
      ),
    );
    bodyWrap.add(
      createCoiloverShock(
        new THREE.Vector3(rearX + 0.08, wheelY - baseBodyY + 0.08, side * 0.5),
        new THREE.Vector3(-0.55, 1.38, side * 0.44),
        shockMat,
        chromeMat,
      ),
    );
  }

  // Chrome Exhaust Headers (optional toggle)
  if (p.showExhaust) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const px = -0.18 + i * 0.14;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(px, 1.24, side * 0.42),
          new THREE.Vector3(px - 0.08, 1.12, side * 0.56),
          new THREE.Vector3(px - 0.24, 0.94, side * 0.54),
        ]);
        const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.028, 8, false), chromeMat);
        bodyWrap.add(pipe);
      }
    }
  }

  // ── 3. SCULPTED UNICORN BODY SHELL (Extruded profile with normalized UVs) ──
  const shape = new THREE.Shape();
  shape.moveTo(-1.42, 1.18); // rear lower corner
  shape.quadraticCurveTo(-1.66, 1.36, -1.62, 1.66); // rump curve
  shape.quadraticCurveTo(-1.54, 1.94, -1.16, 1.96); // back deck
  shape.quadraticCurveTo(-0.72, 2.02, -0.34, 2.16); // muscular shoulders / roofline
  shape.quadraticCurveTo(0.24, 2.26, 0.64, 2.08); // brow / forehead
  shape.quadraticCurveTo(0.95, 1.92, 1.14, 1.72); // upper nose bridge
  shape.quadraticCurveTo(1.58, 1.66, 1.74, 1.44); // top of snout
  shape.quadraticCurveTo(1.82, 1.24, 1.62, 1.14); // front muzzle tip
  shape.quadraticCurveTo(1.32, 1.06, 0.96, 1.14); // chin/jawline
  shape.quadraticCurveTo(0.66, 1.22, 0.52, 1.12); // front fender cutout
  shape.lineTo(-0.75, 1.08); // lower rocker sill
  shape.quadraticCurveTo(-1.12, 1.04, -1.42, 1.18);

  const bodyDepth = 1.04;
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: bodyDepth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 5,
    curveSegments: 24,
  });
  bodyGeo.translate(0, 0, -bodyDepth / 2);

  // Normalize UVs across X/Y so the gradient + snout + Sparkle SMASH decal line up perfectly
  bodyGeo.computeBoundingBox();
  const bb = bodyGeo.boundingBox;
  const uv = bodyGeo.attributes.uv;
  const pos = bodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = (px - bb.min.x) / Math.max(bb.max.x - bb.min.x, 0.001);
    const v = (py - bb.min.y) / Math.max(bb.max.y - bb.min.y, 0.001);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyWrap.add(bodyMesh);

  // Recessed side cockpit windows + inner roll-cage bar
  for (const side of [-1, 1]) {
    const winShape = new THREE.Shape();
    winShape.moveTo(-0.22, 1.54);
    winShape.quadraticCurveTo(0.05, 1.98, 0.42, 1.88);
    winShape.quadraticCurveTo(0.55, 1.66, 0.36, 1.48);
    winShape.lineTo(-0.22, 1.54);
    const winMesh = new THREE.Mesh(new THREE.ShapeGeometry(winShape), windowMat);
    winMesh.position.z = side * (bodyDepth / 2 + 0.148);
    if (side < 0) winMesh.rotation.y = Math.PI;
    // Flip X if rotated
    if (side < 0) {
      winMesh.rotation.y = 0;
      winMesh.scale.z = -1;
      winMesh.material = windowMat.clone();
      winMesh.material.side = THREE.DoubleSide;
    }
    bodyWrap.add(winMesh);

    const cageBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), chromeMat);
    cageBar.position.set(0.14, 1.72, side * (bodyDepth / 2 + 0.155));
    cageBar.rotation.z = -0.35;
    bodyWrap.add(cageBar);
  }

  // Sculpted plush front headlights (optional toggle)
  if (p.headlights) {
    const hlMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FFF7CC',
      emissiveIntensity: 1.8,
    });
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), hlMat);
      lamp.scale.set(0.5, 0.85, 1.0);
      lamp.position.set(1.76, 1.38, side * 0.34);
      bodyWrap.add(lamp);
    }
  }

  // ── 4. SPIRAL UNICORN HORN ─────────────────────────────────────────────────
  const hornGroup = new THREE.Group();
  hornGroup.position.set(0.76, 2.04, 0);
  hornGroup.rotation.z = -0.78;
  hornGroup.scale.setScalar(p.hornScale ?? 1.0);

  const hornPts = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const baseR = (1 - t) * 0.135;
    const ridge = Math.sin(t * Math.PI * 10) * 0.016 * (1 - t * 0.4);
    hornPts.push(new THREE.Vector2(Math.max(0.008, baseR + ridge), t * 0.96));
  }
  const hornGeo = new THREE.LatheGeometry(hornPts, 24);
  const hornMesh = new THREE.Mesh(hornGeo, hornMat);
  hornMesh.castShadow = true;
  hornGroup.add(hornMesh);
  bodyWrap.add(hornGroup);
  animParts.hornMat = hornMat;
  animParts.hornGroup = hornGroup;

  // ── 5. POINTED UNICORN EARS ────────────────────────────────────────────────
  const earOuterMat = new THREE.MeshStandardMaterial({
    color: p.frontColor,
    metalness: 0.25,
    roughness: 0.28,
    wireframe: isWire,
  });
  const earInnerMat = new THREE.MeshStandardMaterial({
    color: p.midColor,
    roughness: 0.45,
    wireframe: isWire,
  });
  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(0.46, 2.18, side * 0.36);
    ear.rotation.set(side * 0.24, side * 0.18, 0.32);

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 16), earOuterMat);
    outer.scale.set(0.68, 1.0, 1.15);
    outer.castShadow = true;
    ear.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 12), earInnerMat);
    inner.position.set(0.05, -0.02, 0);
    inner.scale.set(0.5, 1.0, 1.0);
    ear.add(inner);

    bodyWrap.add(ear);
  }

  // ── 6. FLOWING MULTI-COLOR MANE ────────────────────────────────────────────
  if (p.showMane) {
    const maneGroup = new THREE.Group();
    const cA = new THREE.Color(p.maneColorA);
    const cB = new THREE.Color(p.maneColorB);
    const lockDefs = [
      [0.32, 2.28, 0, -0.22, 2.48, 0.08, -0.78, 2.30, -0.05, 0.16, 0.0],
      [0.14, 2.25, 0.18, -0.45, 2.38, 0.26, -1.04, 2.18, 0.14, 0.14, 0.22],
      [0.14, 2.25, -0.18, -0.45, 2.38, -0.26, -1.04, 2.18, -0.14, 0.14, 0.28],
      [-0.36, 2.18, 0, -0.92, 2.24, 0.06, -1.42, 1.98, 0.0, 0.15, 0.62],
      [-0.64, 2.08, 0.22, -1.16, 2.10, 0.28, -1.58, 1.88, 0.18, 0.13, 0.8],
      [-0.64, 2.08, -0.22, -1.16, 2.10, -0.28, -1.58, 1.88, -0.18, 0.13, 0.92],
    ];
    for (const [x1, y1, z1, x2, y2, z2, x3, y3, z3, rad, mix] of lockDefs) {
      const col = cA.clone().lerp(cB, mix);
      const lockMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.14,
        metalness: 0.3,
        roughness: 0.28,
        wireframe: isWire,
      });
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x1, y1, z1),
        new THREE.Vector3(x2, y2 + 0.06, z2),
        new THREE.Vector3(x3, y3, z3),
      ]);
      const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, rad, 10, false), lockMat);
      lock.castShadow = true;
      maneGroup.add(lock);
    }
    bodyWrap.add(maneGroup);
    animParts.maneGroup = maneGroup;
  }

  // ── 7. FLUFFY CURLY UNICORN TAIL ───────────────────────────────────────────
  if (p.showTail) {
    const tailGroup = new THREE.Group();
    const tailMat = new THREE.MeshStandardMaterial({
      color: p.tailColor,
      emissive: p.tailColor,
      emissiveIntensity: 0.16,
      metalness: 0.28,
      roughness: 0.28,
      wireframe: isWire,
    });
    const curls = [
      [[-1.56, 1.66, 0], [-1.96, 1.84, 0.08], [-2.18, 1.56, 0], 0.16],
      [[-1.52, 1.58, 0.16], [-1.86, 1.72, 0.28], [-2.06, 1.44, 0.18], 0.13],
      [[-1.52, 1.58, -0.16], [-1.86, 1.72, -0.28], [-2.06, 1.44, -0.18], 0.13],
      [[-1.56, 1.74, 0], [-1.86, 2.02, -0.06], [-2.12, 1.88, 0.04], 0.12],
    ];
    for (const [p0, p1, p2, rad] of curls) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(...p0),
        new THREE.Vector3(...p1),
        new THREE.Vector3(...p2),
      ]);
      const curl = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, rad, 10, false), tailMat);
      curl.castShadow = true;
      tailGroup.add(curl);
    }
    bodyWrap.add(tailGroup);
    animParts.tailGroup = tailGroup;
  }

  // ── 8. STEP-BY-STEP BUILD STAGE (1=Wireframe Chassis, 2=Clay Wheels+Frame, 3=Clay Sculpt, 4=Full Gloss Paint)
  const stage = Math.max(1, Math.min(4, Math.round(Number(p.buildStage ?? 4))));
  animParts.stage = stage;
  if (stage < 4) {
    const wireMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', wireframe: true, transparent: true, opacity: 0.8 });
    const clayMat = new THREE.MeshStandardMaterial({ color: '#C6C1BA', roughness: 0.88, metalness: 0.04 });
    const darkClayMat = new THREE.MeshStandardMaterial({ color: '#5A5D66', roughness: 0.85, metalness: 0.12 });

    // Hide upper sculpted parts on early stages
    if (stage <= 2) {
      if (animParts.bodyWrap) {
        animParts.bodyWrap.children.forEach((child, idx) => {
          // Keep belly pan (idx 0) & 4-link bars/shocks; hide body shell + upper details (after index ~16)
          if (child === animParts.hornGroup || child === animParts.maneGroup || child === animParts.tailGroup) {
            child.visible = false;
          } else if (child.isMesh && child.geometry?.type === 'ExtrudeGeometry') {
            child.visible = false;
          } else if (child.isMesh && child.geometry?.type === 'ShapeGeometry') {
            child.visible = false;
          } else if (child.isGroup && child !== animParts.hornGroup && child !== animParts.maneGroup && child !== animParts.tailGroup) {
            // Ears/shocks: hide ears on stage <=2
            if (child.position.y > 1.9) child.visible = false;
          }
        });
      }
      if (stage === 1) {
        animParts.wheels.forEach((w) => {
          w.traverse((c) => {
            if (c.isMesh) c.material = wireMat;
          });
        });
        root.traverse((c) => {
          if (c.isMesh && c.visible) c.material = wireMat;
        });
      } else {
        // Stage 2: Clay wheels & chassis blockout
        root.traverse((c) => {
          if (c.isMesh && c.visible) {
            c.material = c.position.y < 0.9 ? darkClayMat : clayMat;
          }
        });
      }
    } else if (stage === 3) {
      // Stage 3: Full sculpted Unicorn Monster Truck in smooth neutral clay
      root.traverse((c) => {
        if (c.isMesh) {
          c.material = c === animParts.hornGroup?.children?.[0]
            ? new THREE.MeshStandardMaterial({ color: '#DFD8C8', roughness: 0.55, metalness: 0.1 })
            : clayMat;
        }
      });
    }
  }

  return { group: root, animParts };
}
