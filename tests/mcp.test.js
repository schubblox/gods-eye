import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createGodsEyeServer } from '../server/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mcpScript = path.resolve(__dirname, '../server/mcp-server.js');

test('MCP stdio server handles initialize, tools/list, and live scene mutations', async () => {
  const instance = createGodsEyeServer({ persist: false });
  await new Promise((resolve) => instance.server.listen(0, '127.0.0.1', resolve));
  const port = instance.server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const child = spawn(process.execPath, [mcpScript], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, GODS_EYE_URL: baseUrl, GODS_EYE_AGENT: 'antigravity' },
  });

  const rl = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    const resolve = pending.get(msg.id);
    if (resolve) {
      pending.delete(msg.id);
      resolve(msg);
    }
  });

  const rpc = (id, method, params = {}) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`RPC timeout for ${method}`)), 5000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });

  try {
    const init = await rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } });
    assert.equal(init.result.serverInfo.name, 'gods-eye');

    const tools = await rpc(2, 'tools/list');
    assert.ok(tools.result.tools.length >= 18);
    assert.ok(tools.result.tools.some((t) => t.name === 'capture_view'));
    assert.ok(tools.result.tools.some((t) => t.name === 'update_ui_panel'));

    const created = await rpc(3, 'tools/call', {
      name: 'create_object',
      arguments: { name: 'MCP Cube', geometry: 'box', color: '#38BDF8', position: [1, 2, 0] },
    });
    assert.ok(!created.result.isError);
    assert.match(created.result.content[0].text, /MCP Cube/);

    const sceneRes = await rpc(4, 'tools/call', { name: 'get_scene', arguments: { detail: 'summary' } });
    const parsed = JSON.parse(sceneRes.result.content[0].text);
    assert.ok(parsed.objects.some((o) => o.name === 'MCP Cube'));

    const resources = await rpc(5, 'resources/list');
    assert.equal(resources.result.resources.length, 3);
  } finally {
    child.kill('SIGTERM');
    rl.close();
    await instance.close();
  }
});
