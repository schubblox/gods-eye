import fs from 'node:fs';
import path from 'node:path';
import {
  THEMES,
  GEOMETRY_TYPES,
  MATERIAL_PRESETS,
  RENDER_MODES,
  createDefaultScene,
  getPresets,
} from './presets.js';
import { getStrictnessMeta, runModelInspection } from './inspector.js';

const MAX_HISTORY = 120;
const MAX_ACTIVITY = 80;

function clamp(num, min, max, fallback) {
  const n = Number(num);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeVec3(vec, fallback, min = -100, max = 100) {
  if (!Array.isArray(vec) || vec.length !== 3) return [...fallback];
  return [
    clamp(vec[0], min, max, fallback[0]),
    clamp(vec[1], min, max, fallback[1]),
    clamp(vec[2], min, max, fallback[2]),
  ];
}

function sanitizeHexColor(val, fallback) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed.toUpperCase();
  return fallback;
}

function sanitizeId(raw, prefix = 'node') {
  const base = String(raw || `${prefix}-${Math.random().toString(36).slice(2, 8)}`)
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return base || `${prefix}-${Date.now().toString(36)}`;
}

function deepClone(obj) {
  return structuredClone(obj);
}

function computeSimpleDiff(prev, next) {
  const changes = [];
  if (prev.theme !== next.theme) changes.push(`theme:${prev.theme}->${next.theme}`);
  if (prev.objects.length !== next.objects.length) {
    changes.push(`objects:${prev.objects.length}->${next.objects.length}`);
  } else {
    for (let i = 0; i < next.objects.length; i++) {
      if (JSON.stringify(prev.objects[i]) !== JSON.stringify(next.objects[i])) {
        changes.push(`object:${next.objects[i].id}`);
      }
    }
  }
  if (prev.uiPanels.length !== next.uiPanels.length) {
    changes.push(`uiPanels:${prev.uiPanels.length}->${next.uiPanels.length}`);
  } else {
    for (let i = 0; i < next.uiPanels.length; i++) {
      if (JSON.stringify(prev.uiPanels[i]) !== JSON.stringify(next.uiPanels[i])) {
        changes.push(`ui:${next.uiPanels[i].id}`);
      }
    }
  }
  if (JSON.stringify(prev.environment) !== JSON.stringify(next.environment)) {
    changes.push('environment');
  }
  return changes.slice(0, 12);
}

export class SceneStore {
  constructor(options = {}) {
    this.persist = options.persist !== false;
    this.dataDir = options.dataDir || path.resolve(process.cwd(), '.gods-eye');
    this.sceneFile = path.join(this.dataDir, 'scene.json');
    this.customAgentsFile = path.join(this.dataDir, 'custom-agents.json');
    this.listeners = new Set();
    this.saveTimer = null;
    this.latestScreenshot = null; // { dataUrl, angle, width, height, timestamp }
    this.screenshotWaiters = new Map();

    this.state = this._loadInitialState();
    this._loadCustomAgents();

    this.history = [
      {
        index: 0,
        id: 'hist-0',
        timestamp: new Date().toISOString(),
        author: 'system',
        action: 'scene.init',
        summary: 'Initial studio snapshot',
        diff: [],
        state: deepClone(this.state),
      },
    ];
    this.historyIndex = 0;
  }

  _loadInitialState() {
    if (this.persist && fs.existsSync(this.sceneFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.sceneFile, 'utf8'));
        if (parsed && Array.isArray(parsed.objects) && Array.isArray(parsed.uiPanels)) {
          return {
            ...createDefaultScene(parsed.theme || 'obsidian'),
            ...parsed,
          };
        }
      } catch (err) {
        console.error("[gods-eye] Failed to read persisted scene, starting fresh:", err.message);
      }
    }
    return createDefaultScene('obsidian');
  }

  _loadCustomAgents() {
    if (!fs.existsSync(this.customAgentsFile)) return;
    try {
      const list = JSON.parse(fs.readFileSync(this.customAgentsFile, 'utf8'));
      if (!Array.isArray(list)) return;
      for (const entry of list) {
        if (!entry || !entry.id || !entry.name) continue;
        const id = sanitizeId(entry.id, 'agent');
        if (this.state.agents[id]) continue;
        const color = sanitizeHexColor(entry.color, '#F59E0B');
        const position = sanitizeVec3(entry.homePosition, [0, 1.9, -3.1], -20, 20);
        const objectId = `agent-${id}`;
        this.state.agents[id] = {
          id,
          name: String(entry.name).slice(0, 40),
          shortName: String(entry.shortName || entry.name).slice(0, 18),
          vendor: String(entry.vendor || 'Custom').slice(0, 30),
          color,
          accent: sanitizeHexColor(entry.accent, color),
          archetype: GEOMETRY_TYPES.includes(entry.archetype) ? entry.archetype : 'beacon',
          role: String(entry.role || 'Custom Connected Agent').slice(0, 60),
          status: 'idle',
          statusDetail: 'Loaded from custom-agents.json',
          objectId,
          homePosition: position,
          capabilities: Array.isArray(entry.capabilities) ? entry.capabilities : ['scene.read', 'scene.write'],
        };
        if (!this.state.objects.find((o) => o.id === objectId)) {
          this.state.objects.push({
            id: objectId,
            name: String(entry.name).slice(0, 40),
            kind: 'agent',
            agentId: id,
            geometry: this.state.agents[id].archetype,
            position,
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            color,
            metalness: 0.65,
            roughness: 0.22,
            emissive: color,
            emissiveIntensity: 0.4,
            opacity: 1,
            wireframe: false,
            floatSpeed: 1.05,
            spinSpeed: 0.4,
            visible: true,
            locked: false,
            metadata: { custom: true, role: this.state.agents[id].role },
          });
        }
      }
    } catch (err) {
      console.error('[gods-eye] Failed to load custom-agents.json:', err.message);
    }
  }

  _scheduleSave() {
    if (!this.persist) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        fs.mkdirSync(this.dataDir, { recursive: true });
        const tmp = `${this.sceneFile}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
        fs.renameSync(tmp, this.sceneFile);
      } catch (err) {
        console.error('[gods-eye] Failed to persist scene:', err.message);
      }
    }, 180);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event) {
    for (const fn of this.listeners) {
      try {
        fn(event);
      } catch (err) {
        console.error('[gods-eye] Listener error:', err.message);
      }
    }
  }

  getFullState() {
    return {
      ...deepClone(this.state),
      historyMeta: {
        index: this.historyIndex,
        length: this.history.length,
        canUndo: this.historyIndex > 0,
        canRedo: this.historyIndex < this.history.length - 1,
        entries: this.history.slice(-40).map((h) => ({
          index: h.index,
          id: h.id,
          timestamp: h.timestamp,
          author: h.author,
          action: h.action,
          summary: h.summary,
          diff: h.diff,
        })),
      },
      themes: Object.values(THEMES).map((t) => ({ id: t.id, name: t.name, mode: t.mode, uiAccent: t.uiAccent, background: t.background })),
      presets: getPresets().map((p) => ({ id: p.id, name: p.name, description: p.description })),
      materialPresets: MATERIAL_PRESETS,
      renderModes: RENDER_MODES,
      inspectorStrictnessMeta: getStrictnessMeta(this.state.inspector?.strictness ?? 4),
    };
  }

  getSceneSummary() {
    return {
      name: this.state.meta.name,
      presetId: this.state.meta.presetId,
      theme: this.state.theme,
      environment: this.state.environment,
      camera: this.state.camera,
      selection: this.state.selection,
      agentCount: Object.keys(this.state.agents).length,
      agents: Object.values(this.state.agents).map((a) => ({
        id: a.id,
        name: a.name,
        status: a.status,
        statusDetail: a.statusDetail,
        objectId: a.objectId,
        color: a.color,
      })),
      objects: this.state.objects.map((o) => ({
        id: o.id,
        name: o.name,
        kind: o.kind,
        geometry: o.geometry,
        position: o.position,
        rotation: o.rotation,
        scale: o.scale,
        color: o.color,
        visible: o.visible,
        agentId: o.agentId || null,
      })),
      uiPanels: this.state.uiPanels.map((p) => ({
        id: p.id,
        name: p.name,
        component: p.component,
        layer: p.layer,
        title: p.title,
        accentColor: p.accentColor,
        position: p.position,
        visible: p.visible,
      })),
      openAnnotations: this.state.annotations.filter((a) => a.status !== 'resolved').length,
      historyIndex: this.historyIndex,
      historyLength: this.history.length,
    };
  }

  getUITree() {
    const theme = THEMES[this.state.theme] || THEMES.obsidian;
    return {
      theme: {
        id: theme.id,
        name: theme.name,
        mode: theme.mode,
        tokens: {
          surface: theme.uiSurface,
          text: theme.uiText,
          muted: theme.uiMuted,
          border: theme.uiBorder,
          accent: theme.uiAccent,
          background: this.state.environment.background,
        },
      },
      exploded: this.state.environment.uiExploded,
      explodeGap: this.state.environment.uiExplodeGap,
      layers: [...this.state.uiPanels]
        .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0))
        .map((p) => ({
          id: p.id,
          name: p.name,
          component: p.component,
          layer: p.layer,
          visible: p.visible,
          bounds: {
            position: p.position,
            rotation: p.rotation,
            width: p.width,
            height: p.height,
          },
          content: {
            title: p.title,
            subtitle: p.subtitle,
            badge: p.badge,
            metrics: p.metrics,
          },
          style: {
            accentColor: p.accentColor,
            surfaceColor: p.surfaceColor,
            textColor: p.textColor,
            borderRadius: p.borderRadius,
            opacity: p.opacity,
            padding: p.padding,
          },
        })),
      annotations: this.state.annotations,
    };
  }

  exportTokensCSS() {
    const theme = THEMES[this.state.theme] || THEMES.obsidian;
    const primaryPanel = this.state.uiPanels[0] || {};
    const agentVars = Object.values(this.state.agents)
      .map((a) => `  --agent-${a.id}: ${a.color};`)
      .join('\n');
    return `/* Generated by God's Eye — Theme: ${theme.name} */
:root {
  --ge-bg: ${this.state.environment.background};
  --ge-surface: ${primaryPanel.surfaceColor || theme.uiSurface};
  --ge-text: ${primaryPanel.textColor || theme.uiText};
  --ge-muted: ${theme.uiMuted};
  --ge-border: ${theme.uiBorder};
  --ge-accent: ${primaryPanel.accentColor || theme.uiAccent};
  --ge-radius: ${primaryPanel.borderRadius ?? 16}px;
  --ge-padding: ${primaryPanel.padding ?? 20}px;
  --ge-exposure: ${this.state.environment.exposure};
${agentVars}
}
`;
  }

  _recordActivity(author, action, summary, targetId = null) {
    const entry = {
      id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      author: author || 'user',
      action,
      summary,
      targetId,
      timestamp: new Date().toISOString(),
    };
    this.state.activity.unshift(entry);
    if (this.state.activity.length > MAX_ACTIVITY) {
      this.state.activity.length = MAX_ACTIVITY;
    }
    this.state.meta.updatedAt = entry.timestamp;
    return entry;
  }

  _commitSnapshot(prevState, author, action, summary, targetId = null, emitBeam = false) {
    this._recordActivity(author, action, summary, targetId);
    const diff = computeSimpleDiff(prevState, this.state);

    // Truncate redo tail
    if (this.historyIndex < this.history.length - 1) {
      this.history = this.history.slice(0, this.historyIndex + 1);
    }
    const nextIdx = this.history.length;
    this.history.push({
      index: nextIdx,
      id: `hist-${nextIdx}`,
      timestamp: new Date().toISOString(),
      author: author || 'user',
      action,
      summary,
      diff,
      state: deepClone(this.state),
    });
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
      this.history.forEach((h, i) => {
        h.index = i;
      });
    }
    this.historyIndex = this.history.length - 1;

    this._scheduleSave();

    if (emitBeam && targetId && this.state.agents[author]) {
      this.emitBeam(author, targetId, action);
    }

    this.emit({
      type: 'state:update',
      author,
      action,
      summary,
      targetId,
      state: this.getFullState(),
    });
  }

  emitBeam(agentId, targetId, intent = 'inspect') {
    const agent = this.state.agents[agentId];
    if (!agent) return null;
    const beam = {
      id: `beam-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      agentId,
      fromObjectId: agent.objectId,
      targetId,
      intent,
      color: agent.color,
      durationMs: 2200,
      timestamp: new Date().toISOString(),
    };
    this.emit({ type: 'beam', beam });
    return beam;
  }

  setAgentStatus(agentId, status, statusDetail = '', targetId = null) {
    const agent = this.state.agents[agentId];
    if (!agent) throw new Error(`Unknown agent: ${agentId}`);
    const allowed = ['idle', 'thinking', 'inspecting', 'editing', 'verifying', 'completed', 'error'];
    agent.status = allowed.includes(status) ? status : 'idle';
    if (statusDetail) agent.statusDetail = String(statusDetail).slice(0, 120);
    if (targetId) {
      this.emitBeam(agentId, targetId, agent.status);
    }
    this._recordActivity(agentId, `agent.${agent.status}`, `${agent.name}: ${agent.statusDetail || agent.status}`, targetId);
    this._scheduleSave();
    this.emit({
      type: 'agent:status',
      agent: deepClone(agent),
      activity: this.state.activity[0],
    });
    return deepClone(agent);
  }

  registerAgent(payload = {}) {
    const id = sanitizeId(payload.id || payload.name, 'agent');
    const color = sanitizeHexColor(payload.color, '#F59E0B');
    const homePosition = sanitizeVec3(payload.homePosition, [0, 2.0, -3.2], -20, 20);
    const objectId = `agent-${id}`;
    const prev = deepClone(this.state);
    this.state.agents[id] = {
      id,
      name: String(payload.name || id).slice(0, 40),
      shortName: String(payload.shortName || payload.name || id).slice(0, 18),
      vendor: String(payload.vendor || 'Custom').slice(0, 30),
      color,
      accent: sanitizeHexColor(payload.accent, color),
      archetype: GEOMETRY_TYPES.includes(payload.archetype) ? payload.archetype : 'beacon',
      role: String(payload.role || 'Custom Agent').slice(0, 60),
      status: 'idle',
      statusDetail: 'Connected via API/MCP',
      objectId,
      homePosition,
      capabilities: Array.isArray(payload.capabilities) ? payload.capabilities : ['scene.read', 'scene.write'],
    };
    const existingObj = this.state.objects.find((o) => o.id === objectId);
    if (!existingObj) {
      this.state.objects.push({
        id: objectId,
        name: this.state.agents[id].name,
        kind: 'agent',
        agentId: id,
        geometry: this.state.agents[id].archetype,
        position: homePosition,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color,
        metalness: 0.65,
        roughness: 0.22,
        emissive: color,
        emissiveIntensity: 0.4,
        opacity: 1,
        wireframe: false,
        floatSpeed: 1.05,
        spinSpeed: 0.4,
        visible: true,
        locked: false,
        metadata: { custom: true, role: this.state.agents[id].role },
      });
    }
    this._commitSnapshot(prev, 'user', 'agent.register', `Registered agent ${this.state.agents[id].name}`, objectId, false);
    return deepClone(this.state.agents[id]);
  }

  createObject(input = {}, author = 'user') {
    const prev = deepClone(this.state);
    const id = sanitizeId(input.id || input.name, 'obj');
    const uniqueId = this.state.objects.some((o) => o.id === id)
      ? `${id}-${Math.random().toString(36).slice(2, 5)}`
      : id;
    const obj = {
      id: uniqueId,
      name: String(input.name || 'New 3D Object').slice(0, 48),
      kind: ['model', 'prop', 'agent', 'glb'].includes(input.kind) ? input.kind : 'model',
      geometry: GEOMETRY_TYPES.includes(input.geometry) ? input.geometry : 'octahedron',
      position: sanitizeVec3(input.position, [0, 1.4, 0.2], -30, 30),
      rotation: sanitizeVec3(input.rotation, [0, 0, 0], -Math.PI * 4, Math.PI * 4),
      scale: sanitizeVec3(input.scale, [0.75, 0.75, 0.75], 0.05, 16),
      color: sanitizeHexColor(input.color, '#94A3B8'),
      metalness: clamp(input.metalness, 0, 1, 0.55),
      roughness: clamp(input.roughness, 0, 1, 0.28),
      emissive: sanitizeHexColor(input.emissive, '#000000'),
      emissiveIntensity: clamp(input.emissiveIntensity, 0, 4, 0),
      opacity: clamp(input.opacity, 0.08, 1, 1),
      wireframe: Boolean(input.wireframe),
      floatSpeed: clamp(input.floatSpeed, 0, 5, 0.4),
      spinSpeed: clamp(input.spinSpeed, -5, 5, 0.25),
      visible: input.visible !== false,
      locked: Boolean(input.locked),
      metadata: typeof input.metadata === 'object' && input.metadata ? input.metadata : {},
    };
    this.state.objects.push(obj);
    this.state.selection = {
      selectedId: obj.id,
      selectedKind: 'object',
      updatedBy: author,
      updatedAt: new Date().toISOString(),
    };
    this._commitSnapshot(prev, author, 'object.create', `Created 3D object "${obj.name}"`, obj.id, true);
    return deepClone(obj);
  }

  updateObject(id, patch = {}, author = 'user') {
    const obj = this.state.objects.find((o) => o.id === id);
    if (!obj) throw new Error(`Object not found: ${id}`);
    const prev = deepClone(this.state);
    if (patch.name !== undefined) obj.name = String(patch.name).slice(0, 48);
    if (patch.geometry !== undefined && GEOMETRY_TYPES.includes(patch.geometry)) obj.geometry = patch.geometry;
    if (patch.position !== undefined) obj.position = sanitizeVec3(patch.position, obj.position, -30, 30);
    if (patch.rotation !== undefined) obj.rotation = sanitizeVec3(patch.rotation, obj.rotation, -Math.PI * 8, Math.PI * 8);
    if (patch.scale !== undefined) obj.scale = sanitizeVec3(patch.scale, obj.scale, 0.05, 16);
    if (patch.color !== undefined) obj.color = sanitizeHexColor(patch.color, obj.color);
    if (patch.metalness !== undefined) obj.metalness = clamp(patch.metalness, 0, 1, obj.metalness);
    if (patch.roughness !== undefined) obj.roughness = clamp(patch.roughness, 0, 1, obj.roughness);
    if (patch.emissive !== undefined) obj.emissive = sanitizeHexColor(patch.emissive, obj.emissive);
    if (patch.emissiveIntensity !== undefined) obj.emissiveIntensity = clamp(patch.emissiveIntensity, 0, 4, obj.emissiveIntensity);
    if (patch.opacity !== undefined) obj.opacity = clamp(patch.opacity, 0.08, 1, obj.opacity);
    if (patch.wireframe !== undefined) obj.wireframe = Boolean(patch.wireframe);
    if (patch.floatSpeed !== undefined) obj.floatSpeed = clamp(patch.floatSpeed, 0, 5, obj.floatSpeed);
    if (patch.spinSpeed !== undefined) obj.spinSpeed = clamp(patch.spinSpeed, -5, 5, obj.spinSpeed);
    if (patch.visible !== undefined) obj.visible = Boolean(patch.visible);
    if (patch.locked !== undefined) obj.locked = Boolean(patch.locked);
    if (patch.metadata && typeof patch.metadata === 'object') {
      obj.metadata = { ...obj.metadata, ...patch.metadata };
    }
    // Keep linked agent color synced if edited
    if (obj.agentId && this.state.agents[obj.agentId] && patch.color) {
      this.state.agents[obj.agentId].color = obj.color;
    }
    const keys = Object.keys(patch).join(', ');
    this._commitSnapshot(prev, author, 'object.update', `Updated "${obj.name}" (${keys || 'properties'})`, obj.id, true);
    return deepClone(obj);
  }

  deleteObject(id, author = 'user') {
    const idx = this.state.objects.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error(`Object not found: ${id}`);
    const target = this.state.objects[idx];
    const prev = deepClone(this.state);
    this.state.objects.splice(idx, 1);
    if (this.state.selection.selectedId === id) {
      this.state.selection = {
        selectedId: this.state.objects[0]?.id || null,
        selectedKind: 'object',
        updatedBy: author,
        updatedAt: new Date().toISOString(),
      };
    }
    this._commitSnapshot(prev, author, 'object.delete', `Removed "${target.name}"`, id, true);
    return { deleted: id };
  }

  createUIPanel(input = {}, author = 'user') {
    const prev = deepClone(this.state);
    const id = sanitizeId(input.id || input.name, 'ui');
    const uniqueId = this.state.uiPanels.some((p) => p.id === id)
      ? `${id}-${Math.random().toString(36).slice(2, 5)}`
      : id;
    const theme = THEMES[this.state.theme] || THEMES.obsidian;
    const panel = {
      id: uniqueId,
      name: String(input.name || 'UI Layer Panel').slice(0, 48),
      component: String(input.component || 'CustomCard').slice(0, 32),
      layer: clamp(input.layer, 0, 20, this.state.uiPanels.length),
      position: sanitizeVec3(input.position, [0, 1.5, 2.8], -20, 20),
      rotation: sanitizeVec3(input.rotation, [-0.04, 0, 0], -Math.PI, Math.PI),
      width: clamp(input.width, 0.6, 5, 1.75),
      height: clamp(input.height, 0.4, 4, 1.0),
      title: String(input.title || 'New UI Component').slice(0, 64),
      subtitle: String(input.subtitle || 'Editable live via MCP & Studio').slice(0, 96),
      badge: String(input.badge || 'LIVE').slice(0, 18),
      accentColor: sanitizeHexColor(input.accentColor, theme.uiAccent),
      surfaceColor: sanitizeHexColor(input.surfaceColor, theme.uiSurface),
      textColor: sanitizeHexColor(input.textColor, theme.uiText),
      borderRadius: clamp(input.borderRadius, 0, 40, 16),
      opacity: clamp(input.opacity, 0.15, 1, 0.94),
      padding: clamp(input.padding, 6, 48, 20),
      metrics: Array.isArray(input.metrics)
        ? input.metrics.slice(0, 4).map((m) => ({
            label: String(m.label || '').slice(0, 16),
            value: String(m.value || '').slice(0, 16),
          }))
        : [{ label: 'State', value: 'Ready' }],
      visible: input.visible !== false,
    };
    this.state.uiPanels.push(panel);
    this.state.selection = {
      selectedId: panel.id,
      selectedKind: 'ui',
      updatedBy: author,
      updatedAt: new Date().toISOString(),
    };
    this._commitSnapshot(prev, author, 'ui.create', `Created UI panel "${panel.name}"`, panel.id, true);
    return deepClone(panel);
  }

  updateUIPanel(id, patch = {}, author = 'user') {
    const panel = this.state.uiPanels.find((p) => p.id === id);
    if (!panel) throw new Error(`UI panel not found: ${id}`);
    const prev = deepClone(this.state);
    if (patch.name !== undefined) panel.name = String(patch.name).slice(0, 48);
    if (patch.component !== undefined) panel.component = String(patch.component).slice(0, 32);
    if (patch.layer !== undefined) panel.layer = clamp(patch.layer, 0, 20, panel.layer);
    if (patch.position !== undefined) panel.position = sanitizeVec3(patch.position, panel.position, -20, 20);
    if (patch.rotation !== undefined) panel.rotation = sanitizeVec3(patch.rotation, panel.rotation, -Math.PI, Math.PI);
    if (patch.width !== undefined) panel.width = clamp(patch.width, 0.6, 5, panel.width);
    if (patch.height !== undefined) panel.height = clamp(patch.height, 0.4, 4, panel.height);
    if (patch.title !== undefined) panel.title = String(patch.title).slice(0, 64);
    if (patch.subtitle !== undefined) panel.subtitle = String(patch.subtitle).slice(0, 96);
    if (patch.badge !== undefined) panel.badge = String(patch.badge).slice(0, 18);
    if (patch.accentColor !== undefined) panel.accentColor = sanitizeHexColor(patch.accentColor, panel.accentColor);
    if (patch.surfaceColor !== undefined) panel.surfaceColor = sanitizeHexColor(patch.surfaceColor, panel.surfaceColor);
    if (patch.textColor !== undefined) panel.textColor = sanitizeHexColor(patch.textColor, panel.textColor);
    if (patch.borderRadius !== undefined) panel.borderRadius = clamp(patch.borderRadius, 0, 40, panel.borderRadius);
    if (patch.opacity !== undefined) panel.opacity = clamp(patch.opacity, 0.15, 1, panel.opacity);
    if (patch.padding !== undefined) panel.padding = clamp(patch.padding, 6, 48, panel.padding);
    if (Array.isArray(patch.metrics)) {
      panel.metrics = patch.metrics.slice(0, 4).map((m) => ({
        label: String(m.label || '').slice(0, 16),
        value: String(m.value || '').slice(0, 16),
      }));
    }
    if (patch.visible !== undefined) panel.visible = Boolean(patch.visible);
    this._commitSnapshot(prev, author, 'ui.update', `Updated UI panel "${panel.name}"`, panel.id, true);
    return deepClone(panel);
  }

  deleteUIPanel(id, author = 'user') {
    const idx = this.state.uiPanels.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error(`UI panel not found: ${id}`);
    const removed = this.state.uiPanels[idx];
    const prev = deepClone(this.state);
    this.state.uiPanels.splice(idx, 1);
    this._commitSnapshot(prev, author, 'ui.delete', `Removed UI panel "${removed.name}"`, id, true);
    return { deleted: id };
  }

  setTheme(themeId, author = 'user') {
    const theme = THEMES[themeId];
    if (!theme) throw new Error(`Unknown theme: ${themeId}. Valid: ${Object.keys(THEMES).join(', ')}`);
    const prev = deepClone(this.state);
    this.state.theme = theme.id;
    this.state.environment = {
      ...this.state.environment,
      themeId: theme.id,
      background: theme.background,
      fogColor: theme.fogColor,
      fogDensity: theme.fogDensity,
      floorColor: theme.floorColor,
      ambientIntensity: theme.ambientIntensity,
      keyLightIntensity: theme.keyLightIntensity,
      rimLightIntensity: theme.rimLightIntensity,
      exposure: theme.exposure,
    };
    const plinth = this.state.objects.find((o) => o.id === 'stage-plinth');
    if (plinth) {
      plinth.color = theme.mode === 'light' ? '#D6D3CB' : theme.id === 'blueprint' ? '#122943' : theme.id === 'amber' ? '#251E18' : '#1A212C';
    }
    for (const panel of this.state.uiPanels) {
      panel.surfaceColor = theme.uiSurface;
      panel.textColor = theme.uiText;
    }
    this._commitSnapshot(prev, author, 'theme.set', `Switched theme to ${theme.name}`, null, false);
    return deepClone(this.state.environment);
  }

  updateEnvironment(patch = {}, author = 'user') {
    const prev = deepClone(this.state);
    const env = this.state.environment;
    if (patch.background !== undefined) env.background = sanitizeHexColor(patch.background, env.background);
    if (patch.fogColor !== undefined) env.fogColor = sanitizeHexColor(patch.fogColor, env.fogColor);
    if (patch.fogDensity !== undefined) env.fogDensity = clamp(patch.fogDensity, 0, 0.12, env.fogDensity);
    if (patch.floorStyle !== undefined && ['grid', 'matte', 'reflective', 'none'].includes(patch.floorStyle)) {
      env.floorStyle = patch.floorStyle;
    }
    if (patch.floorColor !== undefined) env.floorColor = sanitizeHexColor(patch.floorColor, env.floorColor);
    if (patch.ambientIntensity !== undefined) env.ambientIntensity = clamp(patch.ambientIntensity, 0, 3, env.ambientIntensity);
    if (patch.keyLightIntensity !== undefined) env.keyLightIntensity = clamp(patch.keyLightIntensity, 0, 5, env.keyLightIntensity);
    if (patch.keyLightAngle !== undefined) env.keyLightAngle = clamp(patch.keyLightAngle, 0, 360, env.keyLightAngle);
    if (patch.rimLightIntensity !== undefined) env.rimLightIntensity = clamp(patch.rimLightIntensity, 0, 4, env.rimLightIntensity);
    if (patch.exposure !== undefined) env.exposure = clamp(patch.exposure, 0.4, 2.2, env.exposure);
    if (patch.autoOrbit !== undefined) env.autoOrbit = Boolean(patch.autoOrbit);
    if (patch.showBeams !== undefined) env.showBeams = Boolean(patch.showBeams);
    if (patch.showLabels !== undefined) env.showLabels = Boolean(patch.showLabels);
    if (patch.uiExploded !== undefined) env.uiExploded = Boolean(patch.uiExploded);
    if (patch.uiExplodeGap !== undefined) env.uiExplodeGap = clamp(patch.uiExplodeGap, 0.3, 3.5, env.uiExplodeGap);
    if (patch.renderMode !== undefined && RENDER_MODES.some((r) => r.id === patch.renderMode)) {
      env.renderMode = patch.renderMode;
    }
    if (patch.timeOfDay !== undefined) env.timeOfDay = clamp(patch.timeOfDay, 5, 20, env.timeOfDay ?? 13.5);
    if (patch.showSunArc !== undefined) env.showSunArc = Boolean(patch.showSunArc);
    if (patch.siteContext !== undefined && ['studio', 'urban', 'compass'].includes(patch.siteContext)) {
      env.siteContext = patch.siteContext;
    }
    this._commitSnapshot(prev, author, 'environment.update', `Updated studio environment`, null, false);
    return deepClone(env);
  }

  updateInspectorConfig(patch = {}, author = 'user') {
    if (!this.state.inspector) {
      this.state.inspector = { enabled: true, strictness: 4, autoFix: true, referenceImage: null, lastReport: null, reports: [] };
    }
    const cfg = this.state.inspector;
    if (patch.enabled !== undefined) cfg.enabled = Boolean(patch.enabled);
    if (patch.strictness !== undefined) cfg.strictness = clamp(Math.round(Number(patch.strictness)), 1, 10, cfg.strictness);
    if (patch.autoFix !== undefined) cfg.autoFix = Boolean(patch.autoFix);
    if (patch.referenceImage !== undefined) cfg.referenceImage = patch.referenceImage ? String(patch.referenceImage).slice(0, 200) : null;
    const meta = getStrictnessMeta(cfg.strictness);
    if (this.state.agents?.inspector) {
      this.state.agents.inspector.statusDetail = `${meta.tier} strictness (${meta.level}/10)`;
    }
    this._scheduleSave();
    this.emit({ type: 'state:update', author, action: 'inspector.config', summary: `QA strictness set to ${meta.level}/10 (${meta.tier})`, state: this.getFullState() });
    return { ...deepClone(cfg), strictnessMeta: meta };
  }

  runInspector(options = {}, author = 'inspector') {
    if (!this.state.inspector) {
      this.state.inspector = { enabled: true, strictness: 4, autoFix: true, referenceImage: null, lastReport: null, reports: [] };
    }
    if (this.state.agents?.inspector) {
      this.setAgentStatus('inspector', 'inspecting', 'Running 3D QA inspection…', options.targetId || this.state.selection?.selectedId || null);
    }
    const report = runModelInspection(this, options);
    this.state.inspector.lastReport = report;
    this.state.inspector.reports = [report, ...(this.state.inspector.reports || [])].slice(0, 20);
    if (this.state.agents?.inspector) {
      this.setAgentStatus(
        'inspector',
        report.verdict === 'PASS' ? 'completed' : 'verifying',
        report.verdict === 'PASS' ? `PASS (${report.score}/100)` : `${report.flawsForMainAgent.length} flaw(s) flagged`,
        report.targetId !== 'scene' ? report.targetId : null,
      );
    }
    this._recordActivity(author, 'inspector.run', report.summary, report.targetId !== 'scene' ? report.targetId : null);
    this._scheduleSave();
    this.emit({ type: 'state:update', author, action: 'inspector.run', summary: report.summary, state: this.getFullState() });
    return report;
  }

  saveVariant(label = 'Variant A', author = 'user') {
    if (!Array.isArray(this.state.variants)) this.state.variants = [];
    const cleanLabel = String(label || 'Variant').slice(0, 24);
    const snapshot = {
      id: `var-${cleanLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      label: cleanLabel,
      savedAt: new Date().toISOString(),
      theme: this.state.theme,
      environment: deepClone(this.state.environment),
      objects: deepClone(this.state.objects),
    };
    const idx = this.state.variants.findIndex((v) => v.id === snapshot.id);
    if (idx !== -1) this.state.variants[idx] = snapshot;
    else this.state.variants.push(snapshot);
    this.state.variants = this.state.variants.slice(0, 4);
    this._scheduleSave();
    this.emit({ type: 'state:update', author, action: 'variant.save', summary: `Saved proposal "${cleanLabel}"`, state: this.getFullState() });
    return deepClone(snapshot);
  }

  loadVariant(variantId, author = 'user') {
    const v = (this.state.variants || []).find((x) => x.id === variantId || x.label === variantId);
    if (!v) throw new Error(`Variant not found: ${variantId}`);
    const prev = deepClone(this.state);
    this.state.theme = v.theme;
    this.state.environment = deepClone(v.environment);
    this.state.objects = deepClone(v.objects);
    this._commitSnapshot(prev, author, 'variant.load', `Loaded proposal "${v.label}"`, null, false);
    return this.getFullState();
  }

  setCamera(patch = {}, author = 'user') {
    if (patch.position) this.state.camera.position = sanitizeVec3(patch.position, this.state.camera.position, -40, 40);
    if (patch.target) this.state.camera.target = sanitizeVec3(patch.target, this.state.camera.target, -40, 40);
    if (patch.fov !== undefined) this.state.camera.fov = clamp(patch.fov, 18, 90, this.state.camera.fov);
    if (patch.label) this.state.camera.label = String(patch.label).slice(0, 20);
    this.emit({ type: 'camera:move', camera: deepClone(this.state.camera), author });
    return deepClone(this.state.camera);
  }

  setSelection(selectedId, selectedKind = 'object', author = 'user') {
    this.state.selection = {
      selectedId: selectedId || null,
      selectedKind: selectedKind === 'ui' ? 'ui' : 'object',
      updatedBy: author,
      updatedAt: new Date().toISOString(),
    };
    this.emit({ type: 'selection:change', selection: deepClone(this.state.selection) });
    return deepClone(this.state.selection);
  }

  addAnnotation({ targetId = null, position = [0, 1.5, 0], text = '', author = 'user' }) {
    if (!text.trim()) throw new Error('Annotation text is required');
    const prev = deepClone(this.state);
    const maxNum = this.state.annotations.reduce((m, a) => Math.max(m, a.number || 0), 0);
    const pin = {
      id: `pin-${Date.now().toString(36)}`,
      number: maxNum + 1,
      targetId: targetId || null,
      position: sanitizeVec3(position, [0, 1.5, 0], -30, 30),
      text: String(text).trim().slice(0, 280),
      author,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.state.annotations.push(pin);
    this._commitSnapshot(prev, author, 'annotation.add', `Pinned note #${pin.number}: "${pin.text.slice(0, 48)}"`, pin.targetId, false);
    return deepClone(pin);
  }

  resolveAnnotation(id, resolutionNote = '', author = 'user') {
    const pin = this.state.annotations.find((a) => a.id === id || String(a.number) === String(id));
    if (!pin) throw new Error(`Annotation not found: ${id}`);
    const prev = deepClone(this.state);
    pin.status = 'resolved';
    pin.resolvedBy = author;
    pin.resolutionNote = String(resolutionNote || '').slice(0, 200);
    pin.resolvedAt = new Date().toISOString();
    this._commitSnapshot(prev, author, 'annotation.resolve', `Resolved pin #${pin.number}`, pin.targetId, true);
    return deepClone(pin);
  }

  applyPreset(presetId, author = 'user') {
    const preset = getPresets().find((p) => p.id === presetId);
    if (!preset) throw new Error(`Unknown preset: ${presetId}`);
    const prev = deepClone(this.state);
    const next = preset.build();
    this.state = next;
    this._commitSnapshot(prev, author, 'preset.apply', `Applied preset "${preset.name}"`, null, false);
    return this.getFullState();
  }

  importScene(payload, author = 'user') {
    if (!payload || !Array.isArray(payload.objects) || !Array.isArray(payload.uiPanels)) {
      throw new Error('Invalid scene JSON: expected objects[] and uiPanels[]');
    }
    const prev = deepClone(this.state);
    this.state = {
      ...createDefaultScene(payload.theme || 'obsidian'),
      ...deepClone(payload),
    };
    this._commitSnapshot(prev, author, 'scene.import', 'Imported custom scene JSON', null, false);
    return this.getFullState();
  }

  resetScene(author = 'user') {
    const prev = deepClone(this.state);
    this.state = createDefaultScene('obsidian');
    this._commitSnapshot(prev, author, 'scene.reset', 'Reset studio to default Tri-Agent scene', null, false);
    return this.getFullState();
  }

  undo() {
    if (this.historyIndex <= 0) return { ok: false, reason: 'Already at earliest snapshot' };
    this.historyIndex -= 1;
    this.state = deepClone(this.history[this.historyIndex].state);
    this._scheduleSave();
    this.emit({
      type: 'state:update',
      author: 'user',
      action: 'history.undo',
      summary: `Undid to step ${this.historyIndex}`,
      state: this.getFullState(),
    });
    return { ok: true, index: this.historyIndex, state: this.getFullState() };
  }

  redo() {
    if (this.historyIndex >= this.history.length - 1) return { ok: false, reason: 'Already at latest snapshot' };
    this.historyIndex += 1;
    this.state = deepClone(this.history[this.historyIndex].state);
    this._scheduleSave();
    this.emit({
      type: 'state:update',
      author: 'user',
      action: 'history.redo',
      summary: `Redid to step ${this.historyIndex}`,
      state: this.getFullState(),
    });
    return { ok: true, index: this.historyIndex, state: this.getFullState() };
  }

  jumpToHistory(index) {
    const target = Number(index);
    if (!Number.isInteger(target) || target < 0 || target >= this.history.length) {
      throw new Error(`Invalid history index: ${index}`);
    }
    this.historyIndex = target;
    this.state = deepClone(this.history[target].state);
    this._scheduleSave();
    this.emit({
      type: 'state:update',
      author: 'user',
      action: 'history.jump',
      summary: `Jumped to snapshot #${target}`,
      state: this.getFullState(),
    });
    return this.getFullState();
  }

  storeScreenshot(payload) {
    if (!payload || typeof payload.dataUrl !== 'string' || !payload.dataUrl.startsWith('data:image/')) {
      return null;
    }
    this.latestScreenshot = {
      dataUrl: payload.dataUrl,
      angle: payload.angle || 'current',
      width: payload.width || 0,
      height: payload.height || 0,
      timestamp: new Date().toISOString(),
    };
    const waiter = this.screenshotWaiters.get(payload.requestId);
    if (waiter) {
      clearTimeout(waiter.timer);
      this.screenshotWaiters.delete(payload.requestId);
      waiter.resolve(this.latestScreenshot);
    }
    return this.latestScreenshot;
  }

  requestScreenshot(angle = 'current', timeoutMs = 4500) {
    const requestId = `cap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.screenshotWaiters.delete(requestId);
        resolve(this.latestScreenshot);
      }, timeoutMs);
      this.screenshotWaiters.set(requestId, { resolve, timer });
      this.emit({ type: 'capture:request', requestId, angle });
    });
  }

  dispose() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    for (const waiter of this.screenshotWaiters.values()) {
      clearTimeout(waiter.timer);
    }
    this.screenshotWaiters.clear();
  }
}
