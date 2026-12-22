import { StudioClient } from './state.js';
import { GodsEyeScene3D } from './scene3d.js';
import { microSound } from './audio-haptics.js';
import {
  renderAgentDock,
  renderLeftRail,
  renderRightRail,
  openConnectModal,
  openExportModal,
  buildPaletteCommands,
  escapeHtml,
} from './ui-panels.js';

const THEME_ORDER = ['obsidian', 'daylight', 'blueprint', 'amber'];

const client = new StudioClient();
const canvas = document.getElementById('viewport-canvas');
const overlayLayer = document.getElementById('overlay-layer');
const leftRail = document.getElementById('left-rail');
const rightRail = document.getElementById('right-rail');
const leftBody = document.getElementById('left-rail-body');
const rightBody = document.getElementById('right-rail-body');
const agentDock = document.getElementById('agent-dock');
const toastStack = document.getElementById('toast-stack');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalCard = document.getElementById('modal-card');
const paletteBackdrop = document.getElementById('palette-backdrop');
const paletteInput = document.getElementById('palette-input');
const paletteList = document.getElementById('palette-list');
const pinComposer = document.getElementById('pin-composer');
const pinTextInput = document.getElementById('pin-text-input');
const pinTargetLabel = document.getElementById('pin-target-label');

let leftTab = 'scene';
let rightTab = 'inspect';
let pendingPin = null;
let paletteItems = [];
let paletteIndex = 0;

function toast(message, accent = null) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${accent ? `<span class="author-dot" style="background:${escapeHtml(accent)}"></span>` : ''}<span>${escapeHtml(message)}</span>`;
  toastStack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const scene3d = new GodsEyeScene3D(canvas, overlayLayer, {
  onSelect: (id, kind) => {
    microSound.select();
    client.setSelection(id, kind);
    if (id && rightTab !== 'inspect') {
      rightTab = 'inspect';
      updateTabButtons();
    }
    renderAll();
  },
  onTransform: (id, kind, patch) => {
    microSound.snap();
    if (kind === 'ui') {
      client.updateUIPanel(id, { position: patch.position }).catch((e) => toast(e.message));
    } else {
      client.updateObject(id, patch).catch((e) => toast(e.message));
    }
  },
  onRequestPin: (info) => {
    pendingPin = info;
    pinTargetLabel.textContent = info.targetId || '3D space';
    pinTextInput.value = '';
    const left = Math.min(window.innerWidth - 284, Math.max(12, info.screenX + 12));
    const top = Math.min(window.innerHeight - 150, Math.max(70, info.screenY - 20));
    pinComposer.style.left = `${left}px`;
    pinComposer.style.top = `${top}px`;
    pinComposer.classList.remove('hidden');
    setTimeout(() => pinTextInput.focus(), 20);
  },
  onPinClick: (pin) => {
    leftTab = 'pins';
    leftRail.classList.remove('collapsed');
    updateTabButtons();
    renderAll();
    if (pin.targetId) {
      const isUI = client.state?.uiPanels?.some((p) => p.id === pin.targetId);
      scene3d.focusNode(pin.targetId, isUI ? 'ui' : 'object');
    }
    toast(`Pin #${pin.number}: ${pin.text}`);
  },
  onError: (msg) => toast(msg, '#F06565'),
});

const uiHandlers = {
  onSelect: (id, kind) => {
    microSound.select();
    client.setSelection(id, kind);
    renderAll();
  },
  onFocus: (id, kind) => {
    client.setSelection(id, kind);
    scene3d.focusNode(id, kind);
    renderAll();
  },
  onToggleVisibility: (id, kind) => {
    if (kind === 'ui') {
      const p = client.state?.uiPanels?.find((x) => x.id === id);
      if (p) client.updateUIPanel(id, { visible: p.visible === false });
    } else {
      const o = client.state?.objects?.find((x) => x.id === id);
      if (o) client.updateObject(id, { visible: o.visible === false });
    }
  },
  onResolvePin: (id) => {
    client.resolveAnnotation(id, 'Resolved from studio UI').then(() => toast('Annotation resolved', '#34D399'));
  },
  onUpdateObject: (id, patch) => client.updateObject(id, patch).catch((e) => toast(e.message, '#F06565')),
  onCloneObject: (obj) => {
    const pos = [obj.position[0] + 0.8, obj.position[1], obj.position[2] + 0.5];
    client.createObject({ ...obj, id: undefined, name: `${obj.name} Copy`, kind: 'model', agentId: undefined, position: pos })
      .then(() => toast(`Duplicated "${obj.name}"`));
  },
  onDeleteObject: (id) => client.deleteObject(id).then(() => toast('Object removed')),
  onGroundObject: (id) => client.groundObject(id).then(() => toast('Snapped to ground plinth', '#34D399')),
  getAnalytics: () => scene3d.getAnalytics(),
  onSaveVariant: (label) => client.saveVariant(`Variant ${label}`).then(() => toast(`Saved Variant ${label}`, '#38BDF8')),
  onLoadVariant: (id) => client.loadVariant(id).then(() => toast('Loaded design proposal')),
  onInspectorConfig: (patch) => client.updateInspectorConfig(patch).then((res) => {
    if (res?.strictnessMeta?.usageWarning) toast(res.strictnessMeta.usageWarning, '#F59E0B');
  }),
  onRunInspector: (options) => client.runInspector(options).then((r) => toast(r.verdict === 'PASS' ? `QA PASS (${r.score}/100)` : `QA: ${r.flawsForMainAgent.length} flaw(s)`, r.verdict === 'PASS' ? '#34D399' : '#F59E0B')),
  onUpdateUI: (id, patch) => client.updateUIPanel(id, patch).catch((e) => toast(e.message, '#F06565')),
  onDeleteUI: (id) => client.deleteUIPanel(id).then(() => toast('UI panel removed')),
  onAgentStatus: (agentId, status, detail, targetId) => client.setAgentStatus(agentId, status, detail, targetId),
  onBeam: (agentId, targetId) => {
    microSound.beam();
    client.emitBeam(agentId, targetId, 'inspect');
  },
  onTheme: (themeId) => client.setTheme(themeId).then(() => toast(`Theme: ${themeId}`)),
  onPreset: (presetId) => client.applyPreset(presetId).then(() => {
    const cam = client.state?.camera;
    if (cam) scene3d.moveCamera(cam);
    toast(`Preset applied`);
  }),
  onUpdateEnv: (patch) => client.updateEnvironment(patch).catch((e) => toast(e.message, '#F06565')),
  onReset: () => client.resetScene().then(() => {
    scene3d.moveCamera(client.cameraPresets.perspective);
    toast('Studio reset to default');
  }),
  onJumpHistory: (idx) => client.jumpToHistory(idx).then(() => toast(`Jumped to snapshot #${idx}`)),
  isSoundEnabled: () => microSound.enabled,
  onToggleSound: () => {
    microSound.enabled = !microSound.enabled;
    toast(microSound.enabled ? 'Subtle UI audio enabled' : 'Audio muted');
    renderAll();
  },
};

function updateTabButtons() {
  document.querySelectorAll('[data-left-tab]').forEach((b) => b.classList.toggle('active', b.dataset.leftTab === leftTab));
  document.querySelectorAll('[data-right-tab]').forEach((b) => b.classList.toggle('active', b.dataset.rightTab === rightTab));
}

function renderAll() {
  const state = client.state;
  if (!state) return;

  document.documentElement.setAttribute('data-theme', state.theme || 'obsidian');
  scene3d.syncState(state);

  const explodeBtn = document.getElementById('btn-explode');
  explodeBtn?.classList.toggle('active', Boolean(state.environment?.uiExploded));

  const demoBtn = document.getElementById('btn-demo');
  const demoLabel = document.getElementById('demo-label');
  demoBtn?.classList.toggle('active', client.demoRunning);
  if (demoLabel) demoLabel.textContent = client.demoRunning ? 'Stop Demo' : 'Live Demo';

  const meta = state.historyMeta || { index: 0, length: 1 };
  const stepEl = document.getElementById('history-step-label');
  if (stepEl) stepEl.textContent = `${meta.index}/${Math.max(0, meta.length - 1)}`;

  renderAgentDock(agentDock, state, (agent) => {
    client.setSelection(agent.objectId, 'object');
    scene3d.focusNode(agent.objectId, 'object');
    microSound.select();
    renderAll();
  });
  renderLeftRail(leftBody, state, leftTab, uiHandlers);
  renderRightRail(rightBody, state, rightTab, uiHandlers);
}

// Subscribe to live server updates
client.on((event) => {
  if (event.type === 'connection') {
    const badge = document.getElementById('connection-badge');
    const txt = document.getElementById('connection-text');
    badge?.classList.toggle('live', event.connected);
    badge?.classList.toggle('offline', !event.connected);
    if (txt) txt.textContent = event.connected ? 'Live Sync' : 'Reconnecting';
    return;
  }
  if (event.type === 'state') {
    renderAll();
    if (event.author && event.author !== 'user' && event.author !== 'system' && event.summary) {
      const col = client.state?.agents?.[event.author]?.color || '#38BDF8';
      toast(event.summary, col);
    }
    return;
  }
  if (event.type === 'agent:status') {
    renderAll();
    return;
  }
  if (event.type === 'selection') {
    renderAll();
    return;
  }
  if (event.type === 'beam') {
    microSound.beam();
    scene3d.spawnBeam(event.beam);
    return;
  }
  if (event.type === 'camera:move') {
    scene3d.moveCamera(event.camera);
    return;
  }
  if (event.type === 'demo:status') {
    renderAll();
    toast(event.running ? 'Multi-agent demo started' : 'Demo stopped');
    return;
  }
  if (event.type === 'capture:request') {
    const shot = scene3d.captureView(event.angle, client.cameraPresets);
    client.sendWS({ type: 'capture:response', requestId: event.requestId, ...shot });
  }
});

// Wire topbar tools
document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    scene3d.setToolMode(btn.dataset.tool);
  });
});

document.getElementById('toggle-left-btn')?.addEventListener('click', () => leftRail.classList.toggle('collapsed'));
document.getElementById('toggle-right-btn')?.addEventListener('click', () => rightRail.classList.toggle('collapsed'));

document.querySelectorAll('[data-left-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    leftTab = btn.dataset.leftTab;
    updateTabButtons();
    renderAll();
  });
});
document.querySelectorAll('[data-right-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    rightTab = btn.dataset.rightTab;
    updateTabButtons();
    renderAll();
  });
});

document.getElementById('btn-explode')?.addEventListener('click', () => {
  const cur = Boolean(client.state?.environment?.uiExploded);
  client.updateEnvironment({ uiExploded: !cur });
});

document.getElementById('btn-demo')?.addEventListener('click', () => {
  client.toggleDemo().catch((e) => toast(e.message, '#F06565'));
});

document.getElementById('btn-theme-cycle')?.addEventListener('click', () => {
  const idx = THEME_ORDER.indexOf(client.state?.theme || 'obsidian');
  const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
  client.setTheme(next);
});

document.getElementById('btn-undo')?.addEventListener('click', () => client.undo());
document.getElementById('btn-redo')?.addEventListener('click', () => client.redo());

document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const preset = client.cameraPresets[btn.dataset.cam];
    if (preset) scene3d.moveCamera(preset);
  });
});

// Add / Import footer buttons
document.getElementById('btn-add-object')?.addEventListener('click', () => {
  const shapes = ['octahedron', 'torusKnot', 'icosahedron', 'dodecahedron', 'sphere', 'box', 'torus', 'beacon'];
  const colors = ['#38BDF8', '#E07A5F', '#34D399', '#F4A261', '#CBD5E1'];
  const pick = shapes[Math.floor(Math.random() * shapes.length)];
  const col = colors[Math.floor(Math.random() * colors.length)];
  const x = Number(((Math.random() - 0.5) * 4.2).toFixed(2));
  const z = Number(((Math.random() - 0.5) * 2.2).toFixed(2));
  client.createObject({
    name: `${pick[0].toUpperCase()}${pick.slice(1)} Artifact`,
    geometry: pick,
    position: [x, 1.35, z],
    scale: [0.55, 0.55, 0.55],
    color: col,
    metalness: 0.72,
    roughness: 0.22,
    emissive: col,
    emissiveIntensity: 0.16,
  }).then(() => toast(`Spawned ${pick} 3D object`));
});

document.getElementById('btn-add-panel')?.addEventListener('click', () => {
  const count = client.state?.uiPanels?.length || 0;
  client.createUIPanel({
    name: `Spatial Card ${count + 1}`,
    title: `Live Component ${count + 1}`,
    subtitle: 'Customizable via studio & MCP',
    badge: 'NEW',
    layer: count,
    position: [Number(((count % 3) - 1) * 1.4), 1.85, 2.7],
    metrics: [
      { label: 'Layer', value: `Z${count}` },
      { label: 'Mode', value: 'Live' },
    ],
  }).then(() => toast('Spawned new UI panel'));
});

const fileInput = document.getElementById('file-import-input');
document.getElementById('btn-import-file')?.addEventListener('click', () => fileInput?.click());
fileInput?.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) handleDroppedFile(file);
  fileInput.value = '';
});

function handleDroppedFile(file) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.json')) {
    file.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt);
        client.importScene(parsed).then(() => toast(`Imported scene "${file.name}"`));
      } catch (err) {
        toast(`Invalid JSON: ${err.message}`, '#F06565');
      }
    });
    return;
  }
  if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
    toast(`Loading 3D model ${file.name}…`);
    scene3d.loadGLBFile(file, (payload) => {
      client.createObject(payload).then(() => toast(`Added ${file.name} to studio`, '#34D399'));
    });
    return;
  }
  toast('Unsupported file type. Drop .glb, .gltf, or .json', '#F06565');
}

// Drag-and-drop viewport
const dropOverlay = document.getElementById('drop-overlay');
let dragCounter = 0;
window.addEventListener('dragenter', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    dragCounter += 1;
    dropOverlay.classList.remove('hidden');
  }
});
window.addEventListener('dragleave', () => {
  dragCounter = Math.max(0, dragCounter - 1);
  if (dragCounter === 0) dropOverlay.classList.add('hidden');
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragCounter = 0;
  dropOverlay.classList.add('hidden');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleDroppedFile(file);
});

// Modals
function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalBackdrop.setAttribute('aria-hidden', 'true');
}
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

function showConnectModal() {
  modalBackdrop.classList.remove('hidden');
  modalBackdrop.setAttribute('aria-hidden', 'false');
  openConnectModal(modalCard, client.state, {
    onClose: closeModal,
    onCopy: (text, label) => {
      navigator.clipboard?.writeText(text).then(() => toast(label, '#34D399')).catch(() => toast('Press Ctrl+C to copy'));
    },
    onBeam: (agentId, targetId) => {
      microSound.beam();
      client.emitBeam(agentId, targetId, 'inspect');
      toast(`Fired beam from ${agentId}`);
    },
    onRegisterAgent: (payload) => {
      client.registerAgent(payload).then(() => toast(`Registered ${payload.name}`, payload.color));
    },
  });
}

function showExportModal() {
  modalBackdrop.classList.remove('hidden');
  modalBackdrop.setAttribute('aria-hidden', 'false');
  openExportModal(modalCard, {
    onClose: closeModal,
    onExportGLB: async () => {
      try {
        const blob = await scene3d.exportGLB();
        downloadBlob(blob, 'gods-eye-scene.glb');
        toast('Exported gods-eye-scene.glb', '#34D399');
      } catch (err) {
        toast(`GLB export failed: ${err.message}`, '#F06565');
      }
    },
    onExportPNG: () => {
      const shot = scene3d.captureView('current', client.cameraPresets);
      fetch(shot.dataUrl).then((r) => r.blob()).then((blob) => {
        downloadBlob(blob, 'gods-eye-viewport.png');
        toast('Saved viewport PNG', '#34D399');
      });
    },
    onExportJSON: () => {
      const blob = new Blob([JSON.stringify(client.state, null, 2)], { type: 'application/json' });
      downloadBlob(blob, 'gods-eye-scene.json');
      toast('Exported scene JSON', '#34D399');
    },
    onExportCSS: async () => {
      const css = await client.fetchTokensCSS();
      downloadBlob(new Blob([css], { type: 'text/css' }), 'gods-eye-tokens.css');
      toast('Exported CSS design tokens', '#34D399');
    },
  });
}

document.getElementById('btn-connect')?.addEventListener('click', showConnectModal);
document.getElementById('btn-export')?.addEventListener('click', showExportModal);

// Inline Pin Composer
document.getElementById('pin-cancel-btn')?.addEventListener('click', () => {
  pendingPin = null;
  pinComposer.classList.add('hidden');
});
document.getElementById('pin-save-btn')?.addEventListener('click', () => {
  const txt = pinTextInput.value.trim();
  if (!pendingPin || !txt) return;
  client.addAnnotation({ targetId: pendingPin.targetId, position: pendingPin.position, text: txt })
    .then(() => {
      pendingPin = null;
      pinComposer.classList.add('hidden');
      leftTab = 'pins';
      updateTabButtons();
      toast('Dropped spatial pin for AI agents', '#38BDF8');
    });
});

// Command Palette (Cmd/Ctrl+K)
function openPalette() {
  paletteBackdrop.classList.remove('hidden');
  paletteBackdrop.setAttribute('aria-hidden', 'false');
  paletteInput.value = '';
  paletteIndex = 0;
  renderPalette();
  setTimeout(() => paletteInput.focus(), 10);
}
function closePalette() {
  paletteBackdrop.classList.add('hidden');
  paletteBackdrop.setAttribute('aria-hidden', 'true');
}
function renderPalette() {
  const q = paletteInput.value.trim().toLowerCase();
  const all = buildPaletteCommands(client.state, {
    toggleExplode: () => client.updateEnvironment({ uiExploded: !client.state?.environment?.uiExploded }),
    toggleDemo: () => client.toggleDemo(),
    openConnect: showConnectModal,
    openExport: showExportModal,
    addObject: () => document.getElementById('btn-add-object')?.click(),
    addPanel: () => document.getElementById('btn-add-panel')?.click(),
    undo: () => client.undo(),
    redo: () => client.redo(),
    setTheme: (id) => client.setTheme(id),
    applyPreset: (id) => client.applyPreset(id),
    focusNode: (id, kind) => {
      client.setSelection(id, kind);
      scene3d.focusNode(id, kind);
    },
  });
  paletteItems = q ? all.filter((c) => `${c.label} ${c.meta}`.toLowerCase().includes(q)) : all;
  paletteIndex = Math.min(paletteIndex, Math.max(0, paletteItems.length - 1));
  paletteList.innerHTML = paletteItems.length === 0
    ? '<div class="empty-note">No matching commands</div>'
    : paletteItems
        .map(
          (c, i) => `
      <button class="palette-item ${i === paletteIndex ? 'active' : ''}" type="button" data-pidx="${i}">
        <span>${escapeHtml(c.label)}</span>
        <small>${escapeHtml(c.meta)}</small>
      </button>`,
        )
        .join('');
  paletteList.querySelectorAll('[data-pidx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = paletteItems[Number(btn.dataset.pidx)];
      closePalette();
      cmd?.run();
    });
  });
}

document.getElementById('btn-palette')?.addEventListener('click', openPalette);
paletteBackdrop.addEventListener('click', (e) => {
  if (e.target === paletteBackdrop) closePalette();
});
paletteInput.addEventListener('input', () => {
  paletteIndex = 0;
  renderPalette();
});
paletteInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    paletteIndex = (paletteIndex + 1) % Math.max(1, paletteItems.length);
    renderPalette();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    paletteIndex = (paletteIndex - 1 + paletteItems.length) % Math.max(1, paletteItems.length);
    renderPalette();
  } else if (e.key === 'Enter' && paletteItems[paletteIndex]) {
    e.preventDefault();
    const cmd = paletteItems[paletteIndex];
    closePalette();
    cmd.run();
  } else if (e.key === 'Escape') {
    closePalette();
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (paletteBackdrop.classList.contains('hidden')) openPalette();
    else closePalette();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) client.redo();
    else client.undo();
    return;
  }
  if (e.key === 'Escape') {
    closeModal();
    closePalette();
    pinComposer.classList.add('hidden');
    return;
  }
  if (typing) return;

  const toolMap = { q: 'select', w: 'translate', e: 'rotate', r: 'scale', a: 'annotate' };
  const lower = e.key.toLowerCase();
  if (toolMap[lower]) {
    document.querySelector(`[data-tool="${toolMap[lower]}"]`)?.click();
  } else if (lower === 'x') {
    document.getElementById('btn-explode')?.click();
  } else if (e.key === '[') {
    leftRail.classList.toggle('collapsed');
  } else if (e.key === ']') {
    rightRail.classList.toggle('collapsed');
  }
});

// Start!
client.connect().then(() => {
  // Upload an initial snapshot shortly after boot so MCP capture_view works immediately
  setTimeout(() => {
    const shot = scene3d.captureView('current', client.cameraPresets);
    client.sendWS({ type: 'capture:response', requestId: 'init', ...shot });
  }, 1200);
});
