import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SceneStore } from '../server/store.js';

test('SceneStore initializes Claude Code, Antigravity, and Codex 3D avatars and UI panels', () => {
  const store = new SceneStore({ persist: false });
  assert.ok(store.state.agents['claude-code']);
  assert.ok(store.state.agents.antigravity);
  assert.ok(store.state.agents.codex);
  assert.ok(store.state.objects.some((o) => o.id === 'agent-claude'));
  assert.ok(store.state.objects.some((o) => o.id === 'agent-antigravity'));
  assert.ok(store.state.objects.some((o) => o.id === 'agent-codex'));
  assert.ok(store.state.uiPanels.length >= 3);
  store.dispose();
});

test('SceneStore tracks time-travel history, undo, redo, and jump', () => {
  const store = new SceneStore({ persist: false });
  const created = store.createObject({ name: 'Test Prism', geometry: 'octahedron', color: '#E07A5F' }, 'claude-code');
  assert.ok(store.state.objects.some((o) => o.id === created.id));
  assert.equal(store.historyIndex, 1);

  store.updateObject(created.id, { color: '#34D399' }, 'codex');
  assert.equal(store.state.objects.find((o) => o.id === created.id).color, '#34D399');
  assert.equal(store.historyIndex, 2);

  const undoRes = store.undo();
  assert.equal(undoRes.ok, true);
  assert.equal(store.state.objects.find((o) => o.id === created.id).color, '#E07A5F');

  const redoRes = store.redo();
  assert.equal(redoRes.ok, true);
  assert.equal(store.state.objects.find((o) => o.id === created.id).color, '#34D399');

  store.jumpToHistory(0);
  assert.ok(!store.state.objects.some((o) => o.id === created.id));
  store.dispose();
});

test('SceneStore handles UI panel updates, themes, annotations, and CSS token export', () => {
  const store = new SceneStore({ persist: false });
  store.updateUIPanel('ui-hero', { title: 'Updated Canvas', borderRadius: 24 }, 'antigravity');
  const uiTree = store.getUITree();
  assert.equal(uiTree.layers.find((l) => l.id === 'ui-hero').content.title, 'Updated Canvas');

  store.setTheme('daylight', 'user');
  assert.equal(store.state.theme, 'daylight');

  const pin = store.addAnnotation({ targetId: 'ui-hero', position: [0, 1.5, 2.2], text: 'Raise contrast', author: 'user' });
  assert.equal(pin.status, 'open');
  const resolved = store.resolveAnnotation(pin.id, 'Raised contrast in daylight theme', 'claude-code');
  assert.equal(resolved.status, 'resolved');

  const css = store.exportTokensCSS();
  assert.match(css, /--ge-bg:/);
  assert.match(css, /--agent-claude-code:/);
  assert.match(css, /--agent-antigravity:/);
  assert.match(css, /--agent-codex:/);
  store.dispose();
});

test('SceneStore QA Inspector warns at strictness >= 7, auto-fixes glitches, and saves Forma variants', () => {
  const store = new SceneStore({ persist: false });
  const lowCfg = store.updateInspectorConfig({ strictness: 4 });
  assert.equal(lowCfg.strictnessMeta.tier, 'Balanced');
  assert.equal(lowCfg.strictnessMeta.usageWarning, null);

  const highCfg = store.updateInspectorConfig({ strictness: 8 });
  assert.equal(highCfg.strictnessMeta.warningLevel, 'warn');
  assert.ok(highCfg.strictnessMeta.usageWarning);

  const critCfg = store.updateInspectorConfig({ strictness: 10 });
  assert.equal(critCfg.strictnessMeta.warningLevel, 'critical');

  // Create glitched object sunken below plinth with blowout emissive
  const badObj = store.createObject({
    name: 'Glitch Mesh',
    geometry: 'box',
    position: [0, -3.5, 0],
    emissiveIntensity: 3.5,
  }, 'codex');

  store.updateObject(badObj.id, {
    materialPreset: 'titanium',
    modifiers: { mirrorX: true, arrayMode: 'radial', arrayCount: 4, flatShading: true },
  }, 'antigravity');

  const report = store.runInspector({ targetId: badObj.id, strictness: 4, autoFix: true, hasReference: false });
  assert.ok(report.autoFixesApplied.length >= 1);
  assert.equal(report.verdict, 'PASS');

  // Save & load Forma design variant
  store.saveVariant('Variant A');
  assert.equal(store.state.variants.length, 1);
  store.loadVariant('Variant A');
  store.dispose();
});
