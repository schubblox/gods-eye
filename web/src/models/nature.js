import * as THREE from 'three';

export const NATURE_DEFAULTS = {
  buildStage: 4, // 1=Wireframe Terrain, 2=Clay Gorge+River, 3=PBR Forest+Rocks+Road, 4=Baked Grade & Mist
  grassColor: '#45762C',
  rockColor: '#6E6960',
  pineColor: '#254C2E',
  waterColor: '#126D80',
  foamColor: '#EBF8FC',
  waterSpeed: 1.0,
  treeDensity: 1.0,
  showForegroundTree: false,
  showRoad: true,
  showBoulders: true,
};

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, z * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return sum;
}

function riverCenterAt(z) {
  return Math.sin(z * 0.56 + 0.2) * 0.62 + Math.sin(z * 1.15) * 0.14;
}

function valleyHeight(x, z) {
  const rcx = riverCenterAt(z);
  const dist = Math.abs(x - rcx);
  const riverbedW = 0.42;

  // Dramatic carved V-shaped alpine gorge with steep cliff shoulders
  const normDist = Math.max(0, dist - riverbedW) / 2.35;
  const gorge = Math.pow(Math.min(1.28, normDist), 1.18) * 2.15;

  // Steeper granite crag cliff on the left-mid canyon wall matching reference
  const leftCliff = x < rcx - 0.55 && z < 1.25 && z > -2.2
    ? Math.max(0, 1 - Math.abs(dist - 1.45) / 1.35) * 0.72
    : 0;

  // Gentle rise toward the far mountain ridge & open mossy slope on bottom-right foreground
  const backRise = Math.max(0, (-z + 1.5) * 0.26);
  const ridgeDetail = (fbm(x * 0.85 + 3.1, z * 0.85 + 1.7, 4) - 0.48) * 0.82 * Math.min(1, Math.max(0.15, normDist));
  const crag = (1 - Math.abs(noise2(x * 2.1, z * 2.1) * 2 - 1)) * 0.22 * Math.min(1, normDist);

  // River slopes smoothly downward toward viewer (+Z)
  const riverSlope = Math.max(0, (-z + 2.8) * 0.14);
  const baseFloor = 0.34 + riverSlope;

  return Math.max(0.28, baseFloor + gorge + leftCliff + backRise + ridgeDetail + crag);
}

/**
 * High-frequency neutral-bright micro-detail terrain texture (albedo * vertexColors)
 * paired with bump & roughness maps so rock strata & moss grain pop without muddying colors.
 */
function makeTerrainMicroTextures() {
  const S = 512;
  const cCan = document.createElement('canvas');
  const bCan = document.createElement('canvas');
  const rCan = document.createElement('canvas');
  cCan.width = bCan.width = rCan.width = S;
  cCan.height = bCan.height = rCan.height = S;

  const ctx = cCan.getContext('2d');
  const bCtx = bCan.getContext('2d');
  const rCtx = rCan.getContext('2d');
  const rand = seededRand(5502);

  ctx.fillStyle = '#E8EAE6';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#DCDCDC';
  rCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const sz = 2 + rand() * 8;
    const v = Math.round(198 + (rand() - 0.5) * 70);
    ctx.fillStyle = `rgb(${v},${v + (rand() > 0.5 ? 4 : -2)},${v - 4})`;
    ctx.fillRect(x, y, sz, sz * (0.5 + rand() * 0.8));

    const bv = Math.round(128 + (rand() - 0.5) * 115);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, sz, sz * 0.7);

    const rv = Math.round(188 + rand() * 62);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, sz, sz);
  }

  // Subtle horizontal geological striations for cliff walls
  for (let i = 0; i < 48; i++) {
    const y = rand() * S;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(130,126,118,0.18)' : 'rgba(255,252,242,0.16)';
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y + (rand() - 0.5) * 12);
    ctx.stroke();

    bCtx.strokeStyle = 'rgba(70,70,70,0.28)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(S, y);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  const roughnessMap = new THREE.CanvasTexture(rCan);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  return { map, bumpMap, roughnessMap };
}

/**
 * Stratified sedimentary earth/bedrock cross-section texture for solid diorama cutaway walls.
 */
function makeStrataTexture() {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(6077);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#465B2F');
  g.addColorStop(0.08, '#4E4133');
  g.addColorStop(0.28, '#5E564C');
  g.addColorStop(0.62, '#474542');
  g.addColorStop(1.0, '#2B2B2E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 65; i++) {
    const y = rand() * H;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(135,126,112,0.22)' : 'rgba(24,22,20,0.26)';
    ctx.lineWidth = 2 + rand() * 7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.35, y + (rand() - 0.5) * 18, W * 0.7, y + (rand() - 0.5) * 18, W, y + (rand() - 0.5) * 10);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Glacial emerald-turquoise rapids texture (albedo + bump) with tumbling whitewater foam crests.
 */
function makeWaterTextures(waterColor, foamColor) {
  const W = 512;
  const H = 1024;
  const cCan = document.createElement('canvas');
  const bCan = document.createElement('canvas');
  cCan.width = bCan.width = W;
  cCan.height = bCan.height = H;
  const ctx = cCan.getContext('2d');
  const bCtx = bCan.getContext('2d');
  const rand = seededRand(31415);

  const deep = new THREE.Color(waterColor).multiplyScalar(0.55);
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0.0, '#133742');
  bg.addColorStop(0.24, `#${deep.getHexString()}`);
  bg.addColorStop(0.5, waterColor);
  bg.addColorStop(0.76, `#${deep.getHexString()}`);
  bg.addColorStop(1.0, '#133742');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#7A7A7A';
  bCtx.fillRect(0, 0, W, H);

  // Deep emerald-turquoise current ribbons
  for (let i = 0; i < 95; i++) {
    const x = 36 + rand() * (W - 72);
    const y = rand() * H;
    const rx = 14 + rand() * 34;
    const ry = 48 + rand() * 110;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(34,148,162,0.32)' : 'rgba(6,44,58,0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = i % 2 === 0 ? 'rgba(195,195,195,0.28)' : 'rgba(65,65,65,0.28)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Crisp localized whitewater rapids foam crests (keeps deep emerald channel visible!)
  for (let i = 0; i < 54; i++) {
    const isBank = i % 3 === 0;
    const x = isBank ? (rand() > 0.5 ? 24 + rand() * 58 : W - 24 - rand() * 58) : 135 + rand() * (W - 270);
    const y = rand() * H;
    const rx = 7 + rand() * 18;
    const ry = 18 + rand() * 44;
    const fg = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    fg.addColorStop(0.0, 'rgba(235,250,255,0.88)');
    fg.addColorStop(0.45, 'rgba(165,228,240,0.38)');
    fg.addColorStop(1.0, 'rgba(120,210,224,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(cCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.0, 2.4);

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.0, 2.4);
  return { map, bumpMap };
}

function makeBarkTexture() {
  const S = 256;
  const cCan = document.createElement('canvas');
  const bCan = document.createElement('canvas');
  cCan.width = bCan.width = S;
  cCan.height = bCan.height = S;
  const ctx = cCan.getContext('2d');
  const bCtx = bCan.getContext('2d');
  const rand = seededRand(404);
  ctx.fillStyle = '#382E25';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const w = 4 + rand() * 9;
    const h = 24 + rand() * 44;
    ctx.fillStyle = i % 3 === 0 ? '#231B15' : i % 3 === 1 ? '#4E3F33' : '#635344';
    ctx.fillRect(x, y, w, h);
    bCtx.fillStyle = i % 2 === 0 ? '#303030' : '#C8C8C8';
    bCtx.fillRect(x, y, w, h);
  }
  const map = new THREE.CanvasTexture(cCan);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/**
 * Dense serrated radial pine-needle conifer frond texture (alpha cutout!)
 * full volume alpine spruce/deodar foliage.
 */
function makePineFrondTexture(baseHex) {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;
  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.55);
  const light = base.clone().offsetHSL(0.03, 0.06, 0.12);
  const rand = seededRand(8871);

  ctx.clearRect(0, 0, S, S);
  const cg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 82);
  cg.addColorStop(0, `#${dark.getHexString()}`);
  cg.addColorStop(0.7, `#${base.getHexString()}`);
  cg.addColorStop(1, 'rgba(30,60,34,0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.fill();

  const boughs = 15;
  for (let b = 0; b < boughs; b++) {
    const ba = (b / boughs) * Math.PI * 2 + (rand() - 0.5) * 0.2;
    const len = 94 + rand() * 28;
    for (let n = 0; n < 48; n++) {
      const t = n / 47;
      const spread = (rand() - 0.5) * 0.55 * (1 - t * 0.28);
      const r0 = 14 + t * (len - 20);
      const r1 = r0 + 20 + rand() * 14;
      const a0 = ba + spread * 0.55;
      const a1 = ba + spread * 1.15;
      ctx.strokeStyle = t > 0.65 && rand() > 0.45 ? `#${light.getHexString()}` : rand() > 0.35 ? `#${base.getHexString()}` : `#${dark.getHexString()}`;
      ctx.lineWidth = 4.2 + (1 - t) * 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
      ctx.lineTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeSoftMistTexture() {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(W / 2, H / 2, 16, W / 2, H / 2, W * 0.48);
  g.addColorStop(0.0, 'rgba(232,246,240,0.85)');
  g.addColorStop(0.45, 'rgba(218,238,232,0.42)');
  g.addColorStop(1.0, 'rgba(218,238,232,0.0)');
  ctx.fillStyle = g;
  ctx.scale(1, 0.5);
  ctx.beginPath();
  ctx.arc(W / 2, H, W * 0.48, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTexture() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(909);
  ctx.fillStyle = '#C6B89E';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#A8A298';
  ctx.fillRect(36, 0, S - 72, S);
  ctx.fillStyle = 'rgba(255,250,240,0.35)';
  ctx.fillRect(88, 0, 12, S);
  ctx.fillRect(S - 100, 0, 12, S);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(80,74,64,0.18)' : 'rgba(248,242,228,0.2)';
    ctx.fillRect(rand() * S, rand() * S, 4, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  return tex;
}

function createLushPineTree(trunkMat, frondMat, coreMat, scale = 1.0, seed = 1, isClay = false) {
  const tree = new THREE.Group();
  const rand = seededRand(seed);

  const trunkH = 1.48 + rand() * 0.42;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.068, trunkH, 7), trunkMat);
  trunk.position.y = trunkH * 0.46;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  if (isClay) {
    for (let i = 0; i < 5; i++) {
      const r = 0.48 - i * 0.085;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 0.46, 9), frondMat);
      cone.position.y = 0.4 + i * 0.27;
      cone.castShadow = true;
      tree.add(cone);
    }
  } else {
    // Subtle dark evergreen inner core so silhouettes feel full & lush from every angle
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.32, trunkH * 0.92, 8), coreMat);
    inner.position.y = trunkH * 0.54;
    inner.castShadow = true;
    tree.add(inner);

    // 10 lush drooping scalloped alpha-cutout frond skirts!
    const tiers = 10;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const radius = (0.64 * (1 - t * 0.72)) * (0.9 + rand() * 0.2);
      const drop = 0.42 * (1 - t * 0.42);
      const ringGeo = new THREE.ConeGeometry(radius, drop, 11, 1, true);
      const frond = new THREE.Mesh(ringGeo, frondMat);
      frond.position.y = 0.34 + t * (trunkH * 0.86);
      frond.rotation.y = rand() * Math.PI * 2;
      frond.rotation.x = (rand() - 0.5) * 0.1;
      frond.rotation.z = (rand() - 0.5) * 0.1;
      frond.castShadow = true;
      frond.receiveShadow = true;
      tree.add(frond);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 7), frondMat);
    tip.position.y = trunkH * 0.9 + 0.32;
    tree.add(tip);
  }

  tree.scale.setScalar(scale);
  return tree;
}

function makeDisplacedBoulder(radius, mat, seed, wet = false) {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.8 + noise2(x * 7 + seed, z * 7 + y * 5) * 0.38;
    pos.setXYZ(i, x * n * 1.18, y * n * (wet ? 0.56 : 0.72), z * n);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Stitches a solid geological cutaway side skirt directly under the outer perimeter
 * of `terrainGeo` down to y=0 so the diorama reads as a crisp carved mountain block.
 */
function buildCutawaySkirt(w, d, segX, segZ, mat) {
  const positions = [];
  const uvs = [];
  const addQuad = (x1, y1, z1, x2, y2, z2, u1, u2) => {
    positions.push(x1, 0, z1, x2, 0, z2, x1, y1, z1);
    positions.push(x2, 0, z2, x2, y2, z2, x1, y1, z1);
    uvs.push(u1, 0, u2, 0, u1, Math.min(1, y1 / 3.0));
    uvs.push(u2, 0, u2, Math.min(1, y2 / 3.0), u1, Math.min(1, y1 / 3.0));
  };
  const hw = w / 2;
  const hd = d / 2;
  for (let ix = 0; ix < segX; ix++) {
    const u1 = ix / segX;
    const u2 = (ix + 1) / segX;
    const x1 = -hw + u1 * w;
    const x2 = -hw + u2 * w;
    addQuad(x1, valleyHeight(x1, hd) + 0.05, hd, x2, valleyHeight(x2, hd) + 0.05, hd, u1 * 2, u2 * 2);
    addQuad(x2, valleyHeight(x2, -hd) + 0.05, -hd, x1, valleyHeight(x1, -hd) + 0.05, -hd, u2 * 2, u1 * 2);
  }
  for (let iz = 0; iz < segZ; iz++) {
    const v1 = iz / segZ;
    const v2 = (iz + 1) / segZ;
    const z1 = -hd + v1 * d;
    const z2 = -hd + v2 * d;
    addQuad(-hw, valleyHeight(-hw, z1) + 0.05, z1, -hw, valleyHeight(-hw, z2) + 0.05, z2, v1 * 2, v2 * 2);
    addQuad(hw, valleyHeight(hw, z2) + 0.05, z2, hw, valleyHeight(hw, z1) + 0.05, z1, v2 * 2, v1 * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

export function buildNature(data = {}) {
  const p = { ...NATURE_DEFAULTS, ...(data.metadata?.params || {}) };
  const stage = Math.max(1, Math.min(4, Math.round(Number(p.buildStage ?? 4))));
  const isClay = stage === 2;
  const isBaked = stage >= 4;

  const root = new THREE.Group();
  const animParts = { nature: true, stage, waterTex: null, branches: [], waterSpeed: p.waterSpeed ?? 1.0 };

  const mkMat = (color, opts = {}) => {
    if (stage === 1) {
      return new THREE.MeshBasicMaterial({ color: '#34D399', wireframe: true, transparent: true, opacity: 0.78 });
    }
    if (isClay) {
      return new THREE.MeshStandardMaterial({ color: '#C2BEB6', roughness: 0.9, metalness: 0.03, wireframe: Boolean(data.wireframe) });
    }
    return new THREE.MeshStandardMaterial({ color, wireframe: Boolean(data.wireframe), ...opts });
  };

  // ── STAGE 1: High-Res Procedural Alpine Gorge Terrain ──────────────────────
  const w = 6.2;
  const d = 5.6;
  const segX = 72;
  const segZ = 64;
  const terrainGeo = new THREE.PlaneGeometry(w, d, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, valleyHeight(x, z) + 0.05);
  }
  terrainGeo.computeVertexNormals();

  // Rich emerald alpine vegetation, granite crags ONLY on steepest cliffs & baked gorge AO!
  const norm = terrainGeo.attributes.normal;
  const colors = [];
  const cGrass = new THREE.Color('#3E6F24');
  const cLush = new THREE.Color('#224B1A');
  const cOchre = new THREE.Color('#6C6539');
  const cRock = new THREE.Color('#5A5852');
  const cWetRock = new THREE.Color('#273236');
  const cScree = new THREE.Color('#6E695E');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);
    const rcx = riverCenterAt(z);
    const dist = Math.abs(x - rcx);
    const patchN = fbm(x * 1.45 + 7.2, z * 1.45 - 2.3, 3);

    if (dist < 0.58) {
      tmpCol.copy(cWetRock).lerp(cRock, Math.min(1, dist / 0.6));
    } else if (ny < 0.56) {
      // Only genuinely sheer cliff walls expose bare stratified granite
      tmpCol.copy(cRock).lerp(cScree, patchN * 0.48);
    } else if (ny < 0.72) {
      // Mossy rock ledges blending smoothly into forest floor
      tmpCol.copy(cLush).lerp(cRock, (0.72 - ny) * 3.0);
    } else if (x > 0.35 && z > 0.15) {
      tmpCol.copy(cGrass).lerp(cOchre, Math.max(0, (patchN - 0.38) * 0.55));
    } else {
      tmpCol.copy(cLush).lerp(cGrass, patchN * 0.9);
      if (y > 2.65 && patchN > 0.62) tmpCol.lerp(cScree, 0.38);
    }

    const gorgeAO = 0.64 + 0.36 * Math.min(1, (dist / 2.2 + Math.max(0, y - 0.45) / 2.1) * 0.65);
    if (isBaked) {
      const sunBias = Math.max(0, Math.min(1, (y - 1.1) * 0.45 + (x + 1.0) * 0.1));
      tmpCol.multiplyScalar(gorgeAO);
      tmpCol.lerp(new THREE.Color('#6F9245'), sunBias * 0.16);
    }
    colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const micro = stage >= 3 ? makeTerrainMicroTextures() : null;
  const terrainMat = stage === 1
    ? new THREE.MeshBasicMaterial({ color: '#34D399', wireframe: true, transparent: true, opacity: 0.72 })
    : isClay
      ? new THREE.MeshStandardMaterial({ color: '#C2BEB6', roughness: 0.9, metalness: 0.02 })
      : new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: micro.map,
          bumpMap: micro.bumpMap,
          bumpScale: 0.065,
          roughnessMap: micro.roughnessMap,
          roughness: 0.94,
          metalness: 0.03,
          wireframe: Boolean(data.wireframe),
        });

  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  terrain.castShadow = stage >= 2;
  root.add(terrain);

  // Solid 6-sided stratified geological cutaway diorama block
  if (stage >= 2) {
    const skirtMat = stage >= 3
      ? new THREE.MeshStandardMaterial({ map: makeStrataTexture(), roughness: 0.94, side: THREE.DoubleSide })
      : mkMat('#4B463F', { roughness: 0.94, side: THREE.DoubleSide });
    root.add(buildCutawaySkirt(w, d, segX, segZ, skirtMat));

    const bottomCap = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mkMat('#262629', { roughness: 0.96, side: THREE.DoubleSide }));
    bottomCap.rotation.x = Math.PI / 2;
    bottomCap.position.y = 0.002;
    root.add(bottomCap);
  }

  // ── STAGE 2: Glacial Emerald River Ribbon & Mountain Ridge Road ────────────
  if (stage >= 2) {
    const segs = 56;
    const halfW = 0.44;
    const rPos = [];
    const rUv = [];
    const rIdx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const z = -d / 2 + 0.06 + u * (d - 0.12);
      const cx = riverCenterAt(z);
      const ry = valleyHeight(cx, z) + 0.16;
      const widthHere = halfW * (0.86 + Math.sin(u * Math.PI * 4.0) * 0.16);
      rPos.push(cx - widthHere, ry, z, cx + widthHere, ry, z);
      rUv.push(0, u * 3.2, 1, u * 3.2);
      if (i < segs) {
        const a = i * 2;
        rIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
    riverGeo.setIndex(rIdx);
    riverGeo.computeVertexNormals();

    let waterMat;
    if (stage >= 3) {
      const wTex = makeWaterTextures(p.waterColor, p.foamColor);
      animParts.waterTex = wTex.map;
      waterMat = new THREE.MeshPhysicalMaterial({
        map: wTex.map,
        bumpMap: wTex.bumpMap,
        bumpScale: 0.04,
        color: '#D8F6FA',
        roughness: isBaked ? 0.16 : 0.24,
        metalness: 0.1,
        clearcoat: isBaked ? 0.9 : 0.4,
        clearcoatRoughness: 0.08,
        emissive: '#0B4B59',
        emissiveIntensity: isBaked ? 0.08 : 0.03,
        side: THREE.DoubleSide,
      });
    } else {
      waterMat = mkMat('#4B7E8C', { roughness: 0.35, side: THREE.DoubleSide });
    }
    root.add(new THREE.Mesh(riverGeo, waterMat));

    // Distant sunlit mountain ridge road + guardrail posts
    if (p.showRoad) {
      const roadPos = [];
      const roadUv = [];
      const roadIdx = [];
      const posts = 22;
      for (let i = 0; i <= posts; i++) {
        const u = i / posts;
        const rx = -2.45 + u * 4.9;
        const rz = -2.18 + Math.sin(u * Math.PI * 1.15) * -0.22;
        const ry = valleyHeight(rx, rz) + 0.1;
        roadPos.push(rx, ry, rz - 0.15, rx, ry, rz + 0.15);
        roadUv.push(0, u * 4, 1, u * 4);
        if (i < posts) {
          const a = i * 2;
          roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        if (stage >= 3 && i % 2 === 0) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), mkMat('#EFECE4', { roughness: 0.85 }));
          post.position.set(rx, ry + 0.05, rz + 0.15);
          root.add(post);
        }
      }
      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
      roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
      roadGeo.setIndex(roadIdx);
      roadGeo.computeVertexNormals();
      const roadMat = stage >= 3
        ? new THREE.MeshStandardMaterial({ map: makeRoadTexture(), roughness: 0.9, side: THREE.DoubleSide })
        : mkMat('#DDD7CE', { roughness: 0.85, side: THREE.DoubleSide });
      root.add(new THREE.Mesh(roadGeo, roadMat));
    }
  }

  // ── STAGE 3: Dense Volumetric Conifers, Granite Boulders & Mossy Shrubs ───
  if (stage >= 3) {
    const bark = makeBarkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: 0.04,
      roughness: 0.92,
    });
    const frondColors = ['#1D4423', '#28572A', '#1F4834', '#336132'];
    const frondMats = frondColors.map((col) => new THREE.MeshStandardMaterial({
      map: makePineFrondTexture(col),
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
    }));
    const coreMat = new THREE.MeshStandardMaterial({ color: '#143018', roughness: 0.94 });

    const boulderMat = new THREE.MeshStandardMaterial({
      map: micro.map,
      bumpMap: micro.bumpMap,
      bumpScale: 0.05,
      color: '#6C685F',
      roughness: 0.9,
    });
    const wetBoulderMat = new THREE.MeshStandardMaterial({
      map: micro.map,
      bumpMap: micro.bumpMap,
      bumpScale: 0.04,
      color: '#344146',
      roughness: 0.25,
      metalness: 0.16,
    });

    const rand = seededRand(4488);
    const count = Math.round(48 * (p.treeDensity ?? 1.0));
    for (let i = 0; i < count; i++) {
      const sx = -2.75 + rand() * 5.5;
      const sz = -2.35 + rand() * 4.55;
      const rcx = riverCenterAt(sz);
      const dist = Math.abs(sx - rcx);
      if (dist < 0.72) continue;
      if (sx > 0.55 && sz > 0.55) continue;
      const sy = valleyHeight(sx, sz) + 0.0;
      const tScale = 0.58 + rand() * 0.52;
      const tree = createLushPineTree(trunkMat, frondMats[i % frondMats.length], coreMat, tScale, 100 + i * 7, false);
      tree.position.set(sx, sy, sz);
      tree.rotation.set((rand() - 0.5) * 0.07, rand() * Math.PI * 2, (rand() - 0.5) * 0.07);
      root.add(tree);
    }

    if (p.showBoulders) {
      for (let i = 0; i < 20; i++) {
        const u = i / 19;
        const bz = -d / 2 + 0.35 + u * (d - 0.7);
        const side = i % 2 === 0 ? -1 : 1;
        const bx = riverCenterAt(bz) + side * (0.34 + rand() * 0.26);
        const by = valleyHeight(bx, bz) + 0.12;
        const r = 0.11 + rand() * 0.12;
        const rock = makeDisplacedBoulder(r, wetBoulderMat, i * 19, true);
        rock.position.set(bx, by, bz);
        root.add(rock);
      }

      for (let i = 0; i < 26; i++) {
        const fg = i < 14;
        const bx = fg ? 0.55 + rand() * 2.25 : -2.65 + rand() * 1.9;
        const bz = fg ? 0.45 + rand() * 2.05 : -1.7 + rand() * 3.2;
        const by = valleyHeight(bx, bz) + 0.08;
        const r = 0.09 + rand() * 0.11;
        const rock = makeDisplacedBoulder(r, boulderMat, 500 + i * 23, false);
        rock.position.set(bx, by, bz);
        rock.rotation.set(rand() * 2, rand() * 3, rand());
        root.add(rock);
      }
    }

    // Low rounded mossy shrub cushions on sunny foreground slope (replaces pointy cones!)
    const shrubMats = [mkMat('#2D5721', { roughness: 0.92 }), mkMat('#3F6E2A', { roughness: 0.92 })];
    for (let i = 0; i < 24; i++) {
      const gx = 0.58 + rand() * 2.2;
      const gz = 0.42 + rand() * 2.0;
      const gy = valleyHeight(gx, gz) + 0.05;
      const r = 0.075 + rand() * 0.075;
      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), shrubMats[i % 2]);
      shrub.scale.set(1.3, 0.48, 1.15);
      shrub.position.set(gx, gy + r * 0.25, gz);
      shrub.castShadow = true;
      shrub.receiveShadow = true;
      root.add(shrub);
    }

    if (p.showForegroundTree) {
      const heroTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.2, 10), trunkMat);
      heroTrunk.position.set(2.55, 2.2, 2.25);
      heroTrunk.rotation.z = 0.28;
      root.add(heroTrunk);
      const br = createLushPineTree(trunkMat, frondMats[0], coreMat, 0.85, 999, false);
      br.position.set(2.1, 3.0, 2.0);
      br.rotation.z = 0.8;
      root.add(br);
      animParts.branches.push(br);
    }
  }

  // ── STAGE 4: Feathered Atmospheric Gorge Mist & Alpine Lighting Accent ─────
  if (stage >= 4) {
    const mistTex = makeSoftMistTexture();
    const mistConfigs = [
      { pos: [0, 1.38, -1.75], size: [6.4, 2.2], opacity: 0.34 },
      { pos: [-0.25, 1.05, -0.55], size: [4.8, 1.6], opacity: 0.24 },
      { pos: [0.35, 1.62, -2.15], size: [6.8, 2.4], opacity: 0.28 },
    ];
    for (const mc of mistConfigs) {
      const mPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(mc.size[0], mc.size[1]),
        new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: mc.opacity, depthWrite: false, side: THREE.DoubleSide }),
      );
      mPlane.position.set(...mc.pos);
      root.add(mPlane);
    }

    // Cool emerald-cyan river canyon bounce light for cinematic depth contrast
    const gorgeLight = new THREE.PointLight('#64C7D8', 1.25, 7.5, 1.8);
    gorgeLight.position.set(0.1, 1.3, 0.5);
    root.add(gorgeLight);
  }

  return { group: root, animParts };
}
