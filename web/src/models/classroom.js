import * as THREE from 'three';

export const CLASSROOM_DEFAULTS = {
  buildStage: 4, // 1=Wireframe Shell, 2=Clay Furniture, 3=PBR Props & City, 4=Baked Golden-Hour Lit
  wallColor: '#C8B9CF',
  floorColor: '#8B5434',
  deskColor: '#C8895E',
  metalColor: '#6D6547',
  boardColor: '#215B4C',
  sunsetAngle: 32,
  sunIntensity: 1.15,
  showCity: true,
  showBooks: true,
  showTV: true,
  deskRows: 3,
  deskCols: 3,
};

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Baked PBR parquet wood floor (albedo + bump + roughness maps)
 * with realistic wood strip seams, grain fibers, varnish sheen variation,
 * and optional baked golden-hour diagonal window sunlight projections.
 */
function makeParquetTextures(baseHex, bakedSun = true) {
  const S = 1024;
  const colCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  colCanvas.width = bmpCanvas.width = rghCanvas.width = S;
  colCanvas.height = bmpCanvas.height = rghCanvas.height = S;

  const ctx = colCanvas.getContext('2d');
  const bCtx = bmpCanvas.getContext('2d');
  const rCtx = rghCanvas.getContext('2d');
  const base = new THREE.Color(baseHex);
  const rand = seededRand(4217);

  ctx.fillStyle = '#3B2113';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, S, S);

  const tiles = 8;
  const tileSz = S / tiles;
  const strips = 4;
  const stripW = tileSz / strips;

  for (let tr = 0; tr < tiles; tr++) {
    for (let tc = 0; tc < tiles; tc++) {
      const horiz = (tr + tc) % 2 === 0;
      const x0 = tc * tileSz;
      const y0 = tr * tileSz;
      for (let st = 0; st < strips; st++) {
        const shade = (rand() - 0.5) * 0.14;
        const hueShift = (rand() - 0.5) * 0.025;
        const col = base.clone().offsetHSL(hueShift, (rand() - 0.5) * 0.06, shade);
        ctx.fillStyle = `#${col.getHexString()}`;

        const bv = Math.round(165 + (rand() - 0.5) * 45);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;

        // Varnished parquet: smooth reflective planks with subtle plank-to-plank variation
        const rv = Math.round(52 + rand() * 44);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;

        const rx = horiz ? x0 + 1 : x0 + st * stripW + 1;
        const ry = horiz ? y0 + st * stripW + 1 : y0 + 1;
        const rw = horiz ? tileSz - 2 : stripW - 2;
        const rh = horiz ? stripW - 2 : tileSz - 2;

        ctx.fillRect(rx, ry, rw, rh);
        bCtx.fillRect(rx, ry, rw, rh);
        rCtx.fillRect(rx, ry, rw, rh);

        // Wood grain streaks
        for (let g = 0; g < 10; g++) {
          const alpha = 0.06 + rand() * 0.12;
          ctx.strokeStyle = rand() > 0.45 ? `rgba(38,16,6,${alpha})` : `rgba(245,198,148,${alpha * 0.65})`;
          ctx.lineWidth = 1 + rand() * 1.4;
          bCtx.strokeStyle = `rgba(110,110,110,${alpha * 1.6})`;
          bCtx.lineWidth = 1;
          ctx.beginPath();
          bCtx.beginPath();
          if (horiz) {
            const gy = ry + 2 + rand() * (rh - 4);
            ctx.moveTo(rx, gy);
            ctx.bezierCurveTo(rx + rw * 0.3, gy + (rand() - 0.5) * 4, rx + rw * 0.7, gy + (rand() - 0.5) * 4, rx + rw, gy);
            bCtx.moveTo(rx, gy);
            bCtx.lineTo(rx + rw, gy);
          } else {
            const gx = rx + 2 + rand() * (rw - 4);
            ctx.moveTo(gx, ry);
            ctx.bezierCurveTo(gx + (rand() - 0.5) * 4, ry + rh * 0.3, gx + (rand() - 0.5) * 4, ry + rh * 0.7, gx, ry + rh);
            bCtx.moveTo(gx, ry);
            bCtx.lineTo(gx, ry + rh);
          }
          ctx.stroke();
          bCtx.stroke();
        }
      }
      // Subtle seam bevel AO around each parquet tile
      ctx.strokeStyle = 'rgba(28,12,6,0.38)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, tileSz - 1, tileSz - 1);
    }
  }

  // Baked ambient occlusion near back & left window walls + golden-hour sunlight window projections!
  if (bakedSun) {
    // Cool violet-indigo corner AO vignette along walls
    const backAO = ctx.createLinearGradient(0, 0, 0, S * 0.22);
    backAO.addColorStop(0, 'rgba(32,20,48,0.48)');
    backAO.addColorStop(1, 'rgba(32,20,48,0)');
    ctx.fillStyle = backAO;
    ctx.fillRect(0, 0, S, S * 0.22);

    const leftAO = ctx.createLinearGradient(0, 0, S * 0.14, 0);
    leftAO.addColorStop(0, 'rgba(28,18,44,0.42)');
    leftAO.addColorStop(1, 'rgba(28,18,44,0)');
    ctx.fillStyle = leftAO;
    ctx.fillRect(0, 0, S * 0.14, S);

    // Subtle cool shadow wash across room so golden window panes POP with contrast
    ctx.fillStyle = 'rgba(42, 32, 68, 0.22)';
    ctx.fillRect(0, 0, S, S);

    // Warm golden-amber sunlit diagonal window pane projections streaming from left (-X)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const panes = [
      { y: 120, h: 195 },
      { y: 360, h: 210 },
      { y: 615, h: 225 },
    ];
    for (const pane of panes) {
      const g = ctx.createLinearGradient(60, pane.y, 820, pane.y + 180);
      g.addColorStop(0, 'rgba(255, 210, 148, 0.72)');
      g.addColorStop(0.55, 'rgba(255, 174, 112, 0.44)');
      g.addColorStop(1, 'rgba(255, 148, 92, 0.04)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(40, pane.y);
      ctx.lineTo(860, pane.y + 145);
      ctx.lineTo(860, pane.y + pane.h + 150);
      ctx.lineTo(40, pane.y + pane.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  return { map, bumpMap, roughnessMap };
}

/**
 * Baked warm-sunset-to-cool-lavender painted plaster wall texture + micro-stucco bump.
 */
function makeWallTextures(baseHex, bakedSun = true) {
  const S = 512;
  const colCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  colCanvas.width = bmpCanvas.width = S;
  colCanvas.height = bmpCanvas.height = S;
  const ctx = colCanvas.getContext('2d');
  const bCtx = bmpCanvas.getContext('2d');
  const rand = seededRand(9921);

  if (bakedSun) {
    // Cool lavender-slate upper corner -> warm blush-peach sunlit glow
    const grad = ctx.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0.0, '#A59AB8');
    grad.addColorStop(0.45, '#CBB8CE');
    grad.addColorStop(1.0, '#EBC0A8');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = baseHex;
  }
  ctx.fillRect(0, 0, S, S);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const w = 2 + rand() * 5;
    const h = 2 + rand() * 5;
    const alpha = 0.015 + rand() * 0.03;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,244,235,${alpha})` : `rgba(60,48,76,${alpha})`;
    ctx.fillRect(x, y, w, h);
    const bv = Math.round(115 + rand() * 28);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, w, h);
  }

  // Painted wainscot lower trim strip
  const wainY = Math.round(S * 0.66);
  ctx.fillStyle = bakedSun ? 'rgba(218, 174, 152, 0.42)' : 'rgba(120,108,100,0.22)';
  ctx.fillRect(0, wainY, S, S - wainY);
  ctx.fillStyle = 'rgba(72, 50, 62, 0.35)';
  ctx.fillRect(0, wainY, S, 4);

  // Diagonal baked sunlight streak hitting the upper chalkboard/back wall!
  if (bakedSun) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sg = ctx.createLinearGradient(0, S * 0.15, S * 0.85, S * 0.68);
    sg.addColorStop(0, 'rgba(255, 224, 176, 0.58)');
    sg.addColorStop(0.55, 'rgba(255, 182, 128, 0.34)');
    sg.addColorStop(1, 'rgba(255, 150, 100, 0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, S * 0.08);
    ctx.lineTo(S * 0.92, S * 0.42);
    ctx.lineTo(S * 0.92, S * 0.78);
    ctx.lineTo(0, S * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Soft top ceiling-corner AO
    const topAO = ctx.createLinearGradient(0, 0, 0, S * 0.12);
    topAO.addColorStop(0, 'rgba(38,28,58,0.42)');
    topAO.addColorStop(1, 'rgba(38,28,58,0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(0, 0, S, S * 0.12);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  return { map, bumpMap };
}

function makeWoodGrainTextures(baseHex) {
  const S = 512;
  const colCanvas = document.createElement('canvas');
  const bmpCanvas = document.createElement('canvas');
  colCanvas.width = bmpCanvas.width = S;
  colCanvas.height = bmpCanvas.height = S;
  const ctx = colCanvas.getContext('2d');
  const bCtx = bmpCanvas.getContext('2d');
  const base = new THREE.Color(baseHex);
  const rand = seededRand(1309);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 160; i++) {
    const y = rand() * S;
    const shade = (rand() - 0.5) * 0.14;
    const col = base.clone().offsetHSL(0, 0.03, shade);
    ctx.strokeStyle = `#${col.getHexString()}`;
    ctx.globalAlpha = 0.28 + rand() * 0.25;
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(S * 0.35, y + (rand() - 0.5) * 14, S * 0.7, y + (rand() - 0.5) * 14, S, y + (rand() - 0.5) * 8);
    ctx.stroke();

    bCtx.strokeStyle = rand() > 0.5 ? 'rgba(175,175,175,0.35)' : 'rgba(85,85,85,0.35)';
    bCtx.lineWidth = 1.5;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(S, y);
    bCtx.stroke();
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(bmpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function makeWindowSkyTexture() {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(5150);

  // Soft anime late-afternoon sky (cool azure -> warm peach haze)
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#AFCBEF');
  grad.addColorStop(0.38, '#DDE8F6');
  grad.addColorStop(0.72, '#F7E7DE');
  grad.addColorStop(1.0, '#FFD4AD');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Glowing golden sun disc + soft atmospheric bloom
  const sunGrad = ctx.createRadialGradient(W * 0.68, H * 0.34, 18, W * 0.68, H * 0.34, 340);
  sunGrad.addColorStop(0, 'rgba(255, 252, 240, 0.98)');
  sunGrad.addColorStop(0.18, 'rgba(255, 232, 186, 0.72)');
  sunGrad.addColorStop(0.5, 'rgba(255, 198, 146, 0.25)');
  sunGrad.addColorStop(1, 'rgba(255, 198, 146, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, W, H);

  // High painterly cirrus clouds
  for (let i = 0; i < 16; i++) {
    const cx = rand() * W;
    const cy = 40 + rand() * 165;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.62)' : 'rgba(255,235,220,0.48)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 80 + rand() * 140, 12 + rand() * 18, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far atmospheric silhouette towers
  const farColors = ['#C4D3E5', '#CBD8E8', '#BDCDE0'];
  for (let i = 0; i < 11; i++) {
    const bx = i * 96 - 10;
    const bw = 64 + rand() * 44;
    const bh = 160 + rand() * 170;
    ctx.fillStyle = farColors[i % farColors.length];
    ctx.fillRect(bx, H - bh, bw, bh);
  }

  // Crisp mid-ground Japanese office skyscrapers with reflective glass bands & rooftop units
  const towers = [
    [22, 195, 124, 320, '#9FB4CA'],
    [164, 152, 146, 365, '#B7C8DC'],
    [332, 230, 128, 290, '#94A9C0'],
    [478, 118, 178, 398, '#D2DFED'],
    [682, 192, 140, 325, '#A7BBD1'],
    [838, 134, 166, 384, '#BFD0E2'],
  ];
  for (const [bx, by, bw, bh, col] of towers) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, bh);
    // Warm sunset rim highlight on sunlit edge
    ctx.fillStyle = 'rgba(255,234,208,0.52)';
    ctx.fillRect(bx + bw - 8, by, 8, bh);
    // Shaded side plane
    ctx.fillStyle = 'rgba(72,92,118,0.18)';
    ctx.fillRect(bx, by, 18, bh);
    // Horizontal window strips
    for (let wy = by + 18; wy < H - 12; wy += 24) {
      ctx.fillStyle = 'rgba(248,252,255,0.45)';
      ctx.fillRect(bx + 12, wy, bw - 26, 10);
      ctx.fillStyle = 'rgba(92,116,144,0.22)';
      ctx.fillRect(bx + 12, wy + 5, bw - 26, 5);
    }
    // Rooftop parapet/HVAC
    ctx.fillStyle = 'rgba(98,116,138,0.55)';
    ctx.fillRect(bx + 16, by - 14, bw * 0.34, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChalkboardTexture(boardColor, bakedSun = true) {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(7741);

  ctx.fillStyle = boardColor;
  ctx.fillRect(0, 0, W, H);

  // Dusty chalk wipe smudges
  for (let i = 0; i < 48; i++) {
    const gx = rand() * W;
    const gy = rand() * H;
    const gr = 45 + rand() * 140;
    const g = ctx.createRadialGradient(gx, gy, 5, gx, gy, gr);
    g.addColorStop(0, i % 3 === 0 ? 'rgba(245,252,248,0.06)' : 'rgba(10,30,24,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  // Faint hand-drawn chalk notes & geometry diagram
  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(570, 120);
  ctx.lineTo(940, 120);
  ctx.moveTo(570, 178);
  ctx.lineTo(890, 178);
  ctx.moveTo(570, 236);
  ctx.lineTo(920, 236);
  ctx.moveTo(570, 294);
  ctx.lineTo(840, 294);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('12 / 24', 820, 74);

  // Pinned flyers & classroom handouts matching the reference screenshot
  const notes = [
    [68, 224, 96, 124, '#F5F7FB', -0.05],
    [186, 236, 86, 106, '#FFF9E8', 0.04],
    [292, 206, 108, 134, '#F1F5FA', -0.02],
    [422, 250, 82, 92, '#FDF2F6', 0.06],
    [116, 366, 86, 90, '#EEF2FA', -0.03],
    [224, 372, 92, 86, '#F7F9FC', 0.02],
  ];
  for (const [nx, ny, nw, nh, nc, rot] of notes) {
    ctx.save();
    ctx.translate(nx + nw / 2, ny + nh / 2);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-nw / 2 + 4, -nh / 2 + 6, nw, nh);
    ctx.fillStyle = nc;
    ctx.fillRect(-nw / 2, -nh / 2, nw, nh);
    // tiny text bars
    ctx.fillStyle = 'rgba(70,82,98,0.34)';
    for (let ln = 0; ln < 4; ln++) {
      ctx.fillRect(-nw / 2 + 12, -nh / 2 + 20 + ln * 18, nw - 24 - (ln % 2) * 16, 4);
    }
    // magnet pin
    ctx.fillStyle = '#E07A5F';
    ctx.beginPath();
    ctx.arc(0, -nh / 2 + 9, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Diagonal golden-hour sunlight slash slicing across the chalkboard!
  if (bakedSun) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sg = ctx.createLinearGradient(0, 0, W * 0.72, H * 0.92);
    sg.addColorStop(0, 'rgba(255, 224, 174, 0.56)');
    sg.addColorStop(0.58, 'rgba(255, 178, 118, 0.28)');
    sg.addColorStop(1, 'rgba(255, 150, 96, 0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W * 0.42, 0);
    ctx.lineTo(W * 0.98, H);
    ctx.lineTo(W * 0.28, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCertificateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#F6ECE0';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#9C734B';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 476, 284);
  ctx.strokeStyle = '#C9A47C';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, 452, 260);
  ctx.fillStyle = '#5B4636';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(104, 86 + i * 38, 304 - (i === 3 ? 80 : 0), 8);
  }
  ctx.fillStyle = '#C04032';
  ctx.fillRect(360, 200, 36, 36);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoftBeamTexture() {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const gx = ctx.createLinearGradient(0, 0, W, 0);
  gx.addColorStop(0.0, 'rgba(255,214,158,0.0)');
  gx.addColorStop(0.14, 'rgba(255,222,168,0.55)');
  gx.addColorStop(0.55, 'rgba(255,186,122,0.22)');
  gx.addColorStop(1.0, 'rgba(255,160,96,0.0)');
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, W, H);

  // Soft vertical edge feather so zero hard plane borders show
  ctx.globalCompositeOperation = 'destination-in';
  const gy = ctx.createLinearGradient(0, 0, 0, H);
  gy.addColorStop(0.0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.18, 'rgba(0,0,0,1)');
  gy.addColorStop(0.82, 'rgba(0,0,0,1)');
  gy.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactAOTexture() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 16, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, 'rgba(24,14,34,0.52)');
  g.addColorStop(0.55, 'rgba(28,16,38,0.26)');
  g.addColorStop(1.0, 'rgba(28,16,38,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(canvas);
}

function makeNotebookTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FCF9F3';
  ctx.fillRect(0, 0, 256, 192);
  // Center spine shadow
  const sg = ctx.createLinearGradient(118, 0, 138, 0);
  sg.addColorStop(0, 'rgba(0,0,0,0)');
  sg.addColorStop(0.5, 'rgba(80,70,60,0.25)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(118, 0, 20, 192);
  // Ruled lines
  ctx.strokeStyle = 'rgba(130,150,185,0.42)';
  ctx.lineWidth = 1.5;
  for (let y = 26; y < 176; y += 14) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(116, y);
    ctx.moveTo(140, y);
    ctx.lineTo(240, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDeskAndChair(woodMat, edgeWoodMat, metalMat, seatMat, aoMat, noteMat, bookMats, showBooks, isWire, stage, idxSeed) {
  const unit = new THREE.Group();
  const rand = seededRand(idxSeed);

  // Baked soft contact shadow AO decal under desk+chair footprint
  if (stage >= 3 && !isWire) {
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.48), aoMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(0, 0.006, -0.18);
    unit.add(ao);
  }

  // Desk laminated oak top + subtle rounded edge banding
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.048, 0.62), woodMat);
  top.position.y = 0.725;
  top.castShadow = true;
  top.receiveShadow = true;
  unit.add(top);

  const lip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.02, 0.64), edgeWoodMat);
  lip.position.y = 0.705;
  unit.add(lip);

  // Recessed steel under-desk book cubby
  const cubbyBack = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.02), metalMat);
  cubbyBack.position.set(0, 0.615, -0.22);
  unit.add(cubbyBack);
  const cubbyBot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.02, 0.46), metalMat);
  cubbyBot.position.set(0, 0.555, 0.0);
  unit.add(cubbyBot);
  for (const sx of [-0.41, 0.41]) {
    const cSide = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.46), metalMat);
    cSide.position.set(sx, 0.615, 0.0);
    unit.add(cSide);
  }

  // Tubular bronze-olive steel desk legs with horizontal skids & rubber endcaps
  const legGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.69, 10);
  const skidGeo = new THREE.BoxGeometry(0.046, 0.036, 0.58);
  const capMat = new THREE.MeshStandardMaterial({ color: '#2B2B2D', roughness: 0.9 });
  for (const sx of [-0.42, 0.42]) {
    const legF = new THREE.Mesh(legGeo, metalMat);
    legF.position.set(sx, 0.365, 0.21);
    legF.castShadow = true;
    unit.add(legF);

    const legB = new THREE.Mesh(legGeo, metalMat);
    legB.position.set(sx, 0.365, -0.21);
    legB.castShadow = true;
    unit.add(legB);

    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.42), metalMat);
    cross.position.set(sx, 0.24, 0);
    unit.add(cross);

    const foot = new THREE.Mesh(skidGeo, metalMat);
    foot.position.set(sx, 0.02, 0);
    foot.castShadow = true;
    foot.receiveShadow = true;
    unit.add(foot);

    if (stage >= 3 && !isWire) {
      for (const fz of [-0.285, 0.285]) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.035), capMat);
        cap.position.set(sx, 0.02, fz);
        unit.add(cap);
      }
    }
  }

  // Books tucked inside cubby
  if (showBooks && !isWire && stage >= 3) {
    for (let cb = 0; cb < 2; cb++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.2), bookMats[(cb + idxSeed) % bookMats.length]);
      b.position.set(-0.18 + cb * 0.26, 0.58 + cb * 0.015, 0.09);
      b.rotation.y = (rand() - 0.5) * 0.16;
      unit.add(b);
    }
  }

  // Contoured Japanese school chair
  const chair = new THREE.Group();
  chair.position.set((rand() - 0.5) * 0.08, 0, -0.46 + (rand() - 0.5) * 0.08);
  chair.rotation.y = (rand() - 0.5) * 0.16;

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.036, 0.45), seatMat);
  seat.position.y = 0.43;
  seat.castShadow = true;
  seat.receiveShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.21, 0.036), seatMat);
  back.position.set(0, 0.72, -0.21);
  back.rotation.x = -0.1;
  back.castShadow = true;
  chair.add(back);

  for (const cx of [-0.21, 0.21]) {
    const cLegF = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.43, 8), metalMat);
    cLegF.position.set(cx, 0.215, 0.17);
    cLegF.castShadow = true;
    chair.add(cLegF);
    const cLegB = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.74, 8), metalMat);
    cLegB.position.set(cx, 0.37, -0.19);
    cLegB.castShadow = true;
    chair.add(cLegB);
    const cBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.36), metalMat);
    cBar.position.set(cx, 0.16, -0.01);
    chair.add(cBar);
  }
  unit.add(chair);

  // Open illustrated notebook, stacked textbooks & pen (Stage 3+)
  if (showBooks && !isWire && stage >= 3) {
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.016, 0.25), noteMat);
    note.position.set(-0.16, 0.757, 0.05);
    note.rotation.y = 0.12 + (rand() - 0.5) * 0.12;
    note.castShadow = true;
    unit.add(note);

    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), capMat);
    pen.position.set(-0.34, 0.757, 0.1);
    pen.rotation.set(0, 0.45, Math.PI / 2);
    unit.add(pen);

    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.18), bookMats[(idxSeed + 1) % bookMats.length]);
    b1.position.set(0.21, 0.764, -0.06);
    b1.rotation.y = -0.12 + (rand() - 0.5) * 0.12;
    b1.castShadow = true;
    unit.add(b1);

    if (idxSeed % 2 === 0) {
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.155), bookMats[(idxSeed + 2) % bookMats.length]);
      b2.position.set(0.2, 0.793, -0.065);
      b2.rotation.y = 0.09;
      unit.add(b2);
    }
  }

  return unit;
}

export function buildClassroom(data = {}) {
  const p = { ...CLASSROOM_DEFAULTS, ...(data.metadata?.params || {}) };
  const stage = Math.max(1, Math.min(4, Math.round(Number(p.buildStage ?? 4))));
  const isWire = Boolean(data.wireframe) || stage === 1;
  const isClay = stage === 2;
  const isBaked = stage >= 4;

  const root = new THREE.Group();
  const animParts = { classroom: true, stage, sunShafts: [], motes: null };

  const mkMat = (color, opts = {}) => {
    if (stage === 1) {
      return new THREE.MeshBasicMaterial({ color: '#F59E0B', wireframe: true, transparent: true, opacity: 0.72 });
    }
    if (isClay) {
      return new THREE.MeshStandardMaterial({ color: '#CAC4BC', roughness: 0.88, metalness: 0.03, wireframe: Boolean(data.wireframe) });
    }
    return new THREE.MeshStandardMaterial({ color, wireframe: Boolean(data.wireframe), ...opts });
  };

  const roomW = 5.8;
  const roomD = 4.8;
  const roomH = 3.0;

  // Procedural baked PBR textures
  const parquet = stage >= 3 ? makeParquetTextures(p.floorColor, isBaked) : null;
  const wallTex = stage >= 3 ? makeWallTextures(p.wallColor, isBaked) : null;
  const woodTex = stage >= 3 ? makeWoodGrainTextures(p.deskColor) : null;
  const darkWoodTex = stage >= 3 ? makeWoodGrainTextures('#6B3A23') : null;
  const aoTex = stage >= 3 ? makeContactAOTexture() : null;

  const floorMat = stage >= 3
    ? new THREE.MeshPhysicalMaterial({
        map: parquet.map,
        bumpMap: parquet.bumpMap,
        bumpScale: 0.018,
        roughnessMap: parquet.roughnessMap,
        roughness: isBaked ? 0.34 : 0.45,
        metalness: 0.06,
        clearcoat: isBaked ? 0.58 : 0.25,
        clearcoatRoughness: 0.22,
      })
    : mkMat(p.floorColor, { roughness: 0.5 });

  const wallMat = stage >= 3
    ? new THREE.MeshStandardMaterial({
        map: wallTex.map,
        bumpMap: wallTex.bumpMap,
        bumpScale: 0.012,
        roughness: 0.9,
        metalness: 0.02,
      })
    : mkMat(p.wallColor, { roughness: 0.86, metalness: 0.02 });

  const woodMat = stage >= 3
    ? new THREE.MeshStandardMaterial({
        map: woodTex.map,
        bumpMap: woodTex.bumpMap,
        bumpScale: 0.01,
        roughness: 0.42,
        metalness: 0.04,
      })
    : mkMat(p.deskColor, { roughness: 0.48 });

  const seatMat = stage >= 3
    ? new THREE.MeshStandardMaterial({
        map: darkWoodTex.map,
        bumpMap: darkWoodTex.bumpMap,
        bumpScale: 0.01,
        roughness: 0.36,
        metalness: 0.08,
      })
    : mkMat('#7A442C', { roughness: 0.46 });

  const frameMat = mkMat('#B5AEBD', { roughness: 0.32, metalness: 0.58 });
  const trimMat = mkMat('#7F6855', { roughness: 0.58, metalness: 0.08 });
  const metalMat = mkMat(p.metalColor, { roughness: 0.34, metalness: 0.72 });
  const aoMat = aoTex
    ? new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity: isBaked ? 0.78 : 0.55, depthWrite: false })
    : null;
  const noteMat = stage >= 3
    ? new THREE.MeshStandardMaterial({ map: makeNotebookTexture(), roughness: 0.88 })
    : mkMat('#FAF8F5');
  const bookMats = ['#5D8FE0', '#E59A6F', '#5CA886', '#E4C062', '#B783CE', '#D96D7B'].map((c) => mkMat(c, { roughness: 0.68 }));

  // ── STAGE 1: Architectural Room Shell & Recessed Window Wall ──────────────
  const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.16, roomD), floorMat);
  floor.position.y = 0.08;
  floor.receiveShadow = true;
  root.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.16), wallMat);
  backWall.position.set(0, roomH / 2 + 0.16, -roomD / 2 + 0.08);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Subtle floor baseboard molding along back & left walls
  if (stage >= 3) {
    const baseBack = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.16, 0.12, 0.05), trimMat);
    baseBack.position.set(0.08, 0.22, -roomD / 2 + 0.18);
    root.add(baseBack);
    const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, roomD), trimMat);
    baseLeft.position.set(-roomW / 2 + 0.18, 0.22, 0);
    root.add(baseLeft);
  }

  // Left recessed window wall (sill + header + rear pillar + deep ledge!)
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.84, roomD), wallMat);
  sill.position.set(-roomW / 2 + 0.09, 0.58, 0);
  sill.receiveShadow = true;
  root.add(sill);

  const sillCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, roomD), trimMat);
  sillCap.position.set(-roomW / 2 + 0.11, 1.01, 0);
  root.add(sillCap);

  const header = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, roomD), wallMat);
  header.position.set(-roomW / 2 + 0.09, roomH - 0.08, 0);
  root.add(header);

  const winRearPillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, roomH, 0.62), wallMat);
  winRearPillar.position.set(-roomW / 2 + 0.09, roomH / 2 + 0.16, -roomD / 2 + 0.31);
  root.add(winRearPillar);

  // Recessed anodized aluminum multi-pane window mullions
  for (let i = 0; i < 4; i++) {
    const mz = -1.62 + i * 1.18;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.065), frameMat);
    mullion.position.set(-roomW / 2 + 0.1, 1.92, mz);
    root.add(mullion);
  }
  const hMullionA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, roomD - 0.55), frameMat);
  hMullionA.position.set(-roomW / 2 + 0.1, 1.48, 0.28);
  root.add(hMullionA);
  const hMullionB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, roomD - 0.55), frameMat);
  hMullionB.position.set(-roomW / 2 + 0.1, 2.38, 0.28);
  root.add(hMullionB);

  // Subtle reflective glass pane
  if (stage >= 3) {
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(roomD - 0.62, 1.88),
      new THREE.MeshPhysicalMaterial({
        color: '#FFF6EB',
        transparent: true,
        opacity: 0.12,
        roughness: 0.06,
        metalness: 0.1,
        reflectivity: 0.85,
        depthWrite: false,
      }),
    );
    glass.rotation.y = Math.PI / 2;
    glass.position.set(-roomW / 2 + 0.08, 1.92, 0.28);
    root.add(glass);
  }

  // City skyline visible through window (tucked flush inside recessed cutout)
  if (p.showCity && stage >= 3) {
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(roomD - 0.62, 1.96),
      new THREE.MeshBasicMaterial({ map: makeWindowSkyTexture(), toneMapped: false, side: THREE.DoubleSide }),
    );
    skyPlane.rotation.y = Math.PI / 2;
    skyPlane.position.set(-roomW / 2 - 0.05, 1.94, 0.28);
    root.add(skyPlane);
  }

  // Partial architectural ceiling soffit (keeps front cutaway crystal clear!)
  const ceilLip = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.1, 1.65), mkMat('#BCB2C5', { roughness: 0.92 }));
  ceilLip.position.set(0, roomH + 0.14, -roomD / 2 + 0.825);
  ceilLip.receiveShadow = true;
  root.add(ceilLip);

  if (stage >= 2) {
    // ── STAGE 2: Chalkboard, Twin Oak Bookshelves, Podium, TV & 9 Desks ──────
    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.86, 1.36, 0.09), woodMat);
    boardFrame.position.set(1.18, 1.66, -roomD / 2 + 0.2);
    boardFrame.castShadow = true;
    root.add(boardFrame);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.68, 1.18),
      stage >= 3
        ? new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(p.boardColor, isBaked), roughness: 0.82, metalness: 0.02 })
        : mkMat(p.boardColor),
    );
    boardFace.position.set(1.18, 1.66, -roomD / 2 + 0.248);
    root.add(boardFace);

    // Chalk ledge + sticks + felt eraser
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.055, 0.16), woodMat);
    ledge.position.set(1.18, 0.98, -roomD / 2 + 0.26);
    root.add(ledge);
    if (stage >= 3) {
      const eraser = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.07), mkMat('#383E46', { roughness: 0.95 }));
      eraser.position.set(1.65, 1.03, -roomD / 2 + 0.28);
      root.add(eraser);
      for (const [cx, col] of [[0.65, '#FFFFFF'], [0.78, '#FCE7F3'], [0.9, '#FEF08A']]) {
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), mkMat(col, { roughness: 0.95 }));
        stick.rotation.z = Math.PI / 2;
        stick.position.set(cx, 1.018, -roomD / 2 + 0.28);
        root.add(stick);
      }
    }

    // Twin tall oak bookshelves with cabinet doors, brass knobs & colorful book rows
    const rand = seededRand(8181);
    for (const bx of [-1.24, -0.52]) {
      const shelf = new THREE.Group();
      shelf.position.set(bx, 0.16, -roomD / 2 + 0.35);

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.9, 0.04), woodMat);
      back.position.set(0, 0.95, -0.18);
      shelf.add(back);
      for (const sx of [-0.32, 0.32]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.38), woodMat);
        side.position.set(sx, 0.95, 0);
        side.castShadow = true;
        shelf.add(side);
      }
      // Lower cabinet doors
      for (const dx of [-0.15, 0.15]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.03), seatMat);
        door.position.set(dx, 0.26, 0.18);
        shelf.add(door);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), mkMat('#D4AF37', { metalness: 0.85, roughness: 0.25 }));
        knob.position.set(dx > 0 ? 0.05 : -0.05, 0.3, 0.205);
        shelf.add(knob);
      }
      for (let sy = 0; sy < 5; sy++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.38), woodMat);
        plank.position.y = 0.04 + sy * 0.46;
        shelf.add(plank);
        if (stage >= 3 && p.showBooks && sy >= 1 && sy < 4) {
          for (let b = 0; b < 7; b++) {
            const bw = 0.042 + rand() * 0.025;
            const bh = 0.24 + rand() * 0.11;
            const bCol = ['#D97757', '#5B8CE0', '#EAB308', '#EFECE6', '#4CA986', '#9C7CC9', '#CB6D7E'][Math.floor(rand() * 7)];
            const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.23), mkMat(bCol, { roughness: 0.72 }));
            book.position.set(-0.24 + b * 0.078, 0.06 + sy * 0.46 + bh / 2, 0.02 + (rand() - 0.5) * 0.04);
            book.rotation.z = b === 6 ? -0.14 : (rand() - 0.5) * 0.05;
            shelf.add(book);
          }
        }
      }
      root.add(shelf);
    }

    // Teacher podium near front-right
    const podium = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.88, 0.58), woodMat);
    podium.position.set(1.94, 0.6, -roomD / 2 + 0.74);
    podium.castShadow = true;
    podium.receiveShadow = true;
    root.add(podium);
    if (stage >= 3 && aoMat) {
      const podAO = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.84), aoMat);
      podAO.rotation.x = -Math.PI / 2;
      podAO.position.set(1.94, 0.166, -roomD / 2 + 0.74);
      root.add(podAO);
    }

    // Ceiling-mounted angled bracketed dark glossy LCD TV matching the reference
    if (p.showTV) {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.38, 12), frameMat);
      mount.position.set(-1.32, roomH - 0.06, -roomD / 2 + 0.72);
      root.add(mount);

      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.14), frameMat);
      bracket.position.set(-1.32, roomH + 0.08, -roomD / 2 + 0.72);
      root.add(bracket);

      const tv = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.72, 0.075), mkMat('#262A34', { metalness: 0.78, roughness: 0.22 }));
      tv.position.set(-1.32, roomH - 0.44, -roomD / 2 + 0.76);
      tv.castShadow = true;
      root.add(tv);

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.14, 0.62),
        stage >= 3
          ? new THREE.MeshPhysicalMaterial({ color: '#333A4A', metalness: 0.82, roughness: 0.14, clearcoat: 0.9, clearcoatRoughness: 0.08 })
          : mkMat('#383E4C'),
      );
      screen.position.set(-1.32, roomH - 0.44, -roomD / 2 + 0.801);
      root.add(screen);
    }

    // 3x3 Student desks & chairs with baked contact AO decals and gentle organic jitter
    const rows = Math.max(1, Math.min(3, Math.round(p.deskRows || 3)));
    const cols = Math.max(1, Math.min(3, Math.round(p.deskCols || 3)));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = 300 + r * 17 + c * 31;
        const unit = makeDeskAndChair(woodMat, trimMat, metalMat, seatMat, aoMat, noteMat, bookMats, stage >= 3 && p.showBooks, isWire, stage, seed);
        unit.position.set(-1.46 + c * 1.5, 0.16, -0.58 + r * 1.28);
        unit.rotation.y = Math.PI + ((r + c) % 2 === 0 ? 0.035 : -0.025);
        root.add(unit);
      }
    }
  }

  // ── STAGE 3: Certificate, Potted Herbs, Pleated Sheer Curtains & Lamps ────
  if (stage >= 3) {
    // Framed diploma / certificate above chalkboard
    const certFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.045), seatMat);
    certFrame.position.set(1.18, 2.66, -roomD / 2 + 0.18);
    root.add(certFrame);
    const certInner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.38),
      new THREE.MeshBasicMaterial({ map: makeCertificateTexture() }),
    );
    certInner.position.set(1.18, 2.66, -roomD / 2 + 0.206);
    root.add(certInner);

    // Ceramic vases with wispy branching dried herbs atop bookshelves
    for (const [px, potCol] of [[-1.28, '#EFE6DC'], [-0.66, '#C27D60'], [-0.42, '#D7C4B0']]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.16, 12), mkMat(potCol, { roughness: 0.45 }));
      pot.position.set(px, 2.14, -roomD / 2 + 0.34);
      root.add(pot);
      for (let st = 0; st < 4; st++) {
        const stem = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.32 + (st % 2) * 0.08, 6), mkMat(st % 2 === 0 ? '#7E6448' : '#586E4A', { roughness: 0.9 }));
        stem.position.set(px + (st - 1.5) * 0.025, 2.34, -roomD / 2 + 0.34);
        stem.rotation.z = (st - 1.5) * 0.16;
        root.add(stem);
      }
    }

    // Soft pleated cream linen curtains beside rear window pillar
    const curtainMat = mkMat('#F3E6DA', { roughness: 0.88, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
    for (let fl = 0; fl < 5; fl++) {
      const pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 2.15, 8), curtainMat);
      pleat.position.set(-roomW / 2 + 0.24 + (fl % 2) * 0.028, 1.94, -roomD / 2 + 0.62 + fl * 0.072);
      root.add(pleat);
    }

    // Twin ceiling fluorescent fixture housings
    for (const lx of [-1.62, 0.92]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.045, 0.18), frameMat);
      housing.position.set(lx, roomH + 0.08, -roomD / 2 + 0.95);
      root.add(housing);
      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 0.035, 0.12),
        new THREE.MeshStandardMaterial({ color: '#FFFDF8', emissive: '#FFEFD6', emissiveIntensity: isBaked ? 0.65 : 0.25 }),
      );
      bulb.position.set(lx, roomH + 0.055, -roomD / 2 + 0.95);
      root.add(bulb);
    }
  }

  // ── STAGE 4: Baked Golden-Hour Volumetric God Rays, Dust Motes & Split-Tone ─
  if (stage >= 4) {
    const beamTex = makeSoftBeamTexture();
    const shaftMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: '#FFC98E',
      transparent: true,
      opacity: 0.42 * (p.sunIntensity ?? 1.0),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.55), shaftMat);
      shaft.position.set(-0.78, 1.48, -1.0 + i * 1.18);
      shaft.rotation.set(-0.22, 0.14, -0.46);
      root.add(shaft);
      animParts.sunShafts.push(shaft);
    }

    // Floating sunlit dust motes suspended in golden window beams
    const mCount = 56;
    const mPos = new Float32Array(mCount * 3);
    const mRand = seededRand(2026);
    for (let i = 0; i < mCount; i++) {
      mPos[i * 3] = -2.5 + mRand() * 4.5;
      mPos[i * 3 + 1] = 0.55 + mRand() * 2.1;
      mPos[i * 3 + 2] = -1.9 + mRand() * 3.6;
    }
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    const motes = new THREE.Points(
      mGeo,
      new THREE.PointsMaterial({ color: '#FFE4B8', size: 0.036, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    root.add(motes);
    animParts.motes = motes;

    // Warm golden sunset key light pouring from window + subtle cool lavender bounce shadow
    const sunPt = new THREE.PointLight('#FFA25A', 1.35 * (p.sunIntensity ?? 1.0), 11.0, 1.5);
    sunPt.position.set(-roomW / 2 + 1.05, 2.05, 0.95);
    root.add(sunPt);

    const bouncePt = new THREE.PointLight('#7A6CB8', 1.05, 9.0, 1.7);
    bouncePt.position.set(2.2, 1.9, 1.6);
    root.add(bouncePt);
  }

  return { group: root, animParts };
}
