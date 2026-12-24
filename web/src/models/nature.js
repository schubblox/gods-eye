import * as THREE from 'three';

export const NATURE_DEFAULTS = {
  buildStage: 4, // 1=Terrain Wireframe, 2=River+Valley Clay, 3=Trees+Boulders+Road, 4=Full Alpine Lit
  grassColor: '#4E7D34',
  rockColor: '#6C6961',
  pineColor: '#2E5934',
  waterColor: '#1E7A8C',
  foamColor: '#E6F5FA',
  waterSpeed: 1.0,
  treeDensity: 1.0,
  showForegroundTree: false,
  showRoad: true,
  showBoulders: true,
};

function makeWaterTexture(waterColor, foamColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = waterColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle deep teal current swirls
  for (let i = 0; i < 45; i++) {
    const x = (Math.sin(i * 19.3) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 11.7) * 0.5 + 0.5) * 512;
    ctx.fillStyle = i % 3 === 0 ? `${foamColor}AA` : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 4) * 14, 58 + (i % 5) * 20, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2, 3.2);
  return tex;
}

function makeBarkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3C322A';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const x = (i * 37) % 256;
    const y = (i * 73) % 256;
    ctx.fillStyle = i % 2 === 0 ? '#27201B' : '#57483C';
    ctx.fillRect(x, y, 10 + (i % 12), 28 + (i % 18));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function valleyHeight(x, z) {
  const riverCenterX = Math.sin(z * 0.58) * 0.68;
  const dist = Math.abs(x - riverCenterX);
  const gorge = Math.min(1, dist / 2.8);
  const slope = Math.pow(gorge, 1.38) * 1.95;
  const backRise = Math.max(0, (-z + 1.2) * 0.24);
  const rocky = Math.sin(x * 2.4 + z * 1.9) * 0.12 + Math.cos(x * 4.2 - z * 3.1) * 0.06;
  const cliffBoost = (x < riverCenterX - 0.8 && dist > 1.0 && z < 0.8) ? 0.35 : 0;
  return Math.max(0.08, slope + backRise + rocky * Math.min(1, dist / 0.8) + cliffBoost);
}

function createPineTree(trunkMat, leafMat, scale = 1.0) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.55, 7), trunkMat);
  trunk.position.y = 0.275;
  trunk.castShadow = true;
  tree.add(trunk);

  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const r = (0.42 - i * 0.085);
    const h = 0.56 - i * 0.06;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), leafMat);
    cone.position.y = 0.48 + i * 0.3;
    cone.rotation.y = i * 0.5;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  }
  tree.scale.setScalar(scale);
  return tree;
}

export function buildNature(data = {}) {
  const p = { ...NATURE_DEFAULTS, ...(data.metadata?.params || {}) };
  const stage = Math.max(1, Math.min(4, Math.round(Number(p.buildStage ?? 4))));
  const isClay = stage === 2;

  const root = new THREE.Group();
  const animParts = { nature: true, stage, waterTex: null, branches: [], waterSpeed: p.waterSpeed ?? 1.0 };

  const mkMat = (color, opts = {}) => {
    if (stage === 1) {
      return new THREE.MeshBasicMaterial({ color: '#34D399', wireframe: true, transparent: true, opacity: 0.82 });
    }
    if (isClay) {
      return new THREE.MeshStandardMaterial({ color: '#C2BEB6', roughness: 0.9, metalness: 0.03, wireframe: Boolean(data.wireframe) });
    }
    return new THREE.MeshStandardMaterial({ color, wireframe: Boolean(data.wireframe), ...opts });
  };

  // ── STAGE 1: Procedural Valley Canyon Terrain Mesh ─────────────────────────
  const w = 6.2;
  const d = 5.4;
  const segX = 56;
  const segZ = 48;
  const terrainGeo = new THREE.PlaneGeometry(w, d, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = [];
  const cGrass = new THREE.Color(p.grassColor);
  const cRock = new THREE.Color(p.rockColor);
  const cDry = new THREE.Color('#807554');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = valleyHeight(x, z);
    pos.setY(i, y);

    const riverCenterX = Math.sin(z * 0.58) * 0.68;
    const dist = Math.abs(x - riverCenterX);
    if (dist < 0.72) {
      tmpCol.copy(cRock).lerp(new THREE.Color('#475152'), 0.45);
    } else if (dist > 1.35 && z > 0.25 && x > 0) {
      tmpCol.copy(cGrass).lerp(cDry, 0.32);
    } else if (y > 2.25) {
      tmpCol.copy(cRock).lerp(cGrass, 0.35);
    } else {
      tmpCol.copy(cGrass).lerp(cRock, Math.min(0.45, Math.abs(Math.sin(x * 3.1 + z * 2.2)) * 0.45));
    }
    colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = stage === 1
    ? new THREE.MeshBasicMaterial({ color: '#34D399', wireframe: true, transparent: true, opacity: 0.72 })
    : isClay
      ? new THREE.MeshStandardMaterial({ color: '#C2BEB6', roughness: 0.9, metalness: 0.02 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04, wireframe: Boolean(data.wireframe) });

  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.y = 0.05;
  terrain.receiveShadow = true;
  terrain.castShadow = stage >= 2;
  root.add(terrain);

  // Solid diorama base plinth matching the cutaway perimeter
  if (stage >= 2) {
    const skirtMat = mkMat('#46423A', { roughness: 0.94, side: THREE.DoubleSide });
    const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), skirtMat);
    baseSlab.position.y = 0.04;
    baseSlab.receiveShadow = true;
    root.add(baseSlab);
  }

  // ── STAGE 2: Winding Turquoise Alpine River & Distant Road ─────────────────
  if (stage >= 2) {
    // Build a smooth terrain-hugging ribbon mesh for the winding alpine river
    const segs = 40;
    const halfW = 0.42;
    const rPos = [];
    const rUv = [];
    const rIdx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const z = -d / 2 + 0.14 + u * (d - 0.28);
      const cx = Math.sin(z * 0.58) * 0.68;
      const ry = valleyHeight(cx, z) + 0.1;
      const widthHere = halfW * (0.85 + Math.sin(u * Math.PI * 3.0) * 0.15);
      rPos.push(cx - widthHere, ry, z, cx + widthHere, ry, z);
      rUv.push(0, u * 3.0, 1, u * 3.0);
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
    if (stage >= 4) {
      const wTex = makeWaterTexture(p.waterColor, p.foamColor);
      animParts.waterTex = wTex;
      waterMat = new THREE.MeshStandardMaterial({
        map: wTex,
        color: '#FFFFFF',
        roughness: 0.18,
        metalness: 0.22,
        emissive: p.waterColor,
        emissiveIntensity: 0.16,
        side: THREE.DoubleSide,
      });
    } else {
      waterMat = mkMat(p.waterColor, { roughness: 0.3, side: THREE.DoubleSide });
    }
    const riverMesh = new THREE.Mesh(riverGeo, waterMat);
    root.add(riverMesh);

    if (p.showRoad) {
      const roadPos = [];
      const roadIdx = [];
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const rx = -2.35 + u * 4.7;
        const rz = -2.18 + Math.sin(u * Math.PI) * -0.18;
        const ry = valleyHeight(rx, rz) + 0.08;
        roadPos.push(rx, ry, rz - 0.14, rx, ry, rz + 0.14);
        if (i < 18) {
          const a = i * 2;
          roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const roadGeo = new THREE.BufferGeometry();
      roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
      roadGeo.setIndex(roadIdx);
      roadGeo.computeVertexNormals();
      root.add(new THREE.Mesh(roadGeo, mkMat('#DDD7CE', { roughness: 0.85, side: THREE.DoubleSide })));
    }
  }

  // ── STAGE 3: Pine Forest Clusters, Boulders & Overhanging Hero Pine Branch ─
  if (stage >= 3) {
    const trunkMat = stage >= 4
      ? new THREE.MeshStandardMaterial({ map: makeBarkTexture(), roughness: 0.92 })
      : mkMat('#46382E', { roughness: 0.9 });
    const pineMatA = mkMat(p.pineColor, { roughness: 0.82 });
    const pineMatB = mkMat(new THREE.Color(p.pineColor).offsetHSL(0.02, -0.04, 0.07).getStyle(), { roughness: 0.84 });
    const boulderMat = mkMat(p.rockColor, { roughness: 0.9, flatShading: true });

    // Conifer forest distributed along canyon slopes avoiding river center
    const count = Math.round(30 * (p.treeDensity ?? 1.0));
    for (let i = 0; i < count; i++) {
      const sx = Math.sin(i * 12.9898) * 2.65;
      const sz = Math.cos(i * 78.233) * 2.2 - 0.15;
      const riverCenterX = Math.sin(sz * 0.58) * 0.68;
      if (Math.abs(sx - riverCenterX) < 0.72) continue;
      if (sx > 0.6 && sz > 0.65) continue; // keep foreground grassy meadow view open!
      const sy = valleyHeight(sx, sz) + 0.02;
      const tScale = 0.58 + (i % 5) * 0.16;
      const tree = createPineTree(trunkMat, i % 2 === 0 ? pineMatA : pineMatB, tScale);
      tree.position.set(sx, sy, sz);
      tree.rotation.y = i * 1.1;
      root.add(tree);
    }

    // Scattered alpine rocks & grassy bank boulders
    if (p.showBoulders) {
      for (let i = 0; i < 24; i++) {
        const bx = (i < 12 ? 0.85 : -2.2) + ((Math.sin(i * 31.7) * 0.5 + 0.5) * 1.9);
        const bz = (i < 12 ? 0.55 : -1.5) + ((Math.cos(i * 17.3) * 0.5 + 0.5) * 1.9);
        const by = valleyHeight(bx, bz) + 0.06;
        const r = 0.09 + (i % 4) * 0.055;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), boulderMat);
        rock.position.set(bx, by, bz);
        rock.scale.set(1.2, 0.72, 1.0);
        rock.rotation.set(i * 0.6, i * 0.9, 0);
        rock.castShadow = true;
        rock.receiveShadow = true;
        root.add(rock);
      }
    }

    // Hero foreground pine trunk & overhanging pine-needle branches framing top-left like the photo!
    if (p.showForegroundTree) {
      const heroTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.6, 10), trunkMat);
      heroTrunk.position.set(2.55, 2.35, 2.1);
      heroTrunk.rotation.z = 0.24;
      heroTrunk.castShadow = true;
      root.add(heroTrunk);

      for (let b = 0; b < 5; b++) {
        const brGroup = new THREE.Group();
        brGroup.position.set(-1.3 + b * 0.36, 3.15 - (b % 2) * 0.32, 2.2 - (b % 3) * 0.14);
        const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 1.1, 6), trunkMat);
        twig.rotation.z = Math.PI / 2 - 0.35;
        brGroup.add(twig);
        for (let n = 0; n < 4; n++) {
          const cluster = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 7), pineMatA);
          cluster.position.set(-0.35 + n * 0.24, -0.14 - (n % 2) * 0.08, 0.05 * n);
          cluster.rotation.x = Math.PI * 0.78;
          brGroup.add(cluster);
        }
        root.add(brGroup);
        animParts.branches.push(brGroup);
      }
    }
  }

  // ── STAGE 4: Alpine Sunlight & Subtle Mist Glow Layer ────────────────────────
  if (stage >= 4) {
    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.8),
      new THREE.MeshBasicMaterial({ color: '#E2F1E8', transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide }),
    );
    mist.position.set(0, 1.15, -1.65);
    root.add(mist);
  }

  return { group: root, animParts };
}
