/**
 * Client reactive state store & HTTP/WebSocket bridge for God's Eye Studio.
 */

export class StudioClient {
  constructor() {
    this.state = null;
    this.cameraPresets = {};
    this.demoRunning = false;
    this.clientsCount = 1;
    this.connected = false;
    this.ws = null;
    this.reconnectTimer = null;
    this.soundEnabled = false;
    this.listeners = new Set();
    this.apiBase = '';
    this.rpcSeq = 1;
    this.rpcPending = new Map();
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event) {
    for (const fn of this.listeners) {
      try {
        fn(event);
      } catch (err) {
        console.error('[studio-client] listener error', err);
      }
    }
  }

  async connect() {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        this.state = data;
        this.cameraPresets = data.cameraPresets || {};
        this.demoRunning = Boolean(data.demoRunning);
        this.clientsCount = data.clients || 1;
        this.emit({ type: 'state', state: this.state, reason: 'bootstrap' });
      }
    } catch (err) {
      console.error('[studio-client] Failed initial state fetch', err);
    }
    this._openSocket();
  }

  _openSocket() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.connected = true;
      this.emit({ type: 'connection', connected: true });
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'rpc:res') {
        const waiter = this.rpcPending.get(msg.rpcId);
        if (waiter) {
          clearTimeout(waiter.timer);
          this.rpcPending.delete(msg.rpcId);
          if (msg.ok) waiter.resolve(msg.data);
          else waiter.reject(new Error(msg.error || 'WS action failed'));
        }
        return;
      }
      if (msg.type === 'init') {
        this.state = msg.state;
        this.cameraPresets = msg.cameraPresets || this.cameraPresets;
        this.demoRunning = Boolean(msg.demoRunning);
        this.clientsCount = msg.clients || 1;
        this.emit({ type: 'state', state: this.state, reason: 'init' });
        return;
      }
      if (msg.type === 'state:update') {
        this.state = msg.state;
        this.emit({
          type: 'state',
          state: this.state,
          author: msg.author,
          action: msg.action,
          summary: msg.summary,
          targetId: msg.targetId,
        });
        return;
      }
      if (msg.type === 'agent:status') {
        if (this.state?.agents && msg.agent) {
          this.state.agents[msg.agent.id] = msg.agent;
          if (msg.activity && Array.isArray(this.state.activity)) {
            this.state.activity.unshift(msg.activity);
          }
          this.emit({ type: 'agent:status', agent: msg.agent });
        }
        return;
      }
      if (msg.type === 'selection:change') {
        if (this.state) {
          this.state.selection = msg.selection;
          this.emit({ type: 'selection', selection: msg.selection });
        }
        return;
      }
      if (msg.type === 'camera:move') {
        if (this.state) this.state.camera = msg.camera;
        this.emit({ type: 'camera:move', camera: msg.camera, author: msg.author });
        return;
      }
      if (msg.type === 'beam') {
        this.emit({ type: 'beam', beam: msg.beam });
        return;
      }
      if (msg.type === 'demo:status') {
        this.demoRunning = Boolean(msg.running);
        this.emit({ type: 'demo:status', running: this.demoRunning });
        return;
      }
      if (msg.type === 'clients:count') {
        this.clientsCount = msg.clients;
        this.emit({ type: 'clients', clients: msg.clients });
        return;
      }
      if (msg.type === 'capture:request') {
        this.emit({ type: 'capture:request', requestId: msg.requestId, angle: msg.angle });
      }
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      for (const waiter of this.rpcPending.values()) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error('WebSocket disconnected'));
      }
      this.rpcPending.clear();
      this.emit({ type: 'connection', connected: false });
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this._openSocket(), 1800);
    });

    ws.addEventListener('error', () => {
      this.connected = false;
      this.emit({ type: 'connection', connected: false });
    });
  }

  sendWS(payload) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  rpc(wsPayload, fallbackFn) {
    if (this.ws && this.ws.readyState === 1) {
      const rpcId = this.rpcSeq++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.rpcPending.delete(rpcId);
          reject(new Error(`Timeout waiting for ${wsPayload.type}`));
        }, 5000);
        this.rpcPending.set(rpcId, { resolve, reject, timer });
        this.ws.send(JSON.stringify({ ...wsPayload, rpcId, author: 'user' }));
      });
    }
    return fallbackFn();
  }

  async api(path, method = 'GET', body = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Gods-Eye-Agent': 'user' },
    };
    if (body !== null && method !== 'GET' && method !== 'DELETE') {
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.headers.get('content-type')?.includes('application/json') ? res.json() : res.text();
  }

  updateObject(id, patch) {
    return this.rpc({ type: 'object:update', id, patch }, () => this.api(`/api/objects/${encodeURIComponent(id)}`, 'PATCH', patch));
  }
  createObject(payload) {
    return this.rpc({ type: 'object:create', payload }, () => this.api('/api/objects', 'POST', payload));
  }
  deleteObject(id) {
    return this.rpc({ type: 'object:delete', id }, () => this.api(`/api/objects/${encodeURIComponent(id)}`, 'DELETE'));
  }
  groundObject(id) {
    return this.rpc({ type: 'object:ground', id }, () => this.api(`/api/objects/${encodeURIComponent(id)}/ground`, 'POST', {}));
  }
  updateInspectorConfig(patch) {
    return this.rpc({ type: 'inspector:config', patch }, () => this.api('/api/inspector/config', 'PATCH', patch));
  }
  runInspector(options = {}) {
    return this.rpc({ type: 'inspector:run', options }, () => this.api('/api/inspector/run', 'POST', options));
  }
  saveVariant(label) {
    return this.rpc({ type: 'variant:save', label }, () => this.api('/api/variants/save', 'POST', { label }));
  }
  loadVariant(id) {
    return this.rpc({ type: 'variant:load', id }, () => this.api('/api/variants/load', 'POST', { id }));
  }
  updateUIPanel(id, patch) {
    return this.rpc({ type: 'ui:update', id, patch }, () => this.api(`/api/ui/panels/${encodeURIComponent(id)}`, 'PATCH', patch));
  }
  createUIPanel(payload) {
    return this.rpc({ type: 'ui:create', payload }, () => this.api('/api/ui/panels', 'POST', payload));
  }
  deleteUIPanel(id) {
    return this.rpc({ type: 'ui:delete', id }, () => this.api(`/api/ui/panels/${encodeURIComponent(id)}`, 'DELETE'));
  }
  updateEnvironment(patch) {
    return this.rpc({ type: 'environment:update', patch }, () => this.api('/api/environment', 'PATCH', patch));
  }
  setTheme(themeId) {
    return this.rpc({ type: 'theme:set', themeId }, () => this.api('/api/theme', 'POST', { themeId }));
  }
  setSelection(selectedId, selectedKind = 'object') {
    if (this.state) {
      this.state.selection = { selectedId, selectedKind, updatedBy: 'user', updatedAt: new Date().toISOString() };
      this.emit({ type: 'selection', selection: this.state.selection });
    }
    if (!this.sendWS({ type: 'selection:change', selectedId, selectedKind, author: 'user' })) {
      return this.api('/api/selection', 'POST', { selectedId, selectedKind });
    }
  }
  setAgentStatus(agentId, status, detail = '', targetId = null) {
    return this.rpc(
      { type: 'agent:status', agentId, status, detail, targetId },
      () => this.api(`/api/agents/${encodeURIComponent(agentId)}/status`, 'POST', { status, detail, targetId }),
    );
  }
  registerAgent(payload) {
    return this.rpc({ type: 'agent:register', payload }, () => this.api('/api/agents', 'POST', payload));
  }
  emitBeam(agentId, targetId, intent = 'inspect') {
    return this.rpc({ type: 'beam', agentId, targetId, intent }, () => this.api('/api/beams', 'POST', { agentId, targetId, intent }));
  }
  addAnnotation(payload) {
    return this.rpc({ type: 'annotation:add', payload }, () => this.api('/api/annotations', 'POST', payload));
  }
  resolveAnnotation(id, note = '') {
    return this.rpc({ type: 'annotation:resolve', id, note }, () => this.api(`/api/annotations/${encodeURIComponent(id)}/resolve`, 'POST', { note }));
  }
  applyPreset(id) {
    return this.rpc({ type: 'preset:apply', presetId: id }, () => this.api(`/api/presets/${encodeURIComponent(id)}`, 'POST', {}));
  }
  importScene(json) {
    return this.rpc({ type: 'scene:import', payload: json }, () => this.api('/api/scene/import', 'POST', json));
  }
  resetScene() {
    return this.rpc({ type: 'scene:reset' }, () => this.api('/api/scene/reset', 'POST', {}));
  }
  undo() {
    return this.rpc({ type: 'history:undo' }, () => this.api('/api/history/undo', 'POST', {}));
  }
  redo() {
    return this.rpc({ type: 'history:redo' }, () => this.api('/api/history/redo', 'POST', {}));
  }
  jumpToHistory(index) {
    return this.rpc({ type: 'history:jump', index }, () => this.api('/api/history/jump', 'POST', { index }));
  }
  toggleDemo() {
    return this.rpc({ type: 'demo:toggle' }, () => this.api('/api/demo/toggle', 'POST', {}));
  }
  fetchTokensCSS() {
    return this.rpc({ type: 'tokens:css' }, () => this.api('/api/tokens.css', 'GET'));
  }
}
