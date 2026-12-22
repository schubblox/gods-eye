/**
 * Optional live multi-agent simulation choreography for demos and visual testing.
 * Lets users watch Claude Code, Antigravity, and Codex inspect and live-edit the UI & 3D models.
 */

export class AgentSimulator {
  constructor(store) {
    this.store = store;
    this.running = false;
    this.timer = null;
    this.stepIndex = 0;
  }

  isRunning() {
    return this.running;
  }

  start(intervalMs = 2300) {
    if (this.running) return { running: true };
    this.running = true;
    this.stepIndex = 0;
    this.store.emit({ type: 'demo:status', running: true });
    this._runNext();
    this.timer = setInterval(() => this._runNext(), intervalMs);
    return { running: true };
  }

  stop() {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const agentId of ['claude-code', 'antigravity', 'codex']) {
      if (this.store.state.agents[agentId]) {
        this.store.setAgentStatus(agentId, 'idle', 'Standing by', null);
      }
    }
    this.store.emit({ type: 'demo:status', running: false });
    return { running: false };
  }

  toggle() {
    return this.running ? this.stop() : this.start();
  }

  _runNext() {
    if (!this.running) return;
    const steps = [
      () => {
        this.store.setAgentStatus('claude-code', 'inspecting', 'Inspecting Hero Header Panel contrast & spacing', 'ui-hero');
        this.store.emitBeam('claude-code', 'ui-hero', 'inspect');
      },
      () => {
        this.store.setAgentStatus('claude-code', 'editing', 'Refining Hero Header badge & border radius', 'ui-hero');
        if (this.store.state.uiPanels.some((p) => p.id === 'ui-hero')) {
          this.store.updateUIPanel('ui-hero', {
            badge: 'CLAUDE PASS',
            accentColor: '#E07A5F',
            borderRadius: 22,
          }, 'claude-code');
        }
      },
      () => {
        this.store.setAgentStatus('antigravity', 'thinking', 'Computing exploded UI Z-stack spacing', 'ui-metrics');
        this.store.emitBeam('antigravity', 'hero-core', 'analyze');
      },
      () => {
        this.store.setAgentStatus('antigravity', 'editing', 'Sculpting central artifact material & lighting', 'hero-core');
        if (this.store.state.objects.some((o) => o.id === 'hero-core')) {
          this.store.updateObject('hero-core', {
            color: '#7DD3FC',
            metalness: 0.92,
            roughness: 0.14,
            emissive: '#38BDF8',
            emissiveIntensity: 0.28,
            spinSpeed: 0.65,
          }, 'antigravity');
        }
        this.store.updateEnvironment({ uiExploded: true, uiExplodeGap: 1.25 }, 'antigravity');
      },
      () => {
        this.store.setAgentStatus('codex', 'inspecting', 'Auditing Design Token Card & relay node balance', 'ui-controls');
        this.store.emitBeam('codex', 'orb-node-b', 'inspect');
      },
      () => {
        this.store.setAgentStatus('codex', 'verifying', 'Syncing emerald token palette & verifying FPS', 'ui-controls');
        if (this.store.state.uiPanels.some((p) => p.id === 'ui-controls')) {
          this.store.updateUIPanel('ui-controls', {
            badge: 'VERIFIED',
            accentColor: '#34D399',
            metrics: [
              { label: 'Checks', value: 'PASS' },
              { label: 'Drift', value: '0px' },
            ],
          }, 'codex');
        }
      },
      () => {
        this.store.setAgentStatus('claude-code', 'completed', 'Header update complete', 'ui-hero');
        this.store.setAgentStatus('antigravity', 'editing', 'Collapsing UI stack back to amphitheater', 'ui-hero');
        this.store.updateEnvironment({ uiExploded: false }, 'antigravity');
        if (this.store.state.objects.some((o) => o.id === 'hero-core')) {
          this.store.updateObject('hero-core', {
            color: '#CBD5E1',
            emissiveIntensity: 0.14,
            spinSpeed: 0.34,
          }, 'antigravity');
        }
        if (this.store.state.uiPanels.some((p) => p.id === 'ui-hero')) {
          this.store.updateUIPanel('ui-hero', {
            badge: 'v1.0 LIVE',
            accentColor: '#38BDF8',
            borderRadius: 18,
          }, 'claude-code');
        }
      },
      () => {
        this.store.setAgentStatus('codex', 'completed', 'All spatial assertions green', 'hero-core');
        this.store.setAgentStatus('antigravity', 'completed', 'Scene synchronized across agents', 'ui-metrics');
      },
    ];

    try {
      const fn = steps[this.stepIndex % steps.length];
      fn();
      this.stepIndex += 1;
    } catch (err) {
      console.error('[gods-eye] Simulator step error:', err.message);
    }
  }
}
