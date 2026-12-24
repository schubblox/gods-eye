/**
 * Studio UI panels, inspectors, modals, and command palette for God's Eye.
 */

import { SPARKLE_SMASH_DEFAULTS, SPARKLE_SMASH_PRESETS } from './models/sparkle-smash.js';

const GEOMETRY_OPTIONS = [
  'sparkleSmash', 'classroom', 'nature', 'capsule', 'arch', 'latheVase', 'massingBlock', 'plane',
  'sentinel', 'gyro', 'monolith', 'beacon', 'pedestal',
  'torusKnot', 'octahedron', 'icosahedron', 'dodecahedron',
  'sphere', 'box', 'cylinder', 'torus', 'cone',
];

const AGENT_STATUS_OPTIONS = ['idle', 'thinking', 'inspecting', 'editing', 'verifying', 'completed', 'error'];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(n) {
  const num = Number(n);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
}

function authorColor(state, author) {
  if (state?.agents?.[author]) return state.agents[author].color;
  if (author === 'user') return '#94A3B8';
  return '#64748B';
}

function authorLabel(state, author) {
  if (state?.agents?.[author]) return state.agents[author].name;
  if (author === 'user') return 'You';
  return 'System';
}

function makeVec3Row(label, vec, dataKey) {
  const vals = Array.isArray(vec) ? vec : [0, 0, 0];
  return `
    <div class="field">
      <span class="field-label">${escapeHtml(label)}</span>
      <div class="vec3-grid">
        ${['X', 'Y', 'Z']
          .map(
            (axis, idx) => `
          <div class="vec-cell">
            <span class="vec-axis">${axis}</span>
            <input class="vec-input" type="number" step="0.1" value="${fmtNum(vals[idx])}" data-vec="${dataKey}" data-axis="${idx}" />
          </div>`,
          )
          .join('')}
      </div>
    </div>
  `;
}

function makeRangeRow(label, value, min, max, step, dataKey) {
  return `
    <div class="field">
      <div class="field-row">
        <span class="field-label">${escapeHtml(label)}</span>
        <span class="field-val" data-val-for="${dataKey}">${Number(value ?? 0).toFixed(2)}</span>
      </div>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${value ?? 0}" data-range="${dataKey}" />
    </div>
  `;
}

export function renderAgentDock(el, state, onFocusAgent) {
  if (!state) return;
  const selId = state.selection?.selectedId;
  const agents = Object.values(state.agents || {});
  el.innerHTML = agents
    .map((a) => {
      const busy = ['thinking', 'inspecting', 'editing', 'verifying'].includes(a.status);
      const isSelected = selId === a.objectId;
      return `
        <button class="agent-chip ${isSelected ? 'selected' : ''}" type="button" data-agent-focus="${escapeHtml(a.id)}" title="${escapeHtml(a.name)} — ${escapeHtml(a.statusDetail || a.role)}">
          <span class="agent-dot ${busy ? 'busy' : ''}" style="background:${escapeHtml(a.color)}"></span>
          <span>${escapeHtml(a.shortName || a.name)}</span>
          <span class="agent-state-txt">${escapeHtml(a.status)}</span>
        </button>
      `;
    })
    .join('');

  el.querySelectorAll('[data-agent-focus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const agent = state.agents[btn.dataset.agentFocus];
      if (agent) onFocusAgent(agent);
    });
  });
}

export function renderLeftRail(container, state, activeTab, handlers) {
  if (!state) {
    container.innerHTML = '<div class="empty-note">Connecting to God\'s Eye studio server…</div>';
    return;
  }

  const pinsOpen = (state.annotations || []).filter((p) => p.status !== 'resolved').length;
  const badge = document.getElementById('pins-count');
  if (badge) badge.textContent = String(pinsOpen);

  const sel = state.selection || {};

  if (activeTab === 'scene') {
    const agents = state.objects.filter((o) => o.kind === 'agent');
    const models = state.objects.filter((o) => o.kind !== 'agent');
    const rowHtml = (o) => `
      <div class="tree-row ${sel.selectedKind === 'object' && sel.selectedId === o.id ? 'selected' : ''}" data-select-id="${escapeHtml(o.id)}" data-select-kind="object">
        <div class="tree-row-main">
          <span class="node-swatch ${o.kind === 'agent' ? 'round' : ''}" style="background:${escapeHtml(o.color)}"></span>
          <div class="tree-row-text">
            <span class="tree-row-title">${escapeHtml(o.name)}</span>
            <span class="tree-row-sub">${escapeHtml(o.geometry)}${o.agentId ? ` · ${escapeHtml(state.agents[o.agentId]?.status || 'idle')}` : ''}</span>
          </div>
        </div>
        <button class="vis-btn" type="button" data-toggle-vis="${escapeHtml(o.id)}" data-vis-kind="object" title="${o.visible === false ? 'Show' : 'Hide'}">
          ${o.visible === false ? '○' : '●'}
        </button>
      </div>
    `;

    container.innerHTML = `
      <div class="section-label">AI Agent Avatars (${agents.length})</div>
      ${agents.map(rowHtml).join('')}
      <div class="section-label">3D Scene Models (${models.length})</div>
      ${models.map(rowHtml).join('')}
    `;
  } else if (activeTab === 'ui') {
    const sorted = [...(state.uiPanels || [])].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0));
    container.innerHTML = `
      <div class="section-label">Spatial UI Layer Stack (${sorted.length})</div>
      ${sorted
        .map(
          (p) => `
        <div class="tree-row ${sel.selectedKind === 'ui' && sel.selectedId === p.id ? 'selected' : ''}" data-select-id="${escapeHtml(p.id)}" data-select-kind="ui">
          <div class="tree-row-main">
            <span class="node-swatch" style="background:${escapeHtml(p.accentColor)}"></span>
            <div class="tree-row-text">
              <span class="tree-row-title">${escapeHtml(p.name)}</span>
              <span class="tree-row-sub">Z:${p.layer ?? 0} · &lt;${escapeHtml(p.component)} /&gt;</span>
            </div>
          </div>
          <button class="vis-btn" type="button" data-toggle-vis="${escapeHtml(p.id)}" data-vis-kind="ui" title="${p.visible === false ? 'Show' : 'Hide'}">
            ${p.visible === false ? '○' : '●'}
          </button>
        </div>`,
        )
        .join('')}
      <div class="empty-note">Toggle <strong>UI Stack</strong> in the top bar to explode layers along Z so agents can inspect depth &amp; overlap.</div>
    `;
  } else {
    const pins = state.annotations || [];
    container.innerHTML = pins.length === 0
      ? '<div class="empty-note">Select the <strong>Pin</strong> tool (or hold Alt + Click on any 3D object or UI card) to leave a spatial note for Claude Code, Antigravity, or Codex.</div>'
      : pins
          .map(
            (pin) => `
        <div class="pin-card ${pin.status === 'resolved' ? 'resolved' : ''}">
          <div class="pin-head">
            <span class="pin-badge ${pin.status === 'resolved' ? 'resolved' : ''}">#${pin.number}</span>
            <span class="mono-tag">${escapeHtml(pin.targetId || 'space')}</span>
          </div>
          <div class="pin-text">${escapeHtml(pin.text)}</div>
          <div class="field-row">
            <span class="field-val">${escapeHtml(authorLabel(state, pin.author))}</span>
            ${
              pin.status !== 'resolved'
                ? `<button class="ghost-btn sm" type="button" data-resolve-pin="${escapeHtml(pin.id)}">Resolve</button>`
                : `<span class="field-val">✓ resolved</span>`
            }
          </div>
        </div>`,
          )
          .join('');
  }

  container.querySelectorAll('[data-select-id]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('[data-toggle-vis]')) return;
      handlers.onSelect(row.dataset.selectId, row.dataset.selectKind);
    });
    row.addEventListener('dblclick', () => {
      handlers.onFocus(row.dataset.selectId, row.dataset.selectKind);
    });
  });

  container.querySelectorAll('[data-toggle-vis]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      handlers.onToggleVisibility(btn.dataset.toggleVis, btn.dataset.visKind);
    });
  });

  container.querySelectorAll('[data-resolve-pin]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onResolvePin(btn.dataset.resolvePin));
  });
}

export function renderRightRail(container, state, activeTab, handlers) {
  if (!state) {
    container.innerHTML = '<div class="empty-note">Waiting for studio state…</div>';
    return;
  }

  if (activeTab === 'inspect') {
    const sel = state.selection || {};
    if (sel.selectedKind === 'ui') {
      const panel = state.uiPanels.find((p) => p.id === sel.selectedId);
      if (!panel) {
        container.innerHTML = '<div class="empty-note">Select a 3D object, agent avatar, or UI panel to inspect and live-edit it.</div>';
        return;
      }
      container.innerHTML = `
        <div class="inspector-group">
          <div class="inspector-head">
            <span class="inspector-title">UI Panel</span>
            <span class="mono-tag">${escapeHtml(panel.id)}</span>
          </div>
          <div class="field">
            <span class="field-label">Panel Name</span>
            <input class="text-input" type="text" value="${escapeHtml(panel.name)}" data-ui-field="name" />
          </div>
          <div class="field">
            <span class="field-label">Title</span>
            <input class="text-input" type="text" value="${escapeHtml(panel.title)}" data-ui-field="title" />
          </div>
          <div class="field">
            <span class="field-label">Subtitle</span>
            <input class="text-input" type="text" value="${escapeHtml(panel.subtitle)}" data-ui-field="subtitle" />
          </div>
          <div class="field-row">
            <div class="field" style="flex:1">
              <span class="field-label">Badge</span>
              <input class="text-input" type="text" value="${escapeHtml(panel.badge)}" data-ui-field="badge" />
            </div>
            <div class="field" style="width:72px">
              <span class="field-label">Layer Z</span>
              <input class="text-input" type="number" min="0" max="12" value="${panel.layer ?? 0}" data-ui-field="layer" />
            </div>
          </div>
        </div>
        <div class="inspector-group">
          <span class="inspector-title">Style Tokens</span>
          <div class="field">
            <span class="field-label">Accent Color</span>
            <div class="color-row">
              <input class="color-input" type="color" value="${escapeHtml(panel.accentColor)}" data-ui-color="accentColor" />
              <input class="text-input" type="text" value="${escapeHtml(panel.accentColor)}" data-ui-field="accentColor" />
            </div>
          </div>
          <div class="field">
            <span class="field-label">Surface Color</span>
            <div class="color-row">
              <input class="color-input" type="color" value="${escapeHtml(panel.surfaceColor)}" data-ui-color="surfaceColor" />
              <input class="text-input" type="text" value="${escapeHtml(panel.surfaceColor)}" data-ui-field="surfaceColor" />
            </div>
          </div>
          <div class="field">
            <span class="field-label">Text Color</span>
            <div class="color-row">
              <input class="color-input" type="color" value="${escapeHtml(panel.textColor)}" data-ui-color="textColor" />
              <input class="text-input" type="text" value="${escapeHtml(panel.textColor)}" data-ui-field="textColor" />
            </div>
          </div>
          ${makeRangeRow('Border Radius', panel.borderRadius, 0, 36, 1, 'ui:borderRadius')}
          ${makeRangeRow('Padding', panel.padding, 8, 40, 1, 'ui:padding')}
          ${makeRangeRow('Opacity', panel.opacity, 0.2, 1, 0.02, 'ui:opacity')}
        </div>
        <div class="inspector-group">
          <span class="inspector-title">Spatial Transform</span>
          ${makeVec3Row('Position', panel.position, 'ui:position')}
          <div class="btn-pair" style="margin-top:6px">
            <button class="rail-action-btn" type="button" id="btn-focus-node">Focus</button>
            <button class="danger-btn" type="button" id="btn-delete-node">Delete</button>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-ui-field]').forEach((input) => {
        input.addEventListener('change', () => {
          const key = input.dataset.uiField;
          const val = key === 'layer' ? Number(input.value) : input.value;
          handlers.onUpdateUI(panel.id, { [key]: val });
        });
      });
      container.querySelectorAll('[data-ui-color]').forEach((input) => {
        input.addEventListener('change', () => {
          handlers.onUpdateUI(panel.id, { [input.dataset.uiColor]: input.value });
        });
      });
      container.querySelectorAll('[data-range^="ui:"]').forEach((input) => {
        const key = input.dataset.range.slice(3);
        input.addEventListener('input', () => {
          const lbl = container.querySelector(`[data-val-for="${input.dataset.range}"]`);
          if (lbl) lbl.textContent = Number(input.value).toFixed(2);
        });
        input.addEventListener('change', () => {
          handlers.onUpdateUI(panel.id, { [key]: Number(input.value) });
        });
      });
      container.querySelectorAll('[data-vec="ui:position"]').forEach((input) => {
        input.addEventListener('change', () => {
          const next = [...panel.position];
          next[Number(input.dataset.axis)] = Number(input.value);
          handlers.onUpdateUI(panel.id, { position: next });
        });
      });
      container.querySelector('#btn-focus-node')?.addEventListener('click', () => handlers.onFocus(panel.id, 'ui'));
      container.querySelector('#btn-delete-node')?.addEventListener('click', () => handlers.onDeleteUI(panel.id));
      return;
    }

    const obj = state.objects.find((o) => o.id === sel.selectedId);
    if (!obj) {
      container.innerHTML = '<div class="empty-note">Click any 3D model, agent avatar, or UI panel in the canvas to inspect and customize it live.</div>';
      return;
    }
    const agent = obj.agentId ? state.agents[obj.agentId] : null;
    const isTruck = obj.geometry === 'sparkleSmash';
    const sp = isTruck ? { ...SPARKLE_SMASH_DEFAULTS, ...(obj.metadata?.params || {}) } : null;
    const truckSectionHtml = isTruck
      ? `
      <div class="inspector-group">
        <div class="inspector-head">
          <span class="inspector-title">Sparkle Smash Live Customizer</span>
          <span class="mono-tag">LIVE</span>
        </div>
        <span class="field-label">Paint Presets</span>
        <div class="theme-grid">
          ${Object.entries(SPARKLE_SMASH_PRESETS)
            .map(
              ([pid, preset]) => `
            <button class="theme-swatch ${sp.paintPreset === pid ? 'active' : ''}" type="button" data-truck-preset="${pid}">
              <span class="swatch-dot" style="background:linear-gradient(135deg,${preset.frontColor},${preset.midColor},${preset.rearColor})"></span>
              <span>${escapeHtml(preset.label.split(' ')[0])}</span>
            </button>`,
            )
            .join('')}
        </div>
        ${makeRangeRow('Jump Pitch (°)', sp.jumpPitch, -20, 35, 1, 'sp:jumpPitch')}
        ${makeRangeRow('Wheel Scale', sp.wheelScale, 0.7, 1.38, 0.02, 'sp:wheelScale')}
        ${makeRangeRow('Suspension Lift', sp.bodyLift, -0.25, 0.55, 0.02, 'sp:bodyLift')}
        ${makeRangeRow('Horn Scale', sp.hornScale, 0.4, 1.85, 0.05, 'sp:hornScale')}
        ${makeRangeRow('Wheel Spin', sp.wheelSpin, -2.5, 3.0, 0.05, 'sp:wheelSpin')}
        ${makeRangeRow('Suspension Bounce', sp.suspensionBounce, 0, 2.0, 0.05, 'sp:suspensionBounce')}
        ${makeRangeRow('Horn Glow', sp.hornGlow, 0, 2.0, 0.05, 'sp:hornGlow')}
        ${makeRangeRow('Body Clearcoat', sp.clearcoat, 0, 1, 0.04, 'sp:clearcoat')}
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Livery &amp; Part Colors</span>
        <div class="theme-grid">
          ${[
            ['frontColor', 'Front Pink'],
            ['midColor', 'Mid Purple'],
            ['rearColor', 'Rear Blue'],
            ['snoutColor', 'Snout'],
            ['maneColorA', 'Mane Start'],
            ['maneColorB', 'Mane End'],
            ['tailColor', 'Tail'],
            ['hornColor', 'Horn'],
            ['rimRingColor', 'Rim Ring'],
            ['shockColor', 'Shocks'],
          ]
            .map(
              ([k, lbl]) => `
            <label class="field" style="gap:3px;cursor:pointer">
              <span class="field-label" style="font-size:10.5px">${lbl}</span>
              <input class="color-input" type="color" value="${escapeHtml(sp[k])}" data-sp-color="${k}" style="width:100%;height:24px" />
            </label>`,
            )
            .join('')}
        </div>
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Truck Parts</span>
        ${[
          ['headlights', 'Glowing Headlights'],
          ['showMane', 'Flowing Mane'],
          ['showTail', 'Curly Unicorn Tail'],
          ['showExhaust', 'Chrome Exhaust Pipes'],
          ['showDecals', 'Sparkle SMASH Decals'],
        ]
          .map(
            ([k, lbl]) => `
          <div class="toggle-row">
            <span class="field-label">${lbl}</span>
            <button class="switch ${sp[k] ? 'on' : ''}" type="button" data-sp-toggle="${k}" aria-label="Toggle ${lbl}"></button>
          </div>`,
          )
          .join('')}
      </div>`
      : '';
    container.innerHTML = `
      <div class="inspector-group">
        <div class="inspector-head">
          <span class="inspector-title">${agent ? 'Agent 3D Avatar' : isTruck ? 'Custom 3D Vehicle' : '3D Object'}</span>
          <span class="mono-tag">${escapeHtml(obj.id)}</span>
        </div>
        <div class="field">
          <span class="field-label">Name</span>
          <input class="text-input" type="text" value="${escapeHtml(obj.name)}" data-obj-field="name" />
        </div>
        ${
          obj.kind !== 'glb'
            ? `
        <div class="field">
          <span class="field-label">3D Model / Geometry</span>
          <select class="select-input" data-obj-field="geometry">
            ${GEOMETRY_OPTIONS.map((g) => `<option value="${g}" ${obj.geometry === g ? 'selected' : ''}>${g}</option>`).join('')}
          </select>
        </div>`
            : ''
        }
        ${
          agent
            ? `
        <div class="field">
          <span class="field-label">Simulate Agent State</span>
          <div class="field-row">
            <select class="select-input" id="agent-status-select">
              ${AGENT_STATUS_OPTIONS.map((s) => `<option value="${s}" ${agent.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <button class="rail-action-btn" type="button" id="btn-fire-beam" style="white-space:nowrap">Beam</button>
          </div>
          <span class="field-val" style="white-space:normal;line-height:1.35">${escapeHtml(agent.role)}</span>
        </div>`
            : ''
        }
      </div>
      ${truckSectionHtml}
      <div class="inspector-group">
        <span class="inspector-title">Transform</span>
        ${makeVec3Row('Position', obj.position, 'obj:position')}
        ${makeVec3Row('Rotation (rad)', obj.rotation, 'obj:rotation')}
        ${makeVec3Row('Scale', obj.scale, 'obj:scale')}
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Material &amp; PBR Library</span>
        <div class="chip-strip">
          ${Object.entries(state.materialPresets || {})
            .map(
              ([mpId, mp]) => `<button class="mini-chip ${obj.materialPreset === mpId ? 'active' : ''}" type="button" data-mat-preset="${escapeHtml(mpId)}">${escapeHtml(mp.label.split(' ')[0])}</button>`,
            )
            .join('')}
        </div>
        <div class="field">
          <span class="field-label">Base Color</span>
          <div class="color-row">
            <input class="color-input" type="color" value="${escapeHtml(obj.color)}" data-obj-color="color" />
            <input class="text-input" type="text" value="${escapeHtml(obj.color)}" data-obj-field="color" />
          </div>
        </div>
        ${makeRangeRow('Metalness', obj.metalness, 0, 1, 0.02, 'obj:metalness')}
        ${makeRangeRow('Roughness', obj.roughness, 0, 1, 0.02, 'obj:roughness')}
        ${makeRangeRow('Emissive Glow', obj.emissiveIntensity, 0, 2.5, 0.05, 'obj:emissiveIntensity')}
        ${makeRangeRow('Opacity', obj.opacity, 0.1, 1, 0.02, 'obj:opacity')}
        ${makeRangeRow('Float Speed', obj.floatSpeed, 0, 3, 0.05, 'obj:floatSpeed')}
        ${makeRangeRow('Spin Speed', obj.spinSpeed, -2.5, 2.5, 0.05, 'obj:spinSpeed')}
        <div class="toggle-row">
          <span class="field-label">Wireframe</span>
          <button class="switch ${obj.wireframe ? 'on' : ''}" type="button" id="toggle-wireframe" aria-label="Toggle wireframe"></button>
        </div>
      </div>
      ${
        !agent && obj.id !== 'stage-plinth'
          ? (() => {
              const m = obj.modifiers || {};
              return `
      <div class="inspector-group">
        <span class="inspector-title">Modifiers (Non-Destructive)</span>
        <div class="chip-strip">
          <button class="mini-chip ${m.mirrorX ? 'active' : ''}" type="button" data-mod-toggle="mirrorX">Mirror X</button>
          <button class="mini-chip ${m.mirrorY ? 'active' : ''}" type="button" data-mod-toggle="mirrorY">Mirror Y</button>
          <button class="mini-chip ${m.mirrorZ ? 'active' : ''}" type="button" data-mod-toggle="mirrorZ">Mirror Z</button>
          <button class="mini-chip ${m.wireframeCage ? 'active' : ''}" type="button" data-mod-toggle="wireframeCage">Wire Cage</button>
          <button class="mini-chip ${m.flatShading ? 'active' : ''}" type="button" data-mod-toggle="flatShading">Flat Normals</button>
        </div>
        <div class="field">
          <span class="field-label">Array Mode</span>
          <select class="select-input" id="mod-array-mode">
            ${['none', 'linear', 'radial'].map((mode) => `<option value="${mode}" ${(m.arrayMode || 'none') === mode ? 'selected' : ''}>${mode}</option>`).join('')}
          </select>
        </div>
        ${makeRangeRow('Array Count', m.arrayCount || 1, 1, 12, 1, 'mod:arrayCount')}
        ${makeRangeRow('Array Spacing', m.arrayRadius || 1.8, 0.5, 6, 0.1, 'mod:arrayRadius')}
        ${makeRangeRow('Displace Noise', m.displaceAmp || 0, 0, 0.5, 0.02, 'mod:displaceAmp')}
        ${makeRangeRow('Twist Deform', m.twistAngle || 0, -3.1, 3.1, 0.08, 'mod:twistAngle')}
      </div>`;
            })()
          : ''
      }
      <div class="inspector-group">
        <div class="btn-pair">
          <button class="rail-action-btn" type="button" id="btn-focus-node">Focus</button>
          <button class="rail-action-btn" type="button" id="btn-ground-node">Snap Ground</button>
        </div>
        <div class="btn-pair">
          <button class="rail-action-btn" type="button" id="btn-clone-node">Duplicate</button>
          <button class="danger-btn" type="button" id="btn-delete-node">Delete</button>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-obj-field]').forEach((el) => {
      el.addEventListener('change', () => {
        handlers.onUpdateObject(obj.id, { [el.dataset.objField]: el.value });
      });
    });
    container.querySelectorAll('[data-obj-color]').forEach((el) => {
      el.addEventListener('change', () => {
        handlers.onUpdateObject(obj.id, { [el.dataset.objColor]: el.value });
      });
    });
    container.querySelectorAll('[data-range^="obj:"]').forEach((input) => {
      const key = input.dataset.range.slice(4);
      input.addEventListener('input', () => {
        const lbl = container.querySelector(`[data-val-for="${input.dataset.range}"]`);
        if (lbl) lbl.textContent = Number(input.value).toFixed(2);
      });
      input.addEventListener('change', () => {
        handlers.onUpdateObject(obj.id, { [key]: Number(input.value) });
      });
    });
    container.querySelectorAll('[data-vec^="obj:"]').forEach((input) => {
      const key = input.dataset.vec.slice(4);
      input.addEventListener('change', () => {
        const next = [...obj[key]];
        next[Number(input.dataset.axis)] = Number(input.value);
        handlers.onUpdateObject(obj.id, { [key]: next });
      });
    });
    container.querySelector('#toggle-wireframe')?.addEventListener('click', () => {
      handlers.onUpdateObject(obj.id, { wireframe: !obj.wireframe });
    });
    container.querySelector('#btn-focus-node')?.addEventListener('click', () => handlers.onFocus(obj.id, 'object'));
    container.querySelector('#btn-ground-node')?.addEventListener('click', () => handlers.onGroundObject(obj.id));
    container.querySelector('#btn-clone-node')?.addEventListener('click', () => handlers.onCloneObject(obj));
    container.querySelector('#btn-delete-node')?.addEventListener('click', () => handlers.onDeleteObject(obj.id));

    container.querySelectorAll('[data-mat-preset]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onUpdateObject(obj.id, { materialPreset: btn.dataset.matPreset }));
    });
    const curMods = obj.modifiers || {};
    container.querySelectorAll('[data-mod-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.modToggle;
        handlers.onUpdateObject(obj.id, { modifiers: { ...curMods, [key]: !curMods[key] } });
      });
    });
    container.querySelector('#mod-array-mode')?.addEventListener('change', (e) => {
      handlers.onUpdateObject(obj.id, { modifiers: { ...curMods, arrayMode: e.target.value } });
    });
    container.querySelectorAll('[data-range^="mod:"]').forEach((input) => {
      const key = input.dataset.range.slice(4);
      input.addEventListener('input', () => {
        const lbl = container.querySelector(`[data-val-for="${input.dataset.range}"]`);
        if (lbl) lbl.textContent = Number(input.value).toFixed(2);
      });
      input.addEventListener('change', () => {
        handlers.onUpdateObject(obj.id, { modifiers: { ...curMods, [key]: Number(input.value) } });
      });
    });

    if (isTruck && sp) {
      const updateTruckParams = (patch) => {
        handlers.onUpdateObject(obj.id, {
          metadata: { ...(obj.metadata || {}), params: { ...sp, ...patch } },
        });
      };
      container.querySelectorAll('[data-truck-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const preset = SPARKLE_SMASH_PRESETS[btn.dataset.truckPreset];
          if (!preset) return;
          const { label: _l, ...colors } = preset;
          updateTruckParams({ ...colors, paintPreset: btn.dataset.truckPreset });
        });
      });
      container.querySelectorAll('[data-sp-color]').forEach((input) => {
        input.addEventListener('change', () => {
          updateTruckParams({ [input.dataset.spColor]: input.value, paintPreset: 'custom' });
        });
      });
      container.querySelectorAll('[data-range^="sp:"]').forEach((input) => {
        const key = input.dataset.range.slice(3);
        input.addEventListener('input', () => {
          const lbl = container.querySelector(`[data-val-for="${input.dataset.range}"]`);
          if (lbl) lbl.textContent = Number(input.value).toFixed(2);
        });
        input.addEventListener('change', () => {
          updateTruckParams({ [key]: Number(input.value) });
        });
      });
      container.querySelectorAll('[data-sp-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.spToggle;
          updateTruckParams({ [key]: !sp[key] });
        });
      });
    }

    if (agent) {
      container.querySelector('#agent-status-select')?.addEventListener('change', (e) => {
        const target = state.uiPanels[0]?.id || 'hero-core';
        handlers.onAgentStatus(agent.id, e.target.value, `Live ${e.target.value} preview`, target);
      });
      container.querySelector('#btn-fire-beam')?.addEventListener('click', () => {
        const target = state.uiPanels[0]?.id || 'hero-core';
        handlers.onBeam(agent.id, target);
      });
    }
    return;
  }

  if (activeTab === 'studio') {
    const env = state.environment || {};
    const themes = state.themes || [];
    const presets = state.presets || [];
    const renderModes = state.renderModes || [
      { id: 'lit', label: 'Lit' },
      { id: 'clay', label: 'Clay' },
      { id: 'wireframe', label: 'Wire' },
      { id: 'normals', label: 'Normals' },
      { id: 'bounds', label: 'Bounds' },
    ];
    const analytics = handlers.getAnalytics?.() || { triangles: 0, footprintArea: 0, volume: 0, maxHeight: 0, budgetStatus: 'Lightweight', sun: { elevationDeg: 58, azimuthDeg: 185 } };
    const variants = state.variants || [];
    container.innerHTML = `
      <div class="inspector-group">
        <span class="inspector-title">Shading / Diagnostic Mode</span>
        <div class="chip-strip">
          ${renderModes
            .map(
              (rm) => `<button class="mini-chip ${(env.renderMode || 'lit') === rm.id ? 'active' : ''}" type="button" data-render-mode="${escapeHtml(rm.id)}">${escapeHtml(rm.label)}</button>`,
            )
            .join('')}
        </div>
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Forma Solar &amp; Site Analysis</span>
        ${makeRangeRow('Time of Day (h)', env.timeOfDay ?? 13.5, 5, 20, 0.25, 'env:timeOfDay')}
        <div class="toggle-row">
          <span class="field-label">Show Solar Path Arc</span>
          <button class="switch ${env.showSunArc ? 'on' : ''}" type="button" data-env-toggle="showSunArc" data-env-val="${env.showSunArc ? '1' : '0'}"></button>
        </div>
        <div class="field">
          <span class="field-label">Site Massing Context</span>
          <select class="select-input" id="site-context-select">
            ${[
              ['studio', 'Studio Plinth'],
              ['urban', 'Urban Massing Blocks'],
              ['compass', 'Drafting Compass'],
            ]
              .map(([v, lbl]) => `<option value="${v}" ${(env.siteContext || 'studio') === v ? 'selected' : ''}>${lbl}</option>`)
              .join('')}
          </select>
        </div>
        <div class="metrics-grid">
          <div class="metric-tile"><small>Triangles</small><strong>${analytics.triangles.toLocaleString()}</strong></div>
          <div class="metric-tile"><small>AI Budget</small><strong>${escapeHtml(analytics.budgetStatus)}</strong></div>
          <div class="metric-tile"><small>Footprint</small><strong>${analytics.footprintArea} m²</strong></div>
          <div class="metric-tile"><small>Sun Elev</small><strong>${analytics.sun?.elevationDeg ?? 58}°</strong></div>
        </div>
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Design Variants (Proposals)</span>
        <div class="chip-strip">
          <button class="mini-chip" type="button" id="btn-save-var-a">Save A</button>
          <button class="mini-chip" type="button" id="btn-save-var-b">Save B</button>
          <button class="mini-chip" type="button" id="btn-save-var-c">Save C</button>
        </div>
        ${
          variants.length > 0
            ? `<div class="chip-strip" style="margin-top:4px">${variants
                .map((v) => `<button class="mini-chip active" type="button" data-load-variant="${escapeHtml(v.id)}">Load ${escapeHtml(v.label)}</button>`)
                .join('')}</div>`
            : `<span class="field-val">Save up to 3 layout proposals to compare live.</span>`
        }
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Studio Theme</span>
        <div class="theme-grid">
          ${themes
            .map(
              (t) => `
            <button class="theme-swatch ${state.theme === t.id ? 'active' : ''}" type="button" data-set-theme="${escapeHtml(t.id)}">
              <span class="swatch-dot" style="background:${escapeHtml(t.background)};box-shadow:inset 0 0 0 3px ${escapeHtml(t.uiAccent)}"></span>
              <span>${escapeHtml(t.name.split(' ')[0])}</span>
            </button>`,
            )
            .join('')}
        </div>
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Layout Presets</span>
        ${presets
          .map(
            (p) => `
          <button class="rail-action-btn" type="button" data-apply-preset="${escapeHtml(p.id)}" style="text-align:left;height:auto;padding:8px 10px">
            <div style="font-weight:600">${escapeHtml(p.name)}</div>
            <div style="font-size:10.5px;color:var(--muted);margin-top:2px;line-height:1.35">${escapeHtml(p.description)}</div>
          </button>`,
          )
          .join('')}
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Lighting &amp; Floor</span>
        <div class="field">
          <span class="field-label">Floor Style</span>
          <select class="select-input" id="floor-style-select">
            ${['grid', 'matte', 'reflective', 'none'].map((f) => `<option value="${f}" ${env.floorStyle === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </div>
        ${makeRangeRow('Exposure', env.exposure, 0.5, 1.8, 0.04, 'env:exposure')}
        ${makeRangeRow('Key Light', env.keyLightIntensity, 0, 4, 0.05, 'env:keyLightIntensity')}
        ${makeRangeRow('Rim Light', env.rimLightIntensity, 0, 3, 0.05, 'env:rimLightIntensity')}
        ${makeRangeRow('Ambient', env.ambientIntensity, 0, 2, 0.05, 'env:ambientIntensity')}
        ${makeRangeRow('Fog Density', env.fogDensity, 0, 0.08, 0.002, 'env:fogDensity')}
        ${makeRangeRow('UI Stack Gap', env.uiExplodeGap, 0.4, 3.0, 0.05, 'env:uiExplodeGap')}
      </div>
      <div class="inspector-group">
        <span class="inspector-title">Viewport Flags</span>
        ${[
          ['autoOrbit', 'Auto-Orbit Camera', env.autoOrbit],
          ['showBeams', 'Agent Energy Beams', env.showBeams !== false],
          ['showLabels', '3D Agent Nameplates', env.showLabels !== false],
          ['uiExploded', 'Exploded UI Z-Stack', env.uiExploded],
        ]
          .map(
            ([key, label, on]) => `
          <div class="toggle-row">
            <span class="field-label">${label}</span>
            <button class="switch ${on ? 'on' : ''}" type="button" data-env-toggle="${key}" data-env-val="${on ? '1' : '0'}"></button>
          </div>`,
          )
          .join('')}
        <div class="toggle-row">
          <span class="field-label">Subtle UI Audio</span>
          <button class="switch ${handlers.isSoundEnabled() ? 'on' : ''}" type="button" id="toggle-sound"></button>
        </div>
      </div>
      <div class="inspector-group">
        <button class="danger-btn" type="button" id="btn-reset-scene" style="width:100%">Reset Default Scene</button>
      </div>
    `;

    container.querySelectorAll('[data-render-mode]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onUpdateEnv({ renderMode: btn.dataset.renderMode }));
    });
    container.querySelector('#site-context-select')?.addEventListener('change', (e) => {
      handlers.onUpdateEnv({ siteContext: e.target.value });
    });
    container.querySelector('#btn-save-var-a')?.addEventListener('click', () => handlers.onSaveVariant('A'));
    container.querySelector('#btn-save-var-b')?.addEventListener('click', () => handlers.onSaveVariant('B'));
    container.querySelector('#btn-save-var-c')?.addEventListener('click', () => handlers.onSaveVariant('C'));
    container.querySelectorAll('[data-load-variant]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onLoadVariant(btn.dataset.loadVariant));
    });
    container.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onTheme(btn.dataset.setTheme));
    });
    container.querySelectorAll('[data-apply-preset]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onPreset(btn.dataset.applyPreset));
    });
    container.querySelector('#floor-style-select')?.addEventListener('change', (e) => {
      handlers.onUpdateEnv({ floorStyle: e.target.value });
    });
    container.querySelectorAll('[data-range^="env:"]').forEach((input) => {
      const key = input.dataset.range.slice(4);
      input.addEventListener('input', () => {
        const lbl = container.querySelector(`[data-val-for="${input.dataset.range}"]`);
        if (lbl) lbl.textContent = Number(input.value).toFixed(2);
      });
      input.addEventListener('change', () => {
        handlers.onUpdateEnv({ [key]: Number(input.value) });
      });
    });
    container.querySelectorAll('[data-env-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handlers.onUpdateEnv({ [btn.dataset.envToggle]: btn.dataset.envVal !== '1' });
      });
    });
    container.querySelector('#toggle-sound')?.addEventListener('click', () => handlers.onToggleSound());
    container.querySelector('#btn-reset-scene')?.addEventListener('click', () => handlers.onReset());
    return;
  }

  if (activeTab === 'qa') {
    const cfg = state.inspector || { strictness: 4, autoFix: true, referenceImage: null, lastReport: null };
    const meta = state.inspectorStrictnessMeta || {
      level: cfg.strictness ?? 4,
      tier: 'Balanced',
      passThreshold: 65,
      toleranceNote: 'Default pragmatic QA.',
      warningLevel: 'none',
      usageWarning: null,
      estimatedTokens: 'Moderate (~1k–2k tok/pass)',
    };
    const report = cfg.lastReport;
    container.innerHTML = `
      <div class="inspector-group">
        <div class="inspector-head">
          <span class="inspector-title">Permanent QA Inspector</span>
          <span class="mono-tag">${escapeHtml(meta.tier.toUpperCase())}</span>
        </div>
        <div class="field-val" style="line-height:1.4">
          Inspects 3D models visually, auto-fixes small glitches, compares vs reference images when provided, and passes good-enough models cleanly.
        </div>
      </div>
      <div class="inspector-group">
        <div class="field">
          <div class="field-row">
            <span class="field-label">Strictness Meter</span>
            <span class="field-val" id="qa-strict-val">${meta.level}/10 · Pass ≥ ${meta.passThreshold}</span>
          </div>
          <input type="range" min="1" max="10" step="1" value="${meta.level}" id="qa-strictness-slider" />
          <div class="field-val">${escapeHtml(meta.estimatedTokens)}</div>
        </div>
        <div class="qa-banner ${meta.warningLevel === 'critical' ? 'critical' : meta.warningLevel === 'warn' ? 'warn' : ''}">
          ${
            meta.usageWarning
              ? `<strong>${meta.warningLevel === 'critical' ? '⚠ Token Warning:' : '⚠ Higher Usage:'}</strong> ${escapeHtml(meta.usageWarning)}`
              : `${escapeHtml(meta.toleranceNote)}`
          }
        </div>
        <div class="toggle-row">
          <span class="field-label">Auto-Fix Small 3D Glitches</span>
          <button class="switch ${cfg.autoFix !== false ? 'on' : ''}" type="button" id="qa-autofix-toggle"></button>
        </div>
        <div class="field">
          <span class="field-label">Reference Image Note (optional)</span>
          <input class="text-input" id="qa-ref-input" type="text" placeholder="Leave blank for general pass check" value="${escapeHtml(cfg.referenceImage || '')}" />
        </div>
        <div class="btn-pair">
          <button class="primary-btn sm" type="button" id="qa-run-selected" style="justify-content:center">Inspect Selected</button>
          <button class="rail-action-btn" type="button" id="qa-run-scene">Inspect All</button>
        </div>
      </div>
      ${
        report
          ? `
      <div class="inspector-group">
        <span class="inspector-title">Latest QA Verdict</span>
        <div class="qa-verdict ${report.verdict === 'PASS' ? 'pass' : 'fail'}">
          <div class="field-row">
            <strong>${report.verdict === 'PASS' ? '✓ PASS' : '⚠ NEEDS FIX'}</strong>
            <span class="mono-tag">${report.score}/100</span>
          </div>
          <div style="font-size:11.5px;line-height:1.4;color:var(--text-secondary)">${escapeHtml(report.summary)}</div>
        </div>
        ${
          report.autoFixesApplied?.length
            ? `<div class="section-label">Auto-Fixes Applied (${report.autoFixesApplied.length})</div>
               ${report.autoFixesApplied.map((f) => `<div class="field-val" style="line-height:1.35">• ${escapeHtml(f.issue)}: ${escapeHtml(f.fix)}</div>`).join('')}`
            : ''
        }
        ${
          report.flawsForMainAgent?.length
            ? `<div class="section-label">Flaws for Main Agent (${report.flawsForMainAgent.length})</div>
               ${report.flawsForMainAgent.map((f) => `<div class="field-val" style="color:var(--text);line-height:1.35">• [${escapeHtml(f.severity)}] ${escapeHtml(f.message)}</div>`).join('')}`
            : ''
        }
        ${
          report.referenceChecklist?.length
            ? `<div class="section-label">Reference Check</div>
               ${report.referenceChecklist.map((c) => `<div class="field-val" style="line-height:1.35">☐ ${escapeHtml(c)}</div>`).join('')}`
            : ''
        }
      </div>`
          : `<div class="empty-note">Run <strong>Inspect Selected</strong> to check grounding, scale, materials, lighting, and lightweight AI budget.</div>`
      }
    `;

    const slider = container.querySelector('#qa-strictness-slider');
    slider?.addEventListener('input', () => {
      const v = Number(slider.value);
      const lbl = container.querySelector('#qa-strict-val');
      if (lbl) lbl.textContent = `${v}/10`;
    });
    slider?.addEventListener('change', () => {
      handlers.onInspectorConfig({ strictness: Number(slider.value) });
    });
    container.querySelector('#qa-autofix-toggle')?.addEventListener('click', () => {
      handlers.onInspectorConfig({ autoFix: cfg.autoFix === false });
    });
    container.querySelector('#qa-ref-input')?.addEventListener('change', (e) => {
      handlers.onInspectorConfig({ referenceImage: e.target.value.trim() || null });
    });
    container.querySelector('#qa-run-selected')?.addEventListener('click', () => {
      const refVal = container.querySelector('#qa-ref-input')?.value?.trim() || null;
      handlers.onRunInspector({
        targetId: state.selection?.selectedKind === 'object' ? state.selection.selectedId : null,
        strictness: cfg.strictness ?? 4,
        autoFix: cfg.autoFix !== false,
        hasReference: Boolean(refVal),
        referenceNote: refVal,
      });
    });
    container.querySelector('#qa-run-scene')?.addEventListener('click', () => {
      const refVal = container.querySelector('#qa-ref-input')?.value?.trim() || null;
      handlers.onRunInspector({
        targetId: null,
        strictness: cfg.strictness ?? 4,
        autoFix: cfg.autoFix !== false,
        hasReference: Boolean(refVal),
        referenceNote: refVal,
      });
    });
    return;
  }

  // History tab (Time-Travel Timeline)
  const meta = state.historyMeta || { index: 0, length: 0, entries: [] };
  const entries = [...(meta.entries || [])].reverse();
  container.innerHTML = `
    <div class="inspector-group">
      <div class="inspector-head">
        <span class="inspector-title">Time-Travel Scrubber</span>
        <span class="mono-tag">${meta.index}/${Math.max(0, meta.length - 1)}</span>
      </div>
      <input type="range" min="0" max="${Math.max(0, meta.length - 1)}" step="1" value="${meta.index}" id="history-scrubber" />
      <div class="field-val">Scrub across edits made by you, Claude Code, Antigravity, and Codex.</div>
    </div>
    <div class="section-label">Snapshots (${entries.length})</div>
    ${entries
      .map(
        (h) => `
      <div class="history-row ${h.index === meta.index ? 'current' : ''}" data-jump-history="${h.index}">
        <div class="history-meta">
          <span class="author-chip">
            <span class="author-dot" style="background:${authorColor(state, h.author)}"></span>
            ${escapeHtml(authorLabel(state, h.author))}
          </span>
          <span>#${h.index}</span>
        </div>
        <div class="history-summary">${escapeHtml(h.summary)}</div>
      </div>`,
      )
      .join('')}
  `;

  container.querySelector('#history-scrubber')?.addEventListener('change', (e) => {
    handlers.onJumpHistory(Number(e.target.value));
  });
  container.querySelectorAll('[data-jump-history]').forEach((row) => {
    row.addEventListener('click', () => handlers.onJumpHistory(Number(row.dataset.jumpHistory)));
  });
}

export function openConnectModal(modalCard, state, handlers) {
  const origin = window.location.origin;
  let activeAgent = 'claude';

  const snippets = {
    claude: {
      title: 'Claude Code (.mcp.json & CLI)',
      cli: `claude mcp add gods-eye -e GODS_EYE_URL=${origin} -e GODS_EYE_AGENT=claude-code -- npx gods-eye mcp`,
      config: JSON.stringify(
        {
          mcpServers: {
            'gods-eye': {
              command: 'node',
              args: ['./server/mcp-server.js'],
              env: {
                GODS_EYE_URL: origin,
                GODS_EYE_AGENT: 'claude-code',
              },
            },
          },
        },
        null,
        2,
      ),
    },
    antigravity: {
      title: 'Antigravity (mcp_config.json)',
      cli: `# Paste into ~/.gemini/antigravity/mcp_config.json`,
      config: JSON.stringify(
        {
          mcpServers: {
            'gods-eye': {
              command: 'node',
              args: ['./server/mcp-server.js'],
              env: {
                GODS_EYE_URL: origin,
                GODS_EYE_AGENT: 'antigravity',
              },
            },
          },
        },
        null,
        2,
      ),
    },
    codex: {
      title: 'Codex (~/.codex/config.toml)',
      cli: `codex mcp add gods-eye --env GODS_EYE_URL=${origin} --env GODS_EYE_AGENT=codex -- node ./server/mcp-server.js`,
      config: `[mcp_servers.gods-eye]
command = "node"
args = ["./server/mcp-server.js"]

[mcp_servers.gods-eye.env]
GODS_EYE_URL = "${origin}"
GODS_EYE_AGENT = "codex"`,
    },
    custom: {
      title: 'Register a Custom 3D Agent',
      cli: '',
      config: '',
    },
  };

  function render() {
    const s = snippets[activeAgent];
    modalCard.innerHTML = `
      <div class="modal-header">
        <div>
          <h2>Connect AI Agents</h2>
          <p>Give Claude Code, Antigravity, Codex, or custom agents live vision and 3D edit control via MCP.</p>
        </div>
        <button class="icon-btn" type="button" id="modal-close-btn" aria-label="Close">✕</button>
      </div>
      <div class="agent-connect-tabs">
        <button class="rail-action-btn ${activeAgent === 'claude' ? 'active' : ''}" type="button" data-ctab="claude" style="${activeAgent === 'claude' ? 'border-color:#E07A5F;color:#E07A5F' : ''}">Claude Code</button>
        <button class="rail-action-btn ${activeAgent === 'antigravity' ? 'active' : ''}" type="button" data-ctab="antigravity" style="${activeAgent === 'antigravity' ? 'border-color:#38BDF8;color:#38BDF8' : ''}">Antigravity</button>
        <button class="rail-action-btn ${activeAgent === 'codex' ? 'active' : ''}" type="button" data-ctab="codex" style="${activeAgent === 'codex' ? 'border-color:#34D399;color:#34D399' : ''}">Codex</button>
        <button class="rail-action-btn ${activeAgent === 'custom' ? 'active' : ''}" type="button" data-ctab="custom">+ Custom Agent</button>
      </div>
      ${
        activeAgent !== 'custom'
          ? `
        <div class="field">
          <div class="field-row">
            <span class="field-label">Quick Setup (${escapeHtml(s.title)})</span>
            <button class="ghost-btn sm" type="button" id="copy-config-btn">Copy Config</button>
          </div>
          <div class="code-box">${escapeHtml(s.config)}</div>
        </div>
        <div class="field">
          <div class="field-row">
            <span class="field-label">CLI Command</span>
            <button class="ghost-btn sm" type="button" id="copy-cli-btn">Copy CLI</button>
          </div>
          <div class="code-box wrap">${escapeHtml(s.cli)}</div>
        </div>
        <div class="field-row">
          <span class="field-val">Live Server: ${escapeHtml(origin)} · Tools: 20 MCP actions + screenshot vision</span>
          <button class="primary-btn sm" type="button" id="test-beam-btn">Test Agent Beam</button>
        </div>
      `
          : `
        <div class="field">
          <span class="field-label">Agent Name</span>
          <input class="text-input" id="custom-agent-name" type="text" placeholder="e.g. Cursor, Gemini CLI, Ollama" />
        </div>
        <div class="btn-pair">
          <div class="field">
            <span class="field-label">Role</span>
            <input class="text-input" id="custom-agent-role" type="text" placeholder="Shader & Perf Tuning" />
          </div>
          <div class="field">
            <span class="field-label">Accent Color</span>
            <input class="color-input" id="custom-agent-color" type="color" value="#F59E0B" style="width:100%" />
          </div>
        </div>
        <div class="field">
          <span class="field-label">3D Avatar Archetype</span>
          <select class="select-input" id="custom-agent-arch">
            <option value="beacon">Beacon (Faceted Pylon)</option>
            <option value="sentinel">Sentinel (Prism Core)</option>
            <option value="gyro">Gyro (Gimbal Rings)</option>
            <option value="monolith">Monolith (Lattice Tower)</option>
          </select>
        </div>
        <button class="primary-btn" type="button" id="register-agent-btn">Spawn 3D Agent Avatar</button>
      `
      }
    `;

    modalCard.querySelector('#modal-close-btn')?.addEventListener('click', handlers.onClose);
    modalCard.querySelectorAll('[data-ctab]').forEach((b) => {
      b.addEventListener('click', () => {
        activeAgent = b.dataset.ctab;
        render();
      });
    });
    modalCard.querySelector('#copy-config-btn')?.addEventListener('click', () => handlers.onCopy(s.config, 'Config copied'));
    modalCard.querySelector('#copy-cli-btn')?.addEventListener('click', () => handlers.onCopy(s.cli, 'CLI command copied'));
    modalCard.querySelector('#test-beam-btn')?.addEventListener('click', () => {
      const id = activeAgent === 'claude' ? 'claude-code' : activeAgent;
      handlers.onBeam(id, state.uiPanels[0]?.id || 'hero-core');
    });
    modalCard.querySelector('#register-agent-btn')?.addEventListener('click', () => {
      const name = modalCard.querySelector('#custom-agent-name')?.value?.trim();
      if (!name) return;
      handlers.onRegisterAgent({
        name,
        role: modalCard.querySelector('#custom-agent-role')?.value?.trim() || 'Custom Agent',
        color: modalCard.querySelector('#custom-agent-color')?.value || '#F59E0B',
        archetype: modalCard.querySelector('#custom-agent-arch')?.value || 'beacon',
      });
      handlers.onClose();
    });
  }
  render();
}

export function openExportModal(modalCard, handlers) {
  modalCard.innerHTML = `
    <div class="modal-header">
      <div>
        <h2>Export Workspace</h2>
        <p>Download your customized 3D models, UI tokens, viewport snapshot, or complete live scene graph.</p>
      </div>
      <button class="icon-btn" type="button" id="modal-close-btn" aria-label="Close">✕</button>
    </div>
    <div class="export-grid">
      <button class="export-card" type="button" id="exp-glb">
        <strong>3D Scene (.GLB)</strong>
        <span>Binary glTF mesh bundle ready for Blender, Spline, or Three.js.</span>
      </button>
      <button class="export-card" type="button" id="exp-png">
        <strong>Viewport Snapshot (.PNG)</strong>
        <span>Crisp high-res WebGL capture of the current studio frame.</span>
      </button>
      <button class="export-card" type="button" id="exp-json">
        <strong>Scene Graph (.JSON)</strong>
        <span>Complete editable state including agents, objects, UI panels, and pins.</span>
      </button>
      <button class="export-card" type="button" id="exp-css">
        <strong>Design Tokens (.CSS)</strong>
        <span>Copy-ready CSS variables derived from your active theme and UI panels.</span>
      </button>
    </div>
  `;
  modalCard.querySelector('#modal-close-btn')?.addEventListener('click', handlers.onClose);
  modalCard.querySelector('#exp-glb')?.addEventListener('click', () => { handlers.onExportGLB(); handlers.onClose(); });
  modalCard.querySelector('#exp-png')?.addEventListener('click', () => { handlers.onExportPNG(); handlers.onClose(); });
  modalCard.querySelector('#exp-json')?.addEventListener('click', () => { handlers.onExportJSON(); handlers.onClose(); });
  modalCard.querySelector('#exp-css')?.addEventListener('click', () => { handlers.onExportCSS(); handlers.onClose(); });
}

export function buildPaletteCommands(state, actions) {
  const cmds = [
    { label: 'Toggle UI Z-Stack Explode', meta: 'Action', run: () => actions.toggleExplode() },
    { label: 'Toggle Live Multi-Agent Demo', meta: 'Simulation', run: () => actions.toggleDemo() },
    { label: 'Connect Claude Code / Antigravity / Codex', meta: 'MCP', run: () => actions.openConnect() },
    { label: 'Export Scene / GLB / PNG / CSS Tokens', meta: 'Export', run: () => actions.openExport() },
    { label: 'Spawn New 3D Object', meta: 'Create', run: () => actions.addObject() },
    { label: 'Spawn New Floating UI Panel', meta: 'Create', run: () => actions.addPanel() },
    { label: 'Undo Last Change', meta: '⌘Z', run: () => actions.undo() },
    { label: 'Redo Change', meta: '⌘⇧Z', run: () => actions.redo() },
  ];

  for (const t of state?.themes || []) {
    cmds.push({ label: `Theme: ${t.name}`, meta: 'Theme', run: () => actions.setTheme(t.id) });
  }
  for (const p of state?.presets || []) {
    cmds.push({ label: `Preset: ${p.name}`, meta: 'Preset', run: () => actions.applyPreset(p.id) });
  }
  for (const o of state?.objects || []) {
    cmds.push({ label: `Focus ${o.name}`, meta: '3D Object', run: () => actions.focusNode(o.id, 'object') });
  }
  for (const u of state?.uiPanels || []) {
    cmds.push({ label: `Focus ${u.name}`, meta: 'UI Panel', run: () => actions.focusNode(u.id, 'ui') });
  }
  return cmds;
}
