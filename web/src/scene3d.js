import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildSparkleSmash } from './models/sparkle-smash.js';
import { buildClassroom } from './models/classroom.js';
import { buildNature } from './models/nature.js';

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawUIPanelCanvas(panel, themeMode = 'dark') {
  const canvas = document.createElement('canvas');
  const pxW = 896;
  const pxH = Math.max(360, Math.round((panel.height / Math.max(panel.width, 0.4)) * pxW));
  canvas.width = pxW;
  canvas.height = pxH;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, pxW, pxH);
  const pad = Math.max(18, Math.min(64, (panel.padding || 20) * 1.8));
  const rad = Math.max(0, Math.min(72, (panel.borderRadius ?? 16) * 2.2));
  const accent = panel.accentColor || '#38BDF8';
  const surface = panel.surfaceColor || (themeMode === 'light' ? '#FAF9F6' : '#11161F');
  const textCol = panel.textColor || (themeMode === 'light' ? '#181C23' : '#EEF1F5');
  const mutedCol = themeMode === 'light' ? 'rgba(24,28,35,0.78)' : 'rgba(226,232,240,0.72)';
  const hairline = themeMode === 'light' ? 'rgba(24,28,35,0.18)' : 'rgba(255,255,255,0.13)';
  const cardFill = themeMode === 'light' ? 'rgba(24,28,35,0.065)' : 'rgba(255,255,255,0.055)';

  // Outer card background
  roundRectPath(ctx, 10, 10, pxW - 20, pxH - 20, rad);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hairline;
  ctx.stroke();

  // Subtle top accent hairline bar
  ctx.save();
  roundRectPath(ctx, 10, 10, pxW - 20, pxH - 20, rad);
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, pxW, 18);
  ctx.restore();

  // Badge pill
  const badgeText = String(panel.badge || 'LIVE').toUpperCase();
  ctx.font = '600 22px "JetBrains Mono", monospace';
  const bMetrics = ctx.measureText(badgeText);
  const bw = bMetrics.width + 36;
  const bh = 42;
  const bx = pxW - pad - bw;
  const by = pad + 18;
  roundRectPath(ctx, bx, by, bw, bh, 21);
  ctx.fillStyle = `${accent}26`;
  ctx.fill();
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, bx + 18, by + bh / 2 + 1);

  // Component tag
  ctx.font = '500 21px "JetBrains Mono", monospace';
  ctx.fillStyle = mutedCol;
  ctx.textBaseline = 'top';
  ctx.fillText(`<${panel.component || 'UIPanel'} />`, pad + 10, pad + 26);

  // Title
  ctx.font = '700 54px "Space Grotesk", "Inter", sans-serif';
  ctx.fillStyle = textCol;
  const titleY = pad + 78;
  ctx.fillText(String(panel.title || 'UI Panel').slice(0, 28), pad + 10, titleY);

  // Subtitle
  ctx.font = '400 28px "Inter", sans-serif';
  ctx.fillStyle = mutedCol;
  ctx.fillText(String(panel.subtitle || '').slice(0, 48), pad + 10, titleY + 68);

  // Hairline divider
  const metrics = Array.isArray(panel.metrics) ? panel.metrics.slice(0, 3) : [];
  if (metrics.length > 0 && pxH > 330) {
    const divY = pxH - pad - 134;
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad + 10, divY);
    ctx.lineTo(pxW - pad - 10, divY);
    ctx.stroke();

    const gap = 20;
    const availW = pxW - (pad + 10) * 2 - gap * (metrics.length - 1);
    const cellW = availW / metrics.length;
    const cellY = divY + 22;
    const cellH = Math.max(82, pxH - cellY - pad - 10);

    metrics.forEach((m, i) => {
      const cx = pad + 10 + i * (cellW + gap);
      roundRectPath(ctx, cx, cellY, cellW, cellH, Math.max(10, rad * 0.45));
      ctx.fillStyle = cardFill;
      ctx.fill();
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '500 20px "JetBrains Mono", monospace';
      ctx.fillStyle = mutedCol;
      ctx.textBaseline = 'top';
      ctx.fillText(String(m.label || '').toUpperCase().slice(0, 12), cx + 22, cellY + 18);

      ctx.font = '700 36px "Space Grotesk", "Inter", sans-serif';
      ctx.fillStyle = i === 0 ? accent : textCol;
      ctx.fillText(String(m.value || '').slice(0, 12), cx + 22, cellY + 46);
    });
  }

  return canvas;
}

export class GodsEyeScene3D {
  constructor(canvas, overlayEl, callbacks = {}) {
    this.canvas = canvas;
    this.overlayEl = overlayEl;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0D1015');
    this.scene.fog = new THREE.FogExp2('#0D1015', 0.022);

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 140);
    this.camera.position.set(0.25, 4.9, 13.4);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Procedural studio reflection environment
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      pmrem.dispose();
    } catch {
      // Software WebGL fallback without PMREM
    }

    // Lighting rig
    this.ambientLight = new THREE.AmbientLight('#9FB0C8', 0.45);
    this.hemiLight = new THREE.HemisphereLight('#DCE8F7', '#1B2029', 0.52);
    this.keyLight = new THREE.DirectionalLight('#FFF5E8', 2.1);
    this.keyLight.position.set(6.5, 9.5, 6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 30;
    const sc = 8;
    this.keyLight.shadow.camera.left = -sc;
    this.keyLight.shadow.camera.right = sc;
    this.keyLight.shadow.camera.top = sc;
    this.keyLight.shadow.camera.bottom = -sc;
    this.keyLight.shadow.bias = -0.0012;
    this.keyLight.shadow.normalBias = 0.065;

    this.rimLight = new THREE.DirectionalLight('#6EB5FF', 0.85);
    this.rimLight.position.set(-7, 5, -6);

    this.fillLight = new THREE.DirectionalLight('#F4A261', 0.28);
    this.fillLight.position.set(5, 2.5, -5);

    this.scene.add(this.ambientLight, this.hemiLight, this.keyLight, this.rimLight, this.fillLight);

    // Architectural studio floor
    this.floorGroup = new THREE.Group();
    this.floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(28, 64),
      new THREE.MeshStandardMaterial({ color: '#141921', roughness: 0.72, metalness: 0.12 }),
    );
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -0.22;
    this.floorMesh.receiveShadow = true;
    this.floorGroup.add(this.floorMesh);

    this.gridHelper = new THREE.GridHelper(28, 28, '#2C3748', '#1F2633');
    this.gridHelper.position.y = -0.215;
    this.gridHelper.material.opacity = 0.52;
    this.gridHelper.material.transparent = true;
    this.floorGroup.add(this.gridHelper);

    // Subtle concentric drafting rings
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.1, side: THREE.DoubleSide });
    this.stageRing = new THREE.Mesh(new THREE.RingGeometry(5.48, 5.53, 96), this.ringMat);
    this.stageRing.rotation.x = -Math.PI / 2;
    this.stageRing.position.y = -0.2;
    this.floorGroup.add(this.stageRing);
    this.scene.add(this.floorGroup);

    // Controls
    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.06;
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.minDistance = 2.0;
    this.orbit.maxDistance = 26;
    this.orbit.target.set(0, 1.25, 0.2);

    this.transformControls = new TransformControls(this.camera, this.canvas);
    this.transformControls.setSize(0.75);
    this.transformControls.addEventListener('dragging-changed', (ev) => {
      this.orbit.enabled = !ev.value;
      if (!ev.value) {
        this._commitTransformChange();
      }
    });
    this.transformControls.addEventListener('change', () => {
      if (this.transformControls.dragging) {
        this._updateOverlays();
      }
    });
    const gizmoHelper = typeof this.transformControls.getHelper === 'function'
      ? this.transformControls.getHelper()
      : this.transformControls;
    this.scene.add(gizmoHelper);

    // Selection wireframe ring indicator
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.74, 48),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // Collections
    this.objectGroups = new Map(); // id -> { group, data, animParts, signature, baseY }
    this.panelGroups = new Map(); // id -> { group, data, signature, mesh, material }
    this.glbCache = new Map(); // id -> THREE.Object3D
    this.activeBeams = []; // { mesh, pulse, ring, curve, startedAt, durationMs }
    this.labelEls = new Map(); // id -> HTMLElement
    this.pinEls = new Map(); // id -> HTMLElement
    this.stackGuides = new THREE.Group();
    this.scene.add(this.stackGuides);

    // Forma-inspired Site Context, Solar Path Arc & Bounds Diagnostics
    this.siteContextGroup = new THREE.Group();
    this.scene.add(this.siteContextGroup);
    this.sunArcGroup = new THREE.Group();
    this.scene.add(this.sunArcGroup);
    this.boundsGroup = new THREE.Group();
    this.scene.add(this.boundsGroup);
    this._currentSiteContext = null;

    // Interaction state
    this.toolMode = 'select';
    this.currentState = null;
    this.themeMode = 'dark';
    this.cameraLerp = null;
    this.pointerDownPos = { x: 0, y: 0 };
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.rafId = null;

    this._bindEvents();
    this._animate();
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', this._onResize);

    this.orbit.addEventListener('start', () => {
      this.cameraLerp = null;
    });

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this._onPointerUp = (e) => {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > 5 || e.button !== 0) return;
      this._handleClick(e);
    };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  _getIntersectables() {
    const list = [];
    for (const entry of this.objectGroups.values()) {
      if (entry.group.visible) list.push(entry.group);
    }
    for (const entry of this.panelGroups.values()) {
      if (entry.group.visible) list.push(entry.group);
    }
    return list;
  }

  _findNodeMeta(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData?.nodeId) {
        return { id: cur.userData.nodeId, kind: cur.userData.nodeKind || 'object' };
      }
      cur = cur.parent;
    }
    return null;
  }

  _handleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this._getIntersectables(), true);
    if (this.toolMode === 'annotate' || e.altKey) {
      if (hits.length > 0) {
        const hit = hits[0];
        const meta = this._findNodeMeta(hit.object);
        this.callbacks.onRequestPin?.({
          targetId: meta?.id || null,
          position: [
            Number(hit.point.x.toFixed(2)),
            Number(hit.point.y.toFixed(2)),
            Number(hit.point.z.toFixed(2)),
          ],
          screenX: e.clientX,
          screenY: e.clientY,
        });
      }
      return;
    }

    if (hits.length > 0) {
      const meta = this._findNodeMeta(hits[0].object);
      if (meta) {
        this.callbacks.onSelect?.(meta.id, meta.kind);
      }
    } else {
      this.callbacks.onSelect?.(null, 'object');
    }
  }

  _commitTransformChange() {
    const attached = this.transformControls.object;
    if (!attached || !attached.userData?.nodeId) return;
    const id = attached.userData.nodeId;
    const kind = attached.userData.nodeKind;
    const round3 = (n) => Number(n.toFixed(3));
    const position = [round3(attached.position.x), round3(attached.position.y), round3(attached.position.z)];
    const rotation = [round3(attached.rotation.x), round3(attached.rotation.y), round3(attached.rotation.z)];
    const scale = [round3(attached.scale.x), round3(attached.scale.y), round3(attached.scale.z)];
    if (kind === 'ui') {
      this.callbacks.onTransform?.(id, 'ui', { position, rotation });
    } else {
      this.callbacks.onTransform?.(id, 'object', { position, rotation, scale });
    }
  }

  setToolMode(mode) {
    this.toolMode = mode;
    if (mode === 'translate' || mode === 'rotate' || mode === 'scale') {
      this.transformControls.setMode(mode);
      this._syncSelectionAttachment();
    } else {
      this.transformControls.detach();
    }
    this.canvas.style.cursor = mode === 'annotate' ? 'crosshair' : 'grab';
  }

  _syncSelectionAttachment() {
    const sel = this.currentState?.selection;
    if (!sel?.selectedId) {
      this.transformControls.detach();
      this.selectionRing.visible = false;
      return;
    }
    const targetEntry = sel.selectedKind === 'ui'
      ? this.panelGroups.get(sel.selectedId)
      : this.objectGroups.get(sel.selectedId);

    if (!targetEntry) {
      this.transformControls.detach();
      this.selectionRing.visible = false;
      return;
    }

    if (this.toolMode === 'translate' || this.toolMode === 'rotate' || this.toolMode === 'scale') {
      if (this.toolMode === 'scale' && sel.selectedKind === 'ui') {
        this.transformControls.setMode('translate');
      } else {
        this.transformControls.setMode(this.toolMode);
      }
      this.transformControls.attach(targetEntry.group);
    } else {
      this.transformControls.detach();
    }
  }

  _buildObjectGeometry(data) {
    const group = new THREE.Group();
    const animParts = {};
    const mainColor = new THREE.Color(data.color || '#94A3B8');
    const emissiveColor = new THREE.Color(data.emissive || '#000000');
    const isTransparent = (data.opacity ?? 1) < 0.99;

    const primaryMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      metalness: data.metalness ?? 0.6,
      roughness: data.roughness ?? 0.25,
      emissive: emissiveColor,
      emissiveIntensity: data.emissiveIntensity ?? 0,
      transparent: isTransparent,
      opacity: data.opacity ?? 1,
      wireframe: Boolean(data.wireframe),
    });

    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#1E242E',
      metalness: 0.85,
      roughness: 0.28,
    });

    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      emissive: mainColor,
      emissiveIntensity: Math.max(0.55, data.emissiveIntensity ?? 0.4),
      metalness: 0.35,
      roughness: 0.2,
    });

    // If user dropped a custom .glb/.gltf model mapped to this id
    if (data.kind === 'glb' && this.glbCache.has(data.id)) {
      const cloned = this.glbCache.get(data.id).clone(true);
      cloned.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      group.add(cloned);
      return { group, animParts };
    }

    switch (data.geometry) {
      case 'sentinel': {
        // Claude Code 3D Avatar: architectural octahedron sentinel + orbiting prism shards + visor halo
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), accentGlowMat);
        core.castShadow = true;
        group.add(core);
        animParts.core = core;

        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.042, 16, 48), darkMetalMat);
        collar.rotation.x = Math.PI / 2;
        collar.castShadow = true;
        group.add(collar);
        animParts.ringA = collar;

        const visor = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 12, 48), primaryMat);
        visor.position.y = 0.56;
        visor.rotation.x = Math.PI / 2;
        group.add(visor);
        animParts.visor = visor;

        const shardOrbit = new THREE.Group();
        const shardGeo = new THREE.BoxGeometry(0.14, 0.44, 0.14);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? primaryMat : darkMetalMat);
          shard.position.set(Math.cos(a) * 0.78, Math.sin(a * 2) * 0.1, Math.sin(a) * 0.78);
          shard.rotation.set(0.32, -a, 0.25);
          shard.castShadow = true;
          shardOrbit.add(shard);
        }
        group.add(shardOrbit);
        animParts.orbitA = shardOrbit;
        break;
      }

      case 'gyro': {
        // Antigravity 3D Avatar: inverted levitation core + counter-rotating metallic gimbals + rising motes
        const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.62, 6), accentGlowMat);
        topCone.position.y = 0.22;
        topCone.castShadow = true;
        const botCone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.78, 6), darkMetalMat);
        botCone.rotation.x = Math.PI;
        botCone.position.y = -0.34;
        botCone.castShadow = true;
        const coreWrap = new THREE.Group();
        coreWrap.add(topCone, botCone);
        group.add(coreWrap);
        animParts.core = coreWrap;

        const gimbal1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.036, 16, 64), primaryMat);
        gimbal1.castShadow = true;
        group.add(gimbal1);
        animParts.ringA = gimbal1;

        const gimbal2 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.024, 14, 64), darkMetalMat);
        gimbal2.rotation.y = Math.PI / 2;
        gimbal2.castShadow = true;
        group.add(gimbal2);
        animParts.ringB = gimbal2;

        // Rising anti-gravity particle field
        const moteCount = 36;
        const positions = new Float32Array(moteCount * 3);
        for (let i = 0; i < moteCount; i++) {
          const r = 0.35 + Math.random() * 0.68;
          const a = Math.random() * Math.PI * 2;
          positions[i * 3] = Math.cos(a) * r;
          positions[i * 3 + 1] = -0.75 + Math.random() * 1.5;
          positions[i * 3 + 2] = Math.sin(a) * r;
        }
        const moteGeo = new THREE.BufferGeometry();
        moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const motes = new THREE.Points(
          moteGeo,
          new THREE.PointsMaterial({ color: mainColor, size: 0.055, transparent: true, opacity: 0.8 }),
        );
        group.add(motes);
        animParts.motes = motes;
        break;
      }

      case 'monolith': {
        // Codex 3D Avatar: precision lattice monolith + orbiting data cubes + sweeping scan ring
        const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.06, 0.56), darkMetalMat);
        outerFrame.castShadow = true;
        group.add(outerFrame);

        const lattice = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 1.18, 0.68),
          new THREE.MeshBasicMaterial({ color: mainColor, wireframe: true, transparent: true, opacity: 0.45 }),
        );
        group.add(lattice);
        animParts.core = lattice;

        const scanRing = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.045, 0.86),
          accentGlowMat,
        );
        group.add(scanRing);
        animParts.scanRing = scanRing;

        const cubeOrbit = new THREE.Group();
        const cubeGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const cube = new THREE.Mesh(cubeGeo, i % 2 === 0 ? accentGlowMat : primaryMat);
          cube.position.set(Math.cos(a) * 0.82, ((i % 3) - 1) * 0.28, Math.sin(a) * 0.82);
          cube.castShadow = true;
          cubeOrbit.add(cube);
        }
        group.add(cubeOrbit);
        animParts.orbitA = cubeOrbit;
        break;
      }

      case 'beacon': {
        const pylon = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), primaryMat);
        pylon.scale.set(0.72, 1.38, 0.72);
        pylon.castShadow = true;
        group.add(pylon);
        animParts.core = pylon;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.03, 12, 48), accentGlowMat);
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
        animParts.ringA = ring;
        break;
      }

      case 'pedestal': {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.92, 0.82, 32), primaryMat);
        base.castShadow = true;
        base.receiveShadow = true;
        group.add(base);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.08, 32), darkMetalMat);
        cap.position.y = 0.44;
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);

        const glow = new THREE.Mesh(
          new THREE.TorusGeometry(0.74, 0.024, 12, 48),
          new THREE.MeshBasicMaterial({ color: data.emissive || '#38BDF8', transparent: true, opacity: 0.75 }),
        );
        glow.rotation.x = Math.PI / 2;
        glow.position.y = 0.49;
        group.add(glow);
        break;
      }

      case 'box': {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'sphere': {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 32), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'torusKnot': {
        const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(0.68, 0.22, 128, 24), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'cylinder': {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.03, 1, 64), primaryMat);
        mesh.castShadow = data.id !== 'stage-plinth';
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'icosahedron': {
        const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68, 0), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'dodecahedron': {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.66, 0), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'torus': {
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.2, 24, 64), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'cone': {
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.25, 32), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'capsule': {
        const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.78, 12, 28), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'arch': {
        const s = new THREE.Shape();
        s.moveTo(-0.78, -0.6);
        s.lineTo(-0.78, 0.2);
        s.absarc(0, 0.2, 0.78, Math.PI, 0, true);
        s.lineTo(0.78, -0.6);
        s.lineTo(0.42, -0.6);
        s.lineTo(0.42, 0.2);
        s.absarc(0, 0.2, 0.42, 0, Math.PI, false);
        s.lineTo(-0.42, -0.6);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
        geo.translate(0, 0, -0.23);
        const mesh = new THREE.Mesh(geo, primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'latheVase': {
        const pts = [];
        for (let i = 0; i <= 20; i++) {
          const t = i / 20;
          pts.push(new THREE.Vector2(0.18 + Math.sin(t * Math.PI * 1.15) * 0.28 + (1 - t) * 0.14, (t - 0.5) * 1.25));
        }
        const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
      case 'massingBlock': {
        const h = 1.6;
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 0.85), primaryMat);
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);
        // Forma-style floor plate datum lines
        const plateMat = new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.28 });
        for (let i = 1; i < 6; i++) {
          const y = -h / 2 + (i / 6) * h;
          const pts = [
            new THREE.Vector3(-0.56, y, -0.43),
            new THREE.Vector3(0.56, y, -0.43),
            new THREE.Vector3(0.56, y, 0.43),
            new THREE.Vector3(-0.56, y, 0.43),
            new THREE.Vector3(-0.56, y, -0.43),
          ];
          group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), plateMat));
        }
        break;
      }
      case 'plane': {
        const geo = new THREE.PlaneGeometry(2.2, 2.2, 16, 16);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, primaryMat);
        mesh.receiveShadow = true;
        mesh.material.side = THREE.DoubleSide;
        group.add(mesh);
        break;
      }
      case 'sparkleSmash': {
        const built = buildSparkleSmash(data);
        this._applyRenderModeOverride(built.group, data);
        return built;
      }
      case 'classroom': {
        const built = buildClassroom(data);
        this._applyRenderModeOverride(built.group, data);
        return built;
      }
      case 'nature': {
        const built = buildNature(data);
        this._applyRenderModeOverride(built.group, data);
        return built;
      }
      case 'octahedron':
      default: {
        const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), primaryMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        break;
      }
    }

    // Apply Blender-inspired non-destructive modifier stack
    this._applyModifiers(group, data);
    // Apply diagnostic render mode override (clay, wireframe, normals)
    this._applyRenderModeOverride(group, data);

    // Subtle glowing base halo ring for agent avatars
    if (data.kind === 'agent') {
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.84, 0.9, 48),
        new THREE.MeshBasicMaterial({ color: mainColor, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = -0.82;
      group.add(aura);
      animParts.aura = aura;
    }

    return { group, animParts };
  }

  _applyModifiers(group, data) {
    const mods = data.modifiers || {};
    const hasDeform = (mods.displaceAmp || 0) > 0 || Math.abs(mods.twistAngle || 0) > 0.001 || mods.flatShading || mods.wireframeCage;
    if (hasDeform) {
      const cages = [];
      group.traverse((child) => {
        if (!child.isMesh || !child.geometry) return;
        if ((mods.displaceAmp || 0) > 0 || Math.abs(mods.twistAngle || 0) > 0.001) {
          child.geometry = child.geometry.clone();
          const pos = child.geometry.attributes.position;
          if (pos) {
            const amp = mods.displaceAmp || 0;
            const twist = mods.twistAngle || 0;
            for (let i = 0; i < pos.count; i++) {
              let x = pos.getX(i);
              let y = pos.getY(i);
              let z = pos.getZ(i);
              if (amp > 0) {
                const n = Math.sin(x * 7.3 + y * 5.1) * Math.cos(z * 6.7 + y * 3.9);
                x += n * amp * 0.4;
                y += n * amp * 0.35;
                z += n * amp * 0.4;
              }
              if (twist !== 0) {
                const a = y * twist;
                const c = Math.cos(a);
                const s = Math.sin(a);
                const nx = x * c - z * s;
                const nz = x * s + z * c;
                x = nx;
                z = nz;
              }
              pos.setXYZ(i, x, y, z);
            }
            pos.needsUpdate = true;
            child.geometry.computeVertexNormals();
          }
        }
        if (mods.flatShading && child.material && 'flatShading' in child.material) {
          child.material.flatShading = true;
          child.material.needsUpdate = true;
        }
        if (mods.wireframeCage) {
          const cage = new THREE.Mesh(
            child.geometry,
            new THREE.MeshBasicMaterial({ color: '#FFFFFF', wireframe: true, transparent: true, opacity: 0.28 }),
          );
          cage.scale.setScalar(1.012);
          cage.position.copy(child.position);
          cage.rotation.copy(child.rotation);
          cages.push({ parent: child.parent, cage });
        }
      });
      for (const item of cages) item.parent?.add(item.cage);
    }

    // Non-destructive Mirror X / Y / Z
    const mirrors = [];
    if (mods.mirrorX) mirrors.push([-1, 1, 1, 1.35, 0, 0]);
    if (mods.mirrorY) mirrors.push([1, -1, 1, 0, 1.35, 0]);
    if (mods.mirrorZ) mirrors.push([1, 1, -1, 0, 0, 1.35]);
    if (mirrors.length > 0 && group.children.length > 0) {
      const sourceKids = group.children.map((c) => c.clone(true));
      for (const [sx, sy, sz, ox, oy, oz] of mirrors) {
        const mWrap = new THREE.Group();
        mWrap.scale.set(sx, sy, sz);
        mWrap.position.set(ox, oy, oz);
        sourceKids.forEach((k) => mWrap.add(k.clone(true)));
        group.add(mWrap);
      }
    }

    // Non-destructive Linear or Radial Array
    const count = Math.min(12, Math.max(1, Math.round(mods.arrayCount || 1)));
    if (mods.arrayMode && mods.arrayMode !== 'none' && count > 1 && group.children.length > 0) {
      const baseKids = group.children.map((c) => c.clone(true));
      const rad = mods.arrayRadius ?? 1.8;
      for (let i = 1; i < count; i++) {
        const copy = new THREE.Group();
        if (mods.arrayMode === 'radial') {
          const a = (i / count) * Math.PI * 2;
          copy.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
          copy.rotation.y = -a;
        } else {
          copy.position.set(i * (rad * 0.85), 0, 0);
        }
        baseKids.forEach((k) => copy.add(k.clone(true)));
        group.add(copy);
      }
    }
  }

  _applyRenderModeOverride(group, data) {
    const mode = this.currentState?.environment?.renderMode || 'lit';
    if (mode === 'lit' || mode === 'bounds' || data.id === 'stage-plinth') return;
    group.traverse((child) => {
      if (!child.isMesh) return;
      if (mode === 'clay') {
        child.material = new THREE.MeshStandardMaterial({ color: '#B9B5AE', roughness: 0.88, metalness: 0.04 });
      } else if (mode === 'wireframe') {
        child.material = new THREE.MeshBasicMaterial({
          color: this.themeMode === 'light' ? '#1E293B' : '#38BDF8',
          wireframe: true,
          transparent: true,
          opacity: 0.72,
        });
      } else if (mode === 'normals') {
        child.material = new THREE.MeshNormalMaterial({ flatShading: Boolean(data.modifiers?.flatShading) });
      }
    });
  }

  _syncFormaEnvironment(env) {
    // Sun path time-of-day solar study (5:00 – 20:00)
    const tod = env.timeOfDay ?? 13.5;
    const norm = Math.max(0, Math.min(1, (tod - 5) / 15));
    const elevAngle = Math.sin(norm * Math.PI) * (Math.PI * 0.44) + 0.14;
    const azimAngle = (norm - 0.5) * Math.PI * 1.15 + ((env.keyLightAngle ?? 42) - 42) * (Math.PI / 180);
    const sunDist = 14;
    const sx = Math.sin(azimAngle) * Math.cos(elevAngle) * sunDist;
    const sy = Math.sin(elevAngle) * sunDist;
    const sz = Math.cos(azimAngle) * Math.cos(elevAngle) * sunDist;
    this.keyLight.position.set(sx, sy, sz);

    // Subtle warm golden hour tint near sunrise/sunset
    const warmness = Math.pow(1 - Math.sin(norm * Math.PI), 2);
    const sunCol = new THREE.Color('#FFF7EC').lerp(new THREE.Color('#FFAA6B'), warmness * 0.82);
    this.keyLight.color.copy(sunCol);
    this.sunMetrics = {
      timeOfDay: tod,
      elevationDeg: Math.round((elevAngle * 180) / Math.PI),
      azimuthDeg: Math.round(((azimAngle * 180) / Math.PI + 360) % 360),
    };

    // Draw optional dashed Solar Path Arc + glowing Sun orb
    while (this.sunArcGroup.children.length > 0) {
      const c = this.sunArcGroup.children.pop();
      c.geometry?.dispose();
      c.material?.dispose();
    }
    if (env.showSunArc) {
      const arcPts = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const ea = Math.sin(u * Math.PI) * (Math.PI * 0.44) + 0.14;
        const az = (u - 0.5) * Math.PI * 1.15 + ((env.keyLightAngle ?? 42) - 42) * (Math.PI / 180);
        arcPts.push(new THREE.Vector3(Math.sin(az) * Math.cos(ea) * 10, Math.sin(ea) * 10, Math.cos(az) * Math.cos(ea) * 10));
      }
      const arcLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(arcPts),
        new THREE.LineDashedMaterial({ color: '#F59E0B', transparent: true, opacity: 0.55, dashSize: 0.3, gapSize: 0.18 }),
      );
      arcLine.computeLineDistances();
      this.sunArcGroup.add(arcLine);

      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 16, 16),
        new THREE.MeshBasicMaterial({ color: sunCol }),
      );
      sunOrb.position.set(sx * (10 / sunDist), sy * (10 / sunDist), sz * (10 / sunDist));
      this.sunArcGroup.add(sunOrb);
    }

    // Forma Site Context ('studio' | 'urban' | 'compass')
    const ctxKey = `${env.siteContext || 'studio'}-${this.themeMode}`;
    if (this._currentSiteContext !== ctxKey) {
      this._currentSiteContext = ctxKey;
      while (this.siteContextGroup.children.length > 0) {
        const c = this.siteContextGroup.children.pop();
        c.geometry?.dispose();
        c.material?.dispose();
      }
      if (env.siteContext === 'urban') {
        const bMat = new THREE.MeshStandardMaterial({
          color: this.themeMode === 'light' ? '#D5D1C8' : '#1E2530',
          roughness: 0.9,
          metalness: 0.05,
          transparent: true,
          opacity: 0.58,
        });
        const blocks = [
          [-9.5, 1.4, -7.5, 3.2, 2.8, 3.0],
          [-5.2, 2.1, -9.8, 2.8, 4.2, 2.8],
          [0.8, 1.8, -10.5, 4.5, 3.6, 2.6],
          [6.5, 2.5, -8.8, 3.0, 5.0, 3.2],
          [10.2, 1.3, -4.0, 2.8, 2.6, 4.2],
          [-10.4, 1.1, -1.8, 2.6, 2.2, 3.8],
          [9.8, 1.7, 3.2, 3.4, 3.4, 2.8],
          [-9.0, 1.0, 5.2, 3.0, 2.0, 2.8],
        ];
        for (const [bx, by, bz, bw, bh, bd] of blocks) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
          m.position.set(bx, by - 0.22, bz);
          m.receiveShadow = true;
          this.siteContextGroup.add(m);
        }
      } else if (env.siteContext === 'compass') {
        const tickMat = new THREE.MeshBasicMaterial({ color: this.themeMode === 'light' ? '#0F62FE' : '#38BDF8', transparent: true, opacity: 0.5 });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(i === 0 ? 0.14 : 0.08, 0.02, i === 0 ? 1.4 : 0.8), tickMat);
          bar.position.set(Math.sin(a) * 6.3, -0.19, Math.cos(a) * 6.3);
          bar.rotation.y = a;
          this.siteContextGroup.add(bar);
        }
      }
    }
  }

  _syncBoundsHelpers() {
    while (this.boundsGroup.children.length > 0) {
      const c = this.boundsGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    if (this.currentState?.environment?.renderMode !== 'bounds') return;
    for (const [id, entry] of this.objectGroups.entries()) {
      if (!entry.group.visible || id === 'stage-plinth') continue;
      const box = new THREE.Box3().setFromObject(entry.group);
      if (box.isEmpty()) continue;
      this.boundsGroup.add(new THREE.Box3Helper(box, new THREE.Color('#38BDF8')));
    }
  }

  getAnalytics() {
    let triangles = 0;
    let meshes = 0;
    let footprintArea = 0;
    let volume = 0;
    let maxHeight = 0;
    let selectedBounds = null;
    const selId = this.currentState?.selection?.selectedId;

    for (const [id, entry] of this.objectGroups.entries()) {
      if (!entry.group.visible || id === 'stage-plinth') continue;
      entry.group.traverse((c) => {
        if (!c.isMesh || !c.geometry) return;
        meshes += 1;
        const count = c.geometry.index ? c.geometry.index.count / 3 : (c.geometry.attributes.position?.count || 0) / 3;
        triangles += Math.round(count);
      });
      const box = new THREE.Box3().setFromObject(entry.group);
      if (!box.isEmpty()) {
        const size = new THREE.Vector3();
        box.getSize(size);
        if (entry.data.kind !== 'agent' && entry.data.kind !== 'prop') {
          footprintArea += size.x * size.z;
          volume += size.x * size.y * size.z;
          maxHeight = Math.max(maxHeight, box.max.y);
        }
        if (id === selId) {
          selectedBounds = {
            w: Number(size.x.toFixed(2)),
            h: Number(size.y.toFixed(2)),
            d: Number(size.z.toFixed(2)),
          };
        }
      }
    }
    return {
      triangles,
      meshes,
      footprintArea: Number(footprintArea.toFixed(2)),
      volume: Number(volume.toFixed(2)),
      maxHeight: Number(Math.max(0, maxHeight).toFixed(2)),
      budgetStatus: triangles < 35000 ? 'Lightweight' : triangles < 100000 ? 'Moderate' : 'Heavy',
      selectedBounds,
      sun: this.sunMetrics || { timeOfDay: 13.5, elevationDeg: 58, azimuthDeg: 185 },
    };
  }

  _buildUIPanelGroup(panel) {
    const group = new THREE.Group();
    const canvas = drawUIPanelCanvas(panel, this.themeMode);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const frontMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      toneMapped: false,
      opacity: panel.opacity ?? 0.96,
    });
    const frontMesh = new THREE.Mesh(new THREE.PlaneGeometry(panel.width, panel.height), frontMat);
    frontMesh.position.z = 0.018;
    group.add(frontMesh);

    const backingMat = new THREE.MeshStandardMaterial({
      color: this.themeMode === 'light' ? '#D6D3CB' : '#181E27',
      metalness: 0.65,
      roughness: 0.35,
      transparent: true,
      opacity: Math.min(0.95, (panel.opacity ?? 0.94) * 0.92),
    });
    const backing = new THREE.Mesh(new THREE.BoxGeometry(panel.width * 0.99, panel.height * 0.985, 0.026), backingMat);
    backing.castShadow = true;
    backing.receiveShadow = true;
    group.add(backing);

    return { group, texture, frontMat, backingMat };
  }

  syncState(state) {
    this.currentState = state;
    const env = state.environment || {};
    this.themeMode = state.theme === 'daylight' ? 'light' : 'dark';

    // Update scene sky, fog, lights & floor
    this.scene.background = new THREE.Color(env.background || '#0D1015');
    this.scene.fog = new THREE.FogExp2(env.fogColor || env.background || '#0D1015', env.fogDensity ?? 0.022);
    this.renderer.toneMappingExposure = env.exposure ?? 1.08;

    this.ambientLight.intensity = env.ambientIntensity ?? 0.45;
    this.keyLight.intensity = env.keyLightIntensity ?? 2.1;
    this.rimLight.intensity = env.rimLightIntensity ?? 0.85;
    this._syncFormaEnvironment(env);

    this.floorMesh.material.color.set(env.floorColor || '#141921');
    this.floorMesh.visible = env.floorStyle !== 'none';
    this.gridHelper.visible = env.floorStyle === 'grid' || env.siteContext === 'compass';
    this.stageRing.visible = env.floorStyle !== 'none';
    if (env.floorStyle === 'reflective') {
      this.floorMesh.material.roughness = 0.22;
      this.floorMesh.material.metalness = 0.72;
    } else {
      this.floorMesh.material.roughness = this.themeMode === 'light' ? 0.86 : 0.72;
      this.floorMesh.material.metalness = this.themeMode === 'light' ? 0.04 : 0.12;
    }
    this.gridHelper.material.color?.set?.(this.themeMode === 'light' ? '#BEB9AE' : state.theme === 'blueprint' ? '#254C75' : '#252E3D');
    this.ringMat.color.set(state.theme === 'amber' ? '#F59E0B' : this.themeMode === 'light' ? '#0F62FE' : '#38BDF8');

    this.orbit.autoRotate = Boolean(env.autoOrbit);
    this.orbit.autoRotateSpeed = 0.9;

    // Sync 3D objects
    const seenObjects = new Set();
    for (const data of state.objects || []) {
      seenObjects.add(data.id);
      const sig = JSON.stringify([
        data.geometry, data.kind, data.color, data.metalness, data.roughness,
        data.emissive, data.emissiveIntensity, data.opacity, data.wireframe,
        data.modifiers || null, data.materialPreset || null, data.metadata?.params || null,
        env.renderMode || 'lit', this.glbCache.has(data.id),
      ]);
      let entry = this.objectGroups.get(data.id);
      if (!entry || entry.signature !== sig) {
        if (entry) {
          this.scene.remove(entry.group);
          this._disposeGroup(entry.group);
        }
        const built = this._buildObjectGeometry(data);
        built.group.userData = { nodeId: data.id, nodeKind: 'object' };
        this.scene.add(built.group);
        entry = {
          group: built.group,
          animParts: built.animParts,
          data,
          signature: sig,
          baseY: data.position[1],
        };
        this.objectGroups.set(data.id, entry);
      } else {
        entry.data = data;
        entry.baseY = data.position[1];
      }

      if (!(this.transformControls.dragging && this.transformControls.object === entry.group)) {
        entry.group.position.set(data.position[0], data.position[1], data.position[2]);
        entry.group.rotation.set(data.rotation[0], data.rotation[1], data.rotation[2]);
        entry.group.scale.set(data.scale[0], data.scale[1], data.scale[2]);
      }
      entry.group.visible = data.visible !== false;
    }

    for (const [id, entry] of this.objectGroups.entries()) {
      if (!seenObjects.has(id)) {
        if (this.transformControls.object === entry.group) this.transformControls.detach();
        this.scene.remove(entry.group);
        this._disposeGroup(entry.group);
        this.objectGroups.delete(id);
      }
    }

    // Sync UI spatial panels
    const seenPanels = new Set();
    for (const panel of state.uiPanels || []) {
      seenPanels.add(panel.id);
      const sig = JSON.stringify([panel, this.themeMode]);
      let entry = this.panelGroups.get(panel.id);
      if (!entry || entry.signature !== sig) {
        if (entry) {
          this.scene.remove(entry.group);
          entry.texture?.dispose();
          this._disposeGroup(entry.group);
        }
        const built = this._buildUIPanelGroup(panel);
        built.group.userData = { nodeId: panel.id, nodeKind: 'ui' };
        this.scene.add(built.group);
        built.group.position.set(panel.position[0], panel.position[1], panel.position[2]);
        built.group.rotation.set(panel.rotation[0], panel.rotation[1], panel.rotation[2]);
        entry = { ...built, data: panel, signature: sig, targetPos: new THREE.Vector3() };
        this.panelGroups.set(panel.id, entry);
      } else {
        entry.data = panel;
      }

      const zOffset = env.uiExploded ? (panel.layer || 0) * (env.uiExplodeGap ?? 1.15) : 0;
      const yOffset = env.uiExploded ? (panel.layer || 0) * 0.22 : 0;
      entry.targetPos.set(panel.position[0], panel.position[1] + yOffset, panel.position[2] + zOffset);
      entry.group.rotation.set(panel.rotation[0], panel.rotation[1], panel.rotation[2]);
      entry.group.visible = panel.visible !== false;
    }

    for (const [id, entry] of this.panelGroups.entries()) {
      if (!seenPanels.has(id)) {
        if (this.transformControls.object === entry.group) this.transformControls.detach();
        this.scene.remove(entry.group);
        entry.texture?.dispose();
        this._disposeGroup(entry.group);
        this.panelGroups.delete(id);
      }
    }

    this._syncStackGuides(env.uiExploded);
    this._syncBoundsHelpers();
    this._syncSelectionAttachment();
    this._rebuildOverlayDOM();
  }

  _syncStackGuides(exploded) {
    while (this.stackGuides.children.length > 0) {
      const child = this.stackGuides.children.pop();
      child.geometry?.dispose();
      child.material?.dispose();
    }
    if (!exploded || !this.currentState?.uiPanels?.length) return;
    const panels = [...this.currentState.uiPanels].filter((p) => p.visible !== false).sort((a, b) => (a.layer || 0) - (b.layer || 0));
    if (panels.length < 2) return;
    const gap = this.currentState.environment?.uiExplodeGap ?? 1.15;
    const pts = panels.map((p) => new THREE.Vector3(p.position[0], p.position[1] + (p.layer || 0) * 0.22, p.position[2] + (p.layer || 0) * gap));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineDashedMaterial({ color: '#38BDF8', transparent: true, opacity: 0.45, dashSize: 0.14, gapSize: 0.08 });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    this.stackGuides.add(line);
  }

  spawnBeam({ fromObjectId, targetId, color = '#38BDF8', durationMs = 2200 }) {
    if (this.currentState?.environment?.showBeams === false) return;
    const srcEntry = this.objectGroups.get(fromObjectId);
    const dstEntry = this.objectGroups.get(targetId) || this.panelGroups.get(targetId);
    if (!srcEntry || !dstEntry) return;

    const p0 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    srcEntry.group.getWorldPosition(p0);
    dstEntry.group.getWorldPosition(p2);
    const p1 = p0.clone().lerp(p2, 0.5);
    p1.y += Math.max(0.85, p0.distanceTo(p2) * 0.26);

    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.022, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 });
    const mesh = new THREE.Mesh(tubeGeo, tubeMat);
    this.scene.add(mesh);

    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }),
    );
    this.scene.add(pulse);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.54, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    ring.position.copy(p2);
    ring.lookAt(this.camera.position);
    this.scene.add(ring);

    this.activeBeams.push({ mesh, pulse, ring, curve, startedAt: performance.now(), durationMs });
  }

  moveCamera(presetOrTarget) {
    if (!presetOrTarget) return;
    const pos = presetOrTarget.position;
    const tgt = presetOrTarget.target;
    if (!pos || !tgt) return;
    this.cameraLerp = {
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(pos[0], pos[1], pos[2]),
      fromTgt: this.orbit.target.clone(),
      toTgt: new THREE.Vector3(tgt[0], tgt[1], tgt[2]),
      t: 0,
    };
  }

  focusNode(id, kind = 'object') {
    const entry = kind === 'ui' ? this.panelGroups.get(id) : this.objectGroups.get(id);
    if (!entry) return;
    const pos = new THREE.Vector3();
    entry.group.getWorldPosition(pos);
    const offset = kind === 'ui' ? new THREE.Vector3(0.4, 0.5, 4.4) : new THREE.Vector3(1.8, 1.45, 3.8);
    this.moveCamera({
      position: [pos.x + offset.x, pos.y + offset.y, pos.z + offset.z],
      target: [pos.x, pos.y, pos.z],
    });
  }

  loadGLBFile(file, onCreated) {
    const reader = new FileReader();
    reader.onload = () => {
      const loader = new GLTFLoader();
      loader.parse(
        reader.result,
        '',
        (gltf) => {
          const root = gltf.scene || gltf.scenes[0];
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const normScale = 1.6 / maxDim;
          root.scale.setScalar(normScale);
          root.position.sub(center.multiplyScalar(normScale));
          root.position.y += (size.y * normScale) / 2;
          const wrap = new THREE.Group();
          wrap.add(root);

          const cleanId = `glb-${file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-3)}`;
          this.glbCache.set(cleanId, wrap);
          onCreated?.({
            id: cleanId,
            name: file.name.replace(/\.[^.]+$/, ''),
            kind: 'glb',
            geometry: 'octahedron',
            position: [0, 0.08, 0.5],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            color: '#CBD5E1',
            floatSpeed: 0,
            spinSpeed: 0.12,
            metadata: { filename: file.name },
          });
        },
        (err) => {
          console.error('[scene3d] GLTF parse failed', err);
          this.callbacks.onError?.(`Could not load 3D model: ${err?.message || 'invalid file'}`);
        },
      );
    };
    reader.readAsArrayBuffer(file);
  }

  captureView(angle = 'current', presetMap = {}) {
    const prevPos = this.camera.position.clone();
    const prevTgt = this.orbit.target.clone();
    const preset = angle !== 'current' ? presetMap[angle] : null;
    if (preset) {
      this.camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
      this.orbit.target.set(preset.target[0], preset.target[1], preset.target[2]);
      this.orbit.update();
    }
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.canvas.toDataURL('image/png');
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (preset) {
      this.camera.position.copy(prevPos);
      this.orbit.target.copy(prevTgt);
      this.orbit.update();
    }
    return { dataUrl, angle, width, height };
  }

  exportGLB() {
    return new Promise((resolve, reject) => {
      const exporter = new GLTFExporter();
      const exportGroup = new THREE.Group();
      for (const entry of this.objectGroups.values()) {
        exportGroup.add(entry.group.clone(true));
      }
      exporter.parse(
        exportGroup,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(new Blob([result], { type: 'model/gltf-binary' }));
          } else {
            resolve(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
          }
        },
        reject,
        { binary: true },
      );
    });
  }

  _rebuildOverlayDOM() {
    this.overlayEl.innerHTML = '';
    this.labelEls.clear();
    this.pinEls.clear();
    if (!this.currentState) return;

    const showLabels = this.currentState.environment?.showLabels !== false;
    if (showLabels) {
      for (const agent of Object.values(this.currentState.agents || {})) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'world-label';
        el.innerHTML = `<span class="world-label-dot" style="background:${agent.color}"></span><span>${agent.name}</span>${
          agent.status && agent.status !== 'idle' ? `<span class="world-label-status">${agent.status}</span>` : ''
        }`;
        el.addEventListener('click', () => {
          this.callbacks.onSelect?.(agent.objectId, 'object');
          this.focusNode(agent.objectId, 'object');
        });
        this.overlayEl.appendChild(el);
        this.labelEls.set(agent.objectId, el);
      }
    }

    for (const pin of this.currentState.annotations || []) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `world-pin ${pin.status === 'resolved' ? 'resolved' : ''}`;
      el.textContent = String(pin.number);
      el.title = `#${pin.number}: ${pin.text}`;
      el.addEventListener('click', () => {
        this.callbacks.onPinClick?.(pin);
      });
      this.overlayEl.appendChild(el);
      this.pinEls.set(pin.id, el);
    }
  }

  _projectToScreen(worldPos) {
    const v = worldPos.clone().project(this.camera);
    if (v.z > 1 || v.z < -1) return null;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
  }

  _updateOverlays() {
    if (!this.currentState) return;
    const tmp = new THREE.Vector3();
    for (const [objId, el] of this.labelEls.entries()) {
      const entry = this.objectGroups.get(objId);
      if (!entry || !entry.group.visible) {
        el.style.display = 'none';
        continue;
      }
      entry.group.getWorldPosition(tmp);
      tmp.y += 1.25;
      const pt = this._projectToScreen(tmp);
      if (!pt) {
        el.style.display = 'none';
      } else {
        el.style.display = 'inline-flex';
        el.style.left = `${pt.x}px`;
        el.style.top = `${pt.y}px`;
      }
    }

    for (const pin of this.currentState.annotations || []) {
      const el = this.pinEls.get(pin.id);
      if (!el) continue;
      tmp.set(pin.position[0], pin.position[1], pin.position[2]);
      const pt = this._projectToScreen(tmp);
      if (!pt) {
        el.style.display = 'none';
      } else {
        el.style.display = 'grid';
        el.style.left = `${pt.x}px`;
        el.style.top = `${pt.y}px`;
      }
    }
  }

  _animate() {
    this.rafId = requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth camera lerp
    if (this.cameraLerp) {
      this.cameraLerp.t = Math.min(1, this.cameraLerp.t + dt * 2.4);
      const ease = 1 - Math.pow(1 - this.cameraLerp.t, 3);
      this.camera.position.lerpVectors(this.cameraLerp.fromPos, this.cameraLerp.toPos, ease);
      this.orbit.target.lerpVectors(this.cameraLerp.fromTgt, this.cameraLerp.toTgt, ease);
      if (this.cameraLerp.t >= 1) this.cameraLerp = null;
    }

    this.orbit.update();

    // Animate objects & agent avatars
    for (const entry of this.objectGroups.values()) {
      const { group, animParts, data } = entry;
      const isDragging = this.transformControls.dragging && this.transformControls.object === group;
      if (!isDragging) {
        const agent = data.agentId ? this.currentState?.agents?.[data.agentId] : null;
        const busyBoost = agent && ['thinking', 'inspecting', 'editing', 'verifying'].includes(agent.status) ? 2.1 : 1.0;

        if ((data.floatSpeed || 0) > 0) {
          group.position.y = entry.baseY + Math.sin(t * data.floatSpeed * busyBoost + entry.group.id) * 0.085 * busyBoost;
        }
        if ((data.spinSpeed || 0) !== 0 && data.kind !== 'agent') {
          group.rotation.y += dt * data.spinSpeed;
        }
        if (animParts.core) {
          animParts.core.rotation.y += dt * 0.55 * busyBoost;
        }
        if (animParts.ringA) {
          animParts.ringA.rotation.z += dt * 0.6 * busyBoost;
          if (data.geometry === 'gyro') animParts.ringA.rotation.x += dt * 0.45 * busyBoost;
        }
        if (animParts.ringB) {
          animParts.ringB.rotation.y -= dt * 0.72 * busyBoost;
          animParts.ringB.rotation.z += dt * 0.35 * busyBoost;
        }
        if (animParts.orbitA) {
          animParts.orbitA.rotation.y += dt * 0.48 * busyBoost;
        }
        if (animParts.visor) {
          animParts.visor.position.y = 0.56 + Math.sin(t * 2.2 * busyBoost) * 0.05;
        }
        if (animParts.scanRing) {
          animParts.scanRing.position.y = Math.sin(t * 1.9 * busyBoost) * 0.52;
        }
        if (animParts.motes) {
          animParts.motes.rotation.y += dt * 0.25 * busyBoost;
        }
        if (animParts.sparkleSmash) {
          const sp = animParts.params || {};
          if (sp.wheelSpin) {
            for (const w of animParts.wheels) {
              w.rotation.z -= dt * sp.wheelSpin * 2.2;
            }
          }
          if (animParts.bodyWrap && (sp.suspensionBounce || 0) > 0) {
            animParts.bodyWrap.position.y = animParts.baseBodyY + Math.sin(t * 2.6) * 0.045 * sp.suspensionBounce;
          }
          if (animParts.tailGroup) {
            animParts.tailGroup.rotation.y = Math.sin(t * 2.4) * 0.08;
          }
          if (animParts.hornMat && (sp.hornGlow || 0) > 0) {
            animParts.hornMat.emissiveIntensity = sp.hornGlow * (0.85 + 0.25 * Math.sin(t * 3.8));
          }
        }
        if (animParts.nature) {
          if (animParts.waterTex) {
            animParts.waterTex.offset.y -= dt * 0.45 * (animParts.waterSpeed ?? 1.0);
          }
          if (animParts.branches?.length) {
            animParts.branches.forEach((br, idx) => {
              br.rotation.z = Math.sin(t * 1.4 + idx * 0.9) * 0.035;
            });
          }
        }
        if (animParts.classroom && animParts.sunShafts?.length) {
          animParts.sunShafts.forEach((sh, idx) => {
            sh.material.opacity = 0.36 + Math.sin(t * 0.8 + idx) * 0.055;
          });
        }
        if (animParts.aura) {
          const pulse = 0.18 + (busyBoost > 1 ? 0.38 * (0.5 + 0.5 * Math.sin(t * 6)) : 0.08 * (0.5 + 0.5 * Math.sin(t * 2)));
          animParts.aura.material.opacity = pulse;
          const s = busyBoost > 1 ? 1 + 0.16 * Math.sin(t * 4.5) : 1;
          animParts.aura.scale.set(s, s, 1);
        }
      }
    }

    // Smoothly lerp UI panels for Exploded UI Stack transitions
    for (const entry of this.panelGroups.values()) {
      const isDragging = this.transformControls.dragging && this.transformControls.object === entry.group;
      if (!isDragging && entry.targetPos) {
        entry.group.position.lerp(entry.targetPos, Math.min(1, dt * 6.5));
      }
    }

    // Selection ring tracking
    const sel = this.currentState?.selection;
    if (sel?.selectedId && sel.selectedKind !== 'ui') {
      const entry = this.objectGroups.get(sel.selectedId);
      if (entry && entry.group.visible && sel.selectedId !== 'stage-plinth') {
        const wp = new THREE.Vector3();
        entry.group.getWorldPosition(wp);
        this.selectionRing.visible = true;
        this.selectionRing.position.set(wp.x, Math.max(-0.18, wp.y - 0.72), wp.z);
        const s = 0.9 + Math.sin(t * 3.2) * 0.05;
        this.selectionRing.scale.set(s, s, 1);
      } else {
        this.selectionRing.visible = false;
      }
    } else {
      this.selectionRing.visible = false;
    }

    // Animate curved energy beams
    const now = performance.now();
    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      const p = (now - b.startedAt) / b.durationMs;
      if (p >= 1) {
        this.scene.remove(b.mesh, b.pulse, b.ring);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        b.pulse.geometry.dispose();
        b.pulse.material.dispose();
        b.ring.geometry.dispose();
        b.ring.material.dispose();
        this.activeBeams.splice(i, 1);
        continue;
      }
      const fade = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      b.mesh.material.opacity = 0.75 * fade;
      b.pulse.position.copy(b.curve.getPoint(Math.min(1, p * 1.15)));
      b.pulse.material.opacity = fade;
      const rs = 0.8 + p * 1.4;
      b.ring.scale.set(rs, rs, 1);
      b.ring.lookAt(this.camera.position);
      b.ring.material.opacity = 0.8 * fade;
    }

    this._updateOverlays();
    this.renderer.render(this.scene, this.camera);
  }

  _disposeGroup(group) {
    group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose());
      }
    });
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.orbit.dispose();
    this.transformControls.dispose();
    this.renderer.dispose();
  }
}
