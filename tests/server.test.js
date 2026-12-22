import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGodsEyeServer } from '../server/index.js';

test('HTTP + WebSocket server broadcasts live mutations and coordinates screenshots', async () => {
  const instance = createGodsEyeServer({ persist: false });
  await new Promise((resolve) => instance.server.listen(0, '127.0.0.1', resolve));
  const addr = instance.server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const ws = new WebSocket(wsUrl);
  const messages = [];
  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });

  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString('utf8'));
    messages.push(msg);
    if (msg.type === 'capture:request') {
      ws.send(
        JSON.stringify({
          type: 'capture:response',
          requestId: msg.requestId,
          dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          angle: msg.angle,
          width: 1,
          height: 1,
        }),
      );
    }
  });

  try {
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.clients, 1);

    const created = await fetch(`${baseUrl}/api/objects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gods-Eye-Agent': 'codex' },
      body: JSON.stringify({ name: 'Live Sphere', geometry: 'sphere', color: '#34D399' }),
    }).then((r) => r.json());
    assert.equal(created.name, 'Live Sphere');

    const shot = await fetch(`${baseUrl}/api/screenshot?capture=1&angle=front`).then((r) => r.json());
    assert.equal(shot.angle, 'front');
    assert.ok(shot.dataUrl.startsWith('data:image/png;base64,'));

    // Wait briefly for broadcast arrival
    await new Promise((r) => setTimeout(r, 60));
    assert.ok(messages.some((m) => m.type === 'state:update' && m.author === 'codex'));
    assert.ok(messages.some((m) => m.type === 'beam' && m.beam.agentId === 'codex'));
  } finally {
    ws.close();
    await instance.close();
  }
});
