#!/usr/bin/env node
/**
 * God's Eye MCP Server (stdio JSON-RPC 2.0)
 * Connects Claude Code, Antigravity, and Codex to a running God's Eye Studio
 * so agents can inspect the UI, see live screenshots, inspect/edit 3D models,
 * animate their own 3D avatar, emit interaction beams, and resolve spatial pins.
 *
 * IMPORTANT: stdout is strictly reserved for MCP JSON-RPC frames. Logs go to stderr.
 */

import readline from 'node:readline';
import { SceneStore } from './store.js';

const BASE_URL = (process.env.GODS_EYE_URL || 'http://127.0.0.1:4310').replace(/\/$/, '');
const DEFAULT_AGENT = process.env.GODS_EYE_AGENT || 'claude-code';
const SERVER_INFO = { name: 'gods-eye', version: '1.0.0' };
const PROTOCOL_VERSION = '2024-11-05';

let fallbackStore = null;
function getFallbackStore() {
  if (!fallbackStore) {
    fallbackStore = new SceneStore({ persist: true });
    process.stderr.write('[gods-eye-mcp] Live server unreachable; using local file-backed SceneStore fallback.\n');
  }
  return fallbackStore;
}

async function apiFetch(route, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Gods-Eye-Agent': options.agent || DEFAULT_AGENT,
    ...(options.headers || {}),
  };
  const res = await fetch(`${BASE_URL}${route}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(6500),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error || `HTTP ${res.status} from ${route}`);
  }
  return json;
}

export const MCP_TOOLS = [
  {
    name: 'get_scene',
    description: 'Inspect the live 3D scene graph including Claude Code, Antigravity, and Codex 3D avatars, objects, UI panels, camera pose, and active selection.',
    inputSchema: {
      type: 'object',
      properties: {
        detail: {
          type: 'string',
          enum: ['summary', 'full'],
          description: 'Use "summary" for compact token usage or "full" for complete materials and history.',
        },
      },
    },
  },
  {
    name: 'get_ui_tree',
    description: 'Inspect the live UI layer hierarchy, z-stack explosion state, active design tokens, bounds, and spatial annotations.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'capture_view',
    description: 'Capture a live PNG screenshot from the connected God\'s Eye WebGL studio viewport so you can visually see the UI and 3D models.',
    inputSchema: {
      type: 'object',
      properties: {
        angle: {
          type: 'string',
          enum: ['current', 'perspective', 'front', 'top', 'isometric', 'low'],
          description: 'Camera angle to capture.',
        },
      },
    },
  },
  {
    name: 'get_selection',
    description: 'Get the 3D object or UI panel currently selected by the user in the God\'s Eye viewport.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_annotations',
    description: 'Read spatial "Point & Ask" pin annotations left by the user on specific 3D objects or UI components.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['all', 'open', 'resolved'] },
      },
    },
  },
  {
    name: 'add_annotation',
    description: 'Drop a numbered spatial annotation pin in 3D space for the user or other agents.',
    inputSchema: {
      type: 'object',
      required: ['text'],
      properties: {
        targetId: { type: 'string' },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        text: { type: 'string' },
      },
    },
  },
  {
    name: 'resolve_annotation',
    description: 'Mark a spatial annotation pin resolved after completing the requested change.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string', description: 'Pin id (e.g. "pin-1") or number ("1").' },
        note: { type: 'string', description: 'Short summary of what changed.' },
      },
    },
  },
  {
    name: 'set_agent_status',
    description: 'Update an agent\'s live 3D avatar state and optionally fire a colored energy beam toward the object or UI panel it is working on.',
    inputSchema: {
      type: 'object',
      required: ['status'],
      properties: {
        agentId: { type: 'string', description: 'e.g. claude-code, antigravity, codex, or custom agent id.' },
        status: { type: 'string', enum: ['idle', 'thinking', 'inspecting', 'editing', 'verifying', 'completed', 'error'] },
        detail: { type: 'string', description: 'Short live status message shown in the studio UI.' },
        targetId: { type: 'string', description: 'Optional 3D object or UI panel ID to beam toward.' },
      },
    },
  },
  {
    name: 'create_object',
    description: 'Spawn a new 3D model or primitive inside God\'s Eye.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        geometry: {
          type: 'string',
          enum: ['box', 'sphere', 'torusKnot', 'cylinder', 'octahedron', 'icosahedron', 'dodecahedron', 'torus', 'cone', 'sentinel', 'gyro', 'monolith', 'beacon', 'pedestal', 'sparkleSmash', 'classroom', 'nature'],
        },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        rotation: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        scale: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        color: { type: 'string' },
        metalness: { type: 'number' },
        roughness: { type: 'number' },
        emissive: { type: 'string' },
        emissiveIntensity: { type: 'number' },
        wireframe: { type: 'boolean' },
      },
    },
  },
  {
    name: 'update_object',
    description: 'Live-edit a 3D object or agent avatar (position, rotation, scale, color, material, wireframe, geometry, spin/float, visibility).',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        geometry: { type: 'string' },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        rotation: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        scale: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        color: { type: 'string' },
        metalness: { type: 'number' },
        roughness: { type: 'number' },
        emissive: { type: 'string' },
        emissiveIntensity: { type: 'number' },
        opacity: { type: 'number' },
        wireframe: { type: 'boolean' },
        floatSpeed: { type: 'number' },
        spinSpeed: { type: 'number' },
        visible: { type: 'boolean' },
      },
    },
  },
  {
    name: 'delete_object',
    description: 'Remove a 3D object from the scene.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  },
  {
    name: 'create_ui_panel',
    description: 'Create a new floating spatial UI panel rendered in 3D inside God\'s Eye.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        title: { type: 'string' },
        subtitle: { type: 'string' },
        badge: { type: 'string' },
        layer: { type: 'number' },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        accentColor: { type: 'string' },
        surfaceColor: { type: 'string' },
        textColor: { type: 'string' },
        borderRadius: { type: 'number' },
        metrics: {
          type: 'array',
          items: {
            type: 'object',
            properties: { label: { type: 'string' }, value: { type: 'string' } },
          },
        },
      },
    },
  },
  {
    name: 'update_ui_panel',
    description: 'Live-edit a floating UI panel\'s copy, metrics, colors, border radius, opacity, padding, position, or layer order.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        subtitle: { type: 'string' },
        badge: { type: 'string' },
        layer: { type: 'number' },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        accentColor: { type: 'string' },
        surfaceColor: { type: 'string' },
        textColor: { type: 'string' },
        borderRadius: { type: 'number' },
        opacity: { type: 'number' },
        padding: { type: 'number' },
        visible: { type: 'boolean' },
        metrics: {
          type: 'array',
          items: {
            type: 'object',
            properties: { label: { type: 'string' }, value: { type: 'string' } },
          },
        },
      },
    },
  },
  {
    name: 'set_theme',
    description: 'Switch the studio visual theme and lighting preset.',
    inputSchema: {
      type: 'object',
      required: ['theme'],
      properties: {
        theme: { type: 'string', enum: ['obsidian', 'daylight', 'blueprint', 'amber'] },
      },
    },
  },
  {
    name: 'update_environment',
    description: 'Customize lighting, fog, exposure, floor style, UI Z-stack explosion, beams, labels, or auto-orbit.',
    inputSchema: {
      type: 'object',
      properties: {
        background: { type: 'string' },
        fogDensity: { type: 'number' },
        floorStyle: { type: 'string', enum: ['grid', 'matte', 'reflective', 'none'] },
        ambientIntensity: { type: 'number' },
        keyLightIntensity: { type: 'number' },
        keyLightAngle: { type: 'number' },
        rimLightIntensity: { type: 'number' },
        exposure: { type: 'number' },
        uiExploded: { type: 'boolean' },
        uiExplodeGap: { type: 'number' },
        autoOrbit: { type: 'boolean' },
        showBeams: { type: 'boolean' },
        showLabels: { type: 'boolean' },
      },
    },
  },
  {
    name: 'set_camera',
    description: 'Move the user\'s studio viewport camera to inspect a specific angle or preset.',
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string', enum: ['perspective', 'front', 'top', 'isometric', 'low'] },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        target: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        fov: { type: 'number' },
      },
    },
  },
  {
    name: 'apply_preset',
    description: 'Apply one of the built-in studio layout presets.',
    inputSchema: {
      type: 'object',
      required: ['presetId'],
      properties: {
        presetId: { type: 'string', enum: ['tri-agent-studio', 'ui-layer-inspector', 'minimal-sandbox'] },
      },
    },
  },
  {
    name: 'undo',
    description: 'Undo the most recent change in God\'s Eye time-travel history.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'redo',
    description: 'Redo a previously undone change in God\'s Eye time-travel history.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'export_tokens_css',
    description: 'Export the active UI and agent palette as copy-paste CSS custom properties.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'inspect_model',
    description: 'Run the permanent 3D Model Inspector QA subagent engine. Audits geometry glitches, PBR detailed texturing (albedo/bump/roughness maps), baked AO/lighting readiness, ACES color grading/exposure, and agent avatar obstruction/clipping. Pass showcaseMode=true and hideObstructingAvatars=true for clean model-only renders.',
    inputSchema: {
      type: 'object',
      properties: {
        targetId: { type: 'string' },
        strictness: { type: 'number', minimum: 1, maximum: 10 },
        autoFix: { type: 'boolean' },
        hasReference: { type: 'boolean' },
        referenceNote: { type: 'string' },
        requirePBR: { type: 'boolean', description: 'Flag flat untextured models or clay/wireframe stages lacking PBR maps and baked AO.' },
        requireColorGrading: { type: 'boolean', description: 'Flag unbalanced exposure or diagnostic renderMode instead of ACES color-graded lit PBR.' },
        showcaseMode: { type: 'boolean', description: 'Verify model-only showcase framing with zero agent avatar clutter.' },
        hideObstructingAvatars: { type: 'boolean', description: 'When autoFix=true, hide agent avatars/pedestals/labels/beams clipping or cluttering the hero model.' },
      },
    },
  },
  {
    name: 'set_inspector_strictness',
    description: 'Set the QA Inspector strictness meter (1-10, default 4 Balanced). Levels >=7 return a token/usage warning.',
    inputSchema: {
      type: 'object',
      required: ['strictness'],
      properties: {
        strictness: { type: 'number', minimum: 1, maximum: 10 },
        autoFix: { type: 'boolean' },
      },
    },
  },
  {
    name: 'apply_material_preset',
    description: 'Apply a Blender-style procedural PBR material preset to a 3D object.',
    inputSchema: {
      type: 'object',
      required: ['id', 'preset'],
      properties: {
        id: { type: 'string' },
        preset: { type: 'string', enum: ['clay', 'titanium', 'anodized', 'chrome', 'carpaint', 'glass', 'ceramic', 'rubber', 'carbon', 'neon'] },
      },
    },
  },
  {
    name: 'set_modifiers',
    description: 'Apply non-destructive Blender-inspired modifiers (mirror, array, displace, twist, wireframe cage, flat shading) to a 3D object.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        mirrorX: { type: 'boolean' },
        mirrorY: { type: 'boolean' },
        mirrorZ: { type: 'boolean' },
        arrayMode: { type: 'string', enum: ['none', 'linear', 'radial'] },
        arrayCount: { type: 'number' },
        arrayRadius: { type: 'number' },
        displaceAmp: { type: 'number' },
        twistAngle: { type: 'number' },
        wireframeCage: { type: 'boolean' },
        flatShading: { type: 'boolean' },
      },
    },
  },
  {
    name: 'set_render_mode',
    description: 'Switch diagnostic shading mode (lit PBR, clay sculpt, wireframe, normals diagnostic, or bounds box).',
    inputSchema: {
      type: 'object',
      required: ['mode'],
      properties: {
        mode: { type: 'string', enum: ['lit', 'clay', 'wireframe', 'normals', 'bounds'] },
      },
    },
  },
  {
    name: 'set_forma_analysis',
    description: 'Configure Forma-inspired sun path time-of-day shadow study, site massing context, or solar arc overlay.',
    inputSchema: {
      type: 'object',
      properties: {
        timeOfDay: { type: 'number', minimum: 5, maximum: 20 },
        showSunArc: { type: 'boolean' },
        siteContext: { type: 'string', enum: ['studio', 'urban', 'compass'] },
      },
    },
  },
];

async function executeTool(name, args = {}) {
  const agent = args.agentId || DEFAULT_AGENT;
  try {
    switch (name) {
      case 'get_scene': {
        const data = await apiFetch(args.detail === 'full' ? '/api/state' : '/api/scene/summary');
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
      }
      case 'get_ui_tree': {
        const data = await apiFetch('/api/ui/tree');
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
      }
      case 'capture_view': {
        const angle = args.angle || 'current';
        const shot = await apiFetch(`/api/screenshot?capture=1&angle=${encodeURIComponent(angle)}`);
        const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(shot.dataUrl || '');
        if (match) {
          return {
            content: [
              { type: 'image', data: match[2], mimeType: match[1] },
              {
                type: 'text',
                text: `Captured God's Eye viewport (angle=${shot.angle}, ${shot.width}x${shot.height}, at ${shot.timestamp}).`,
              },
            ],
          };
        }
        return { content: [{ type: 'text', text: 'Screenshot unavailable. Open the God\'s Eye web studio in a browser to enable live frame capture.' }] };
      }
      case 'get_selection': {
        const data = await apiFetch('/api/selection');
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
      }
      case 'get_annotations': {
        const list = await apiFetch('/api/annotations');
        const filter = args.status || 'all';
        const filtered = filter === 'all' ? list : list.filter((p) => p.status === filter);
        return { content: [{ type: 'text', text: JSON.stringify(filtered, null, 2) }] };
      }
      case 'add_annotation': {
        const pin = await apiFetch('/api/annotations', { method: 'POST', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(pin, null, 2) }] };
      }
      case 'resolve_annotation': {
        const pin = await apiFetch(`/api/annotations/${encodeURIComponent(args.id)}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ note: args.note || '' }),
          agent,
        });
        return { content: [{ type: 'text', text: JSON.stringify(pin, null, 2) }] };
      }
      case 'set_agent_status': {
        const res = await apiFetch(`/api/agents/${encodeURIComponent(agent)}/status`, {
          method: 'POST',
          body: JSON.stringify({ status: args.status, detail: args.detail || '', targetId: args.targetId || null }),
          agent,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'create_object': {
        const res = await apiFetch('/api/objects', { method: 'POST', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'update_object': {
        const { id, ...patch } = args;
        const res = await apiFetch(`/api/objects/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'delete_object': {
        const res = await apiFetch(`/api/objects/${encodeURIComponent(args.id)}`, { method: 'DELETE', agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'create_ui_panel': {
        const res = await apiFetch('/api/ui/panels', { method: 'POST', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'update_ui_panel': {
        const { id, ...patch } = args;
        const res = await apiFetch(`/api/ui/panels/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'set_theme': {
        const res = await apiFetch('/api/theme', { method: 'POST', body: JSON.stringify({ themeId: args.theme }), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'update_environment': {
        const res = await apiFetch('/api/environment', { method: 'PATCH', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'set_camera': {
        const res = await apiFetch('/api/camera', { method: 'POST', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'apply_preset': {
        const res = await apiFetch(`/api/presets/${encodeURIComponent(args.presetId)}`, { method: 'POST', body: JSON.stringify({}), agent });
        return { content: [{ type: 'text', text: `Applied preset "${args.presetId}" (${res.objects?.length || 0} objects, ${res.uiPanels?.length || 0} UI panels).` }] };
      }
      case 'undo': {
        const res = await apiFetch('/api/history/undo', { method: 'POST', body: '{}', agent });
        return { content: [{ type: 'text', text: JSON.stringify({ ok: res.ok, index: res.index, reason: res.reason }, null, 2) }] };
      }
      case 'redo': {
        const res = await apiFetch('/api/history/redo', { method: 'POST', body: '{}', agent });
        return { content: [{ type: 'text', text: JSON.stringify({ ok: res.ok, index: res.index, reason: res.reason }, null, 2) }] };
      }
      case 'export_tokens_css': {
        const res = await fetch(`${BASE_URL}/api/tokens.css`, { signal: AbortSignal.timeout(4000) });
        const css = await res.text();
        return { content: [{ type: 'text', text: css }] };
      }
      case 'inspect_model': {
        const res = await apiFetch('/api/inspector/run', { method: 'POST', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'set_inspector_strictness': {
        const res = await apiFetch('/api/inspector/config', { method: 'PATCH', body: JSON.stringify(args), agent });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'apply_material_preset': {
        const res = await apiFetch(`/api/objects/${encodeURIComponent(args.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ materialPreset: args.preset }),
          agent,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'set_modifiers': {
        const { id, ...modifiers } = args;
        const res = await apiFetch(`/api/objects/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ modifiers }),
          agent,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'set_render_mode': {
        const res = await apiFetch('/api/environment', {
          method: 'PATCH',
          body: JSON.stringify({ renderMode: args.mode }),
          agent,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      case 'set_forma_analysis': {
        const res = await apiFetch('/api/environment', {
          method: 'PATCH',
          body: JSON.stringify(args),
          agent,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
      }
      default:
        return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
    }
  } catch (err) {
    // Graceful local store fallback when the HTTP server isn't started yet
    if (name === 'get_scene' || name === 'get_ui_tree' || name === 'export_tokens_css') {
      const store = getFallbackStore();
      if (name === 'get_scene') {
        const data = args.detail === 'full' ? store.getFullState() : store.getSceneSummary();
        return { content: [{ type: 'text', text: JSON.stringify({ offlineFallback: true, ...data }, null, 2) }] };
      }
      if (name === 'get_ui_tree') {
        return { content: [{ type: 'text', text: JSON.stringify({ offlineFallback: true, ...store.getUITree() }, null, 2) }] };
      }
      return { content: [{ type: 'text', text: store.exportTokensCSS() }] };
    }
    return {
      isError: true,
      content: [{ type: 'text', text: `God's Eye tool "${name}" failed: ${err.message}. Start the live server with "npx gods-eye serve" (expected at ${BASE_URL}).` }],
    };
  }
}

async function handleRequest(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: SERVER_INFO,
      },
    };
  }
  if (method === 'notifications/initialized' || method === 'initialized') {
    return null;
  }
  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }
  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
  }
  if (method === 'tools/call') {
    const toolResult = await executeTool(params?.name, params?.arguments || {});
    return { jsonrpc: '2.0', id, result: toolResult };
  }
  if (method === 'resources/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        resources: [
          { uri: 'gods-eye://scene', name: 'Live 3D Scene Graph', mimeType: 'application/json' },
          { uri: 'gods-eye://ui-tree', name: 'Live UI Layer Hierarchy', mimeType: 'application/json' },
          { uri: 'gods-eye://tokens.css', name: 'Active Design Tokens (CSS)', mimeType: 'text/css' },
        ],
      },
    };
  }
  if (method === 'resources/read') {
    const uri = params?.uri;
    if (uri === 'gods-eye://scene') {
      const r = await executeTool('get_scene', { detail: 'summary' });
      return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: r.content[0].text }] } };
    }
    if (uri === 'gods-eye://ui-tree') {
      const r = await executeTool('get_ui_tree', {});
      return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: r.content[0].text }] } };
    }
    if (uri === 'gods-eye://tokens.css') {
      const r = await executeTool('export_tokens_css', {});
      return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'text/css', text: r.content[0].text }] } };
    }
    return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown resource URI: ${uri}` } };
  }
  if (id === undefined || id === null) return null;
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

function startStdio() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
      return;
    }
    try {
      const response = await handleRequest(msg);
      if (response) {
        process.stdout.write(`${JSON.stringify(response)}\n`);
      }
    } catch (err) {
      if (msg.id !== undefined) {
        process.stdout.write(
          `${JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: err.message } })}\n`,
        );
      }
    }
  });
  process.stderr.write(`[gods-eye-mcp] Ready (agent=${DEFAULT_AGENT}, target=${BASE_URL})\n`);
}

if (process.argv[1] && process.argv[1].endsWith('mcp-server.js')) {
  startStdio();
}
