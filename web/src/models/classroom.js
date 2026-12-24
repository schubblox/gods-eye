import * as THREE from 'three';

export const CLASSROOM_DEFAULTS = {
  buildStage: 4, // 1=Shell/Blockout, 2=Furniture, 3=Props/Details, 4=Full Golden-Hour Lit
  wallColor: '#C9C4CF',
  floorColor: '#9E6846',
  deskColor: '#D6A17C',
  metalColor: '#8B7B58',
  boardColor: '#2B6E5B',
  sunsetAngle: 32,
  sunIntensity: 1.0,
  showCity: true,
  showBooks: true,
  showTV: true,
  deskRows: 3,
  deskCols: 3,
};

function makeParquetTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const base = new THREE.Color(baseHex);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const tiles = 8;
  const size = 512 / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const shade = ((r * 7 + c * 13) % 5 - 2) * 0.045;
      const col = base.clone().offsetHSL(0, 0, shade);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(c * size + 1, r * size + 1, size - 2, size - 2);
      // subtle wood grain lines
      ctx.strokeStyle = 'rgba(40,20,8,0.14)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        if ((r + c) % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(c * size + 2, r * size + 6 + g * 10);
          ctx.lineTo((c + 1) * size - 2, r * size + 6 + g * 10);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(c * size + 6 + g * 10, r * size + 2);
          ctx.lineTo(c * size + 6 + g * 10, (r + 1) * size - 2);
          ctx.stroke();
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeWindowSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#DCE8FA');
  grad.addColorStop(0.55, '#F5ECE8');
  grad.addColorStop(1.0, '#FFE3C6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft anime clouds
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.ellipse(120, 72, 95, 22, 0, 0, Math.PI * 2);
  ctx.ellipse(380, 62, 110, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Distant Japanese city office buildings
  const bldgs = [
    [16, 130, 56, 130, '#B9C8DA'],
    [76, 98, 72, 160, '#C7D5E4'],
    [154, 152, 64, 110, '#AEBFD3'],
    [226, 78, 86, 180, '#D4DFEB'],
    [320, 128, 74, 130, '#BCCAD9'],
    [400, 92, 96, 170, '#CBD7E5'],
  ];
  for (const [bx, by, bw, bh, col] of bldgs) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    for (let wy = by + 12; wy < 250; wy += 18) {
      for (let wx = bx + 8; wx < bx + bw - 10; wx += 14) {
        ctx.fillRect(wx, wy, 9, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChalkboardTexture(boardColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = boardColor;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle chalk dust smudge
  const g = ctx.createRadialGradient(256, 120, 20, 256, 120, 250);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Faint chalk lines & notes
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(280, 48 + i * 28);
    ctx.lineTo(465 - (i % 2) * 35, 48 + i * 28);
    ctx.stroke();
  }
  // Pinned white handouts / sticky notes like the reference screenshot
  const notes = [
    [38, 126, 48, 58, '#F6F7FA'],
    [94, 132, 42, 50, '#FEF9E7'],
    [144, 120, 52, 62, '#F3F6FB'],
    [206, 140, 38, 42, '#FDF2F8'],
    [62, 192, 40, 40, '#EEF2FF'],
  ];
  for (const [nx, ny, nw, nh, nc] of notes) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(nx + 2, ny + 3, nw, nh);
    ctx.fillStyle = nc;
    ctx.fillRect(nx, ny, nw, nh);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDeskAndChair(woodMat, metalMat, seatMat, bookMatA, bookMatB, showBooks, isWire) {
  const unit = new THREE.Group();

  // Desk top
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.055, 0.58), woodMat);
  top.position.y = 0.72;
  top.castShadow = true;
  top.receiveShadow = true;
  unit.add(top);

  // Under-desk steel book tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.48), metalMat);
  tray.position.y = 0.61;
  tray.castShadow = true;
  unit.add(tray);

  // Desk legs & horizontal feet
  const legGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8);
  const footGeo = new THREE.BoxGeometry(0.055, 0.04, 0.58);
  for (const sx of [-0.41, 0.41]) {
    const legF = new THREE.Mesh(legGeo, metalMat);
    legF.position.set(sx, 0.36, 0.22);
    legF.castShadow = true;
    unit.add(legF);

    const legB = new THREE.Mesh(legGeo, metalMat);
    legB.position.set(sx, 0.36, -0.22);
    legB.castShadow = true;
    unit.add(legB);

    const foot = new THREE.Mesh(footGeo, metalMat);
    foot.position.set(sx, 0.02, 0);
    foot.receiveShadow = true;
    unit.add(foot);
  }

  // Student chair
  const chair = new THREE.Group();
  chair.position.set(0, 0, -0.44);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.042, 0.44), seatMat);
  seat.position.y = 0.43;
  seat.castShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.04), seatMat);
  back.position.set(0, 0.72, -0.21);
  back.rotation.x = -0.08;
  back.castShadow = true;
  chair.add(back);

  for (const cx of [-0.21, 0.21]) {
    const cLegF = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.43, 8), metalMat);
    cLegF.position.set(cx, 0.215, 0.17);
    chair.add(cLegF);
    const cLegB = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.74, 8), metalMat);
    cLegB.position.set(cx, 0.37, -0.19);
    chair.add(cLegB);
  }
  unit.add(chair);

  // Open notebooks & stacked books on desk (Stage 3+)
  if (showBooks && !isWire) {
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.24), new THREE.MeshStandardMaterial({ color: '#FAF8F5', roughness: 0.9 }));
    note.position.set(-0.18, 0.758, 0.04);
    note.rotation.y = 0.14;
    unit.add(note);

    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.18), bookMatA);
    b1.position.set(0.18, 0.765, -0.04);
    b1.rotation.y = -0.12;
    unit.add(b1);

    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.16), bookMatB);
    b2.position.set(0.17, 0.798, -0.05);
    b2.rotation.y = 0.08;
    unit.add(b2);
  }

  return unit;
}

export function buildClassroom(data = {}) {
  const p = { ...CLASSROOM_DEFAULTS, ...(data.metadata?.params || {}) };
  const stage = Math.max(1, Math.min(4, Math.round(Number(p.buildStage ?? 4))));
  const isWire = Boolean(data.wireframe) || stage === 1;
  const isClay = stage === 2;

  const root = new THREE.Group();
  const animParts = { classroom: true, stage, sunShafts: [] };

  const mkMat = (color, opts = {}) => {
    if (stage === 1) {
      return new THREE.MeshBasicMaterial({ color: '#38BDF8', wireframe: true, transparent: true, opacity: 0.75 });
    }
    if (isClay) {
      return new THREE.MeshStandardMaterial({ color: '#C7C2BA', roughness: 0.88, metalness: 0.04, wireframe: Boolean(data.wireframe) });
    }
    return new THREE.MeshStandardMaterial({ color, wireframe: Boolean(data.wireframe), ...opts });
  };

  const roomW = 5.6;
  const roomD = 4.6;
  const roomH = 2.9;

  // Materials
  const floorMat = stage >= 4
    ? new THREE.MeshStandardMaterial({ map: makeParquetTexture(p.floorColor), roughness: 0.34, metalness: 0.12 })
    : mkMat(p.floorColor, { roughness: 0.5 });
  const wallMat = mkMat(p.wallColor, { roughness: 0.86, metalness: 0.02 });
  const frameMat = mkMat('#B8B2BF', { roughness: 0.42, metalness: 0.35 });
  const woodMat = mkMat(p.deskColor, { roughness: 0.48, metalness: 0.05 });
  const seatMat = mkMat('#7A442C', { roughness: 0.46, metalness: 0.08 });
  const metalMat = mkMat(p.metalColor, { roughness: 0.42, metalness: 0.65 });
  const bookMatA = mkMat('#6495ED', { roughness: 0.7 });
  const bookMatB = mkMat('#F3C677', { roughness: 0.7 });

  // ── STAGE 1: Architectural Room Shell & Window Wall ────────────────────────
  const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.14, roomD), floorMat);
  floor.position.y = 0.07;
  floor.receiveShadow = true;
  root.add(floor);

  // Back wall (front-facing chalkboard wall)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.14), wallMat);
  backWall.position.set(0, roomH / 2 + 0.14, -roomD / 2 + 0.07);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Left window wall (cutaway with sill + header + mullions!)
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, roomD), wallMat);
  sill.position.set(-roomW / 2 + 0.07, 0.57, 0);
  root.add(sill);

  const header = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, roomD), wallMat);
  header.position.set(-roomW / 2 + 0.07, roomH - 0.09, 0);
  root.add(header);

  const winRearPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, roomH, 0.65), wallMat);
  winRearPillar.position.set(-roomW / 2 + 0.07, roomH / 2 + 0.14, -roomD / 2 + 0.325);
  root.add(winRearPillar);

  // Window aluminum mullions
  for (let i = 0; i < 4; i++) {
    const mz = -1.6 + i * 1.15;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.84, 0.06), frameMat);
    mullion.position.set(-roomW / 2 + 0.08, 1.86, mz);
    root.add(mullion);
  }
  const hMullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, roomD - 0.6), frameMat);
  hMullion.position.set(-roomW / 2 + 0.08, 1.5, 0.3);
  root.add(hMullion);

  // Backdrop city skyline visible through window
  if (p.showCity && stage >= 3) {
    const skyTex = makeWindowSkyTexture();
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(roomD - 0.3, 2.3),
      new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false, side: THREE.DoubleSide }),
    );
    skyPlane.rotation.y = Math.PI / 2;
    skyPlane.position.set(-roomW / 2 - 0.18, 1.88, 0.05);
    root.add(skyPlane);
  }

  // Light open ceiling strip with fluorescent fixtures (keep front cutaway open!)
  const ceilLip = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.08, 1.55), wallMat);
  ceilLip.position.set(0, roomH + 0.12, -roomD / 2 + 0.775);
  root.add(ceilLip);

  if (stage >= 2) {
    // ── STAGE 2: Chalkboard, Bookshelves, TV & Student Desks ─────────────────
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.32, 0.08), woodMat);
    boardFrame.position.set(1.1, 1.62, -roomD / 2 + 0.18);
    root.add(boardFrame);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.68, 1.15),
      stage >= 4
        ? new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(p.boardColor), roughness: 0.75 })
        : mkMat(p.boardColor),
    );
    boardFace.position.set(1.1, 1.62, -roomD / 2 + 0.228);
    root.add(boardFace);

    // Chalk ledge
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.05, 0.14), woodMat);
    ledge.position.set(1.1, 0.96, -roomD / 2 + 0.24);
    root.add(ledge);

    // Twin tall wooden bookshelves left of chalkboard
    for (const bx of [-1.25, -0.52]) {
      const shelf = new THREE.Group();
      shelf.position.set(bx, 0.14, -roomD / 2 + 0.34);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.85, 0.04), woodMat);
      back.position.set(0, 0.925, -0.18);
      shelf.add(back);
      for (const sx of [-0.32, 0.32]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.85, 0.38), woodMat);
        side.position.set(sx, 0.925, 0);
        side.castShadow = true;
        shelf.add(side);
      }
      for (let sy = 0; sy < 5; sy++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.38), woodMat);
        plank.position.y = 0.04 + sy * 0.44;
        shelf.add(plank);
        // Little books inside shelves on Stage 3+
        if (stage >= 3 && p.showBooks && sy > 0 && sy < 4) {
          for (let b = 0; b < 5; b++) {
            const bCol = ['#D97757', '#60A5FA', '#EAB308', '#E2E8F0', '#34D399'][(b + sy * 2) % 5];
            const book = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.26 + (b % 2) * 0.05, 0.22), mkMat(bCol, { roughness: 0.72 }));
            book.position.set(-0.2 + b * 0.095, 0.06 + sy * 0.44 + 0.13, 0.02);
            shelf.add(book);
          }
        }
      }
      root.add(shelf);
    }

    // Teacher podium near front-right
    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.88, 0.56), woodMat);
    podium.position.set(1.9, 0.58, -roomD / 2 + 0.72);
    podium.castShadow = true;
    root.add(podium);

    // Ceiling-mounted TV monitor
    if (p.showTV) {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 10), frameMat);
      mount.position.set(-1.1, roomH - 0.12, -roomD / 2 + 0.72);
      root.add(mount);

      const tv = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.68, 0.08), mkMat('#2C313C', { metalness: 0.7, roughness: 0.25 }));
      tv.position.set(-1.1, roomH - 0.48, -roomD / 2 + 0.78);
      tv.castShadow = true;
      root.add(tv);

      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.58), mkMat('#383E4C', { metalness: 0.85, roughness: 0.15 }));
      screen.position.set(-1.1, roomH - 0.48, -roomD / 2 + 0.825);
      root.add(screen);
    }

    // Grid of student desks & chairs
    const rows = Math.max(1, Math.min(3, Math.round(p.deskRows || 3)));
    const cols = Math.max(1, Math.min(3, Math.round(p.deskCols || 3)));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const unit = makeDeskAndChair(woodMat, metalMat, seatMat, bookMatA, bookMatB, stage >= 3 && p.showBooks, isWire);
        unit.position.set(-1.45 + c * 1.48, 0.14, -0.58 + r * 1.25);
        unit.rotation.y = Math.PI; // face the chalkboard at -Z!
        root.add(unit);
      }
    }
  }

  // ── STAGE 3: Certificate, Plants, Curtains & Fluorescent Lamps ─────────────
  if (stage >= 3) {
    // Framed diploma / certificate above chalkboard
    const certFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.04), woodMat);
    certFrame.position.set(1.1, 2.58, -roomD / 2 + 0.16);
    root.add(certFrame);
    const certInner = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), new THREE.MeshBasicMaterial({ color: '#F5ECE1' }));
    certInner.position.set(1.1, 2.58, -roomD / 2 + 0.185);
    root.add(certInner);

    // Small potted plants on bookshelf top
    for (const px of [-1.25, -0.52]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.14, 10), mkMat('#B47255', { roughness: 0.8 }));
      pot.position.set(px, 2.08, -roomD / 2 + 0.34);
      root.add(pot);
      const foliage = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 8), mkMat('#4D7C5D', { roughness: 0.78 }));
      foliage.position.set(px, 2.28, -roomD / 2 + 0.34);
      root.add(foliage);
    }

    // Hanging soft cream curtains flanking window
    const curtainMat = mkMat('#EFE5DC', { roughness: 0.85, transparent: true, opacity: 0.92 });
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.32), curtainMat);
    curtain.position.set(-roomW / 2 + 0.18, 1.88, -roomD / 2 + 0.72);
    root.add(curtain);

    // Twin ceiling fluorescent strips
    for (const lx of [-1.6, 0.9]) {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.05, 0.14),
        new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFF5E6', emissiveIntensity: stage === 4 ? 0.9 : 0.2 }),
      );
      lamp.position.set(lx, roomH + 0.06, -roomD / 2 + 0.85);
      root.add(lamp);
    }
  }

  // ── STAGE 4: Golden-Hour Sunlight Shafts Streaming Through Windows! ────────
  if (stage >= 4) {
    const shaftMat = new THREE.MeshBasicMaterial({
      color: '#FFD7A8',
      transparent: true,
      opacity: 0.13 * (p.sunIntensity ?? 1.0),
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.45), shaftMat);
      shaft.position.set(-0.95, 1.38, -0.95 + i * 1.15);
      shaft.rotation.set(-0.18, 0.12, -0.52);
      root.add(shaft);
      animParts.sunShafts.push(shaft);
    }

    // Local warm sunset directional accent inside the diorama
    const sunPt = new THREE.PointLight('#FFB982', 1.8 * (p.sunIntensity ?? 1.0), 9.5);
    sunPt.position.set(-roomW / 2 + 0.4, 2.15, 0.5);
    root.add(sunPt);
  }

  return { group: root, animParts };
}
