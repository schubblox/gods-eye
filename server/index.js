import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { SceneStore } from './store.js';
import { AgentSimulator } from './simulator.js';
import { CAMERA_PRESETS, THEMES } from './presets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST = path.resolve(__dirname, '../dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Gods-Eye-Agent',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, status, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthor(req, body) {
  const headerAuthor = req.headers['x-gods-eye-agent'];
  if (typeof headerAuthor === 'string' && headerAuthor.trim()) return headerAuthor.trim();
  if (body && typeof body.author === 'string' && body.author.trim()) return body.author.trim();
  return 'user';
}

export function createGodsEyeServer(options = {}) {
  const distDir = options.distDir || DEFAULT_DIST;
  const store = options.store || new SceneStore({ persist: options.persist !== false, dataDir: options.dataDir });
  const simulator = new AgentSimulator(store);
  const wsClients = new Set();

  function broadcast(message, exclude = null) {
    const serialized = JSON.stringify(message);
    for (const client of wsClients) {
      if (client !== exclude && client.readyState === 1) {
        client.send(serialized);
      }
    }
  }

  const unsubscribe = store.subscribe((event) => {
    broadcast(event);
  });

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = urlObj.pathname;

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Gods-Eye-Agent',
      });
      res.end();
      return;
    }

    try {
      if (pathname === '/api/health' && method === 'GET') {
        return sendJSON(res, 200, {
          ok: true,
          name: "God's Eye",
          version: '1.0.0',
          clients: wsClients.size,
          demoRunning: simulator.isRunning(),
          hasScreenshot: Boolean(store.latestScreenshot),
          agents: Object.keys(store.state.agents),
        });
      }

      if (pathname === '/api/state' && method === 'GET') {
        return sendJSON(res, 200, {
          ...store.getFullState(),
          demoRunning: simulator.isRunning(),
          clients: wsClients.size,
          cameraPresets: CAMERA_PRESETS,
        });
      }

      if (pathname === '/api/scene/summary' && method === 'GET') {
        return sendJSON(res, 200, store.getSceneSummary());
      }

      if (pathname === '/api/ui/tree' && method === 'GET') {
        return sendJSON(res, 200, store.getUITree());
      }

      if (pathname === '/api/tokens.css' && method === 'GET') {
        return sendText(res, 200, store.exportTokensCSS(), 'text/css; charset=utf-8');
      }

      if (pathname === '/api/themes' && method === 'GET') {
        return sendJSON(res, 200, THEMES);
      }

      if (pathname === '/api/screenshot' && method === 'GET') {
        const shouldCapture = urlObj.searchParams.get('capture') === '1';
        const angle = urlObj.searchParams.get('angle') || 'current';
        if (shouldCapture && wsClients.size > 0) {
          const shot = await store.requestScreenshot(angle, 4000);
          if (!shot) return sendJSON(res, 404, { error: 'No browser screenshot available yet' });
          return sendJSON(res, 200, shot);
        }
        if (!store.latestScreenshot) {
          return sendJSON(res, 404, { error: 'No screenshot captured yet. Open the God\'s Eye web studio to capture live frames.' });
        }
        return sendJSON(res, 200, store.latestScreenshot);
      }

      if (pathname === '/api/screenshot' && method === 'POST') {
        const body = await readBody(req, 12 * 1024 * 1024);
        const saved = store.storeScreenshot(body);
        if (!saved) return sendJSON(res, 400, { error: 'Invalid screenshot payload' });
        return sendJSON(res, 200, { ok: true, timestamp: saved.timestamp, angle: saved.angle });
      }

      if (pathname === '/api/objects' && method === 'GET') {
        return sendJSON(res, 200, store.state.objects);
      }

      if (pathname === '/api/objects' && method === 'POST') {
        const body = await readBody(req);
        const obj = store.createObject(body, getAuthor(req, body));
        return sendJSON(res, 201, obj);
      }

      if (pathname.startsWith('/api/objects/')) {
        const id = decodeURIComponent(pathname.slice('/api/objects/'.length));
        if (method === 'PATCH' || method === 'PUT') {
          const body = await readBody(req);
          const obj = store.updateObject(id, body, getAuthor(req, body));
          return sendJSON(res, 200, obj);
        }
        if (method === 'DELETE') {
          const author = getAuthor(req, null);
          return sendJSON(res, 200, store.deleteObject(id, author));
        }
      }

      if (pathname === '/api/ui/panels' && method === 'GET') {
        return sendJSON(res, 200, store.state.uiPanels);
      }

      if (pathname === '/api/ui/panels' && method === 'POST') {
        const body = await readBody(req);
        const panel = store.createUIPanel(body, getAuthor(req, body));
        return sendJSON(res, 201, panel);
      }

      if (pathname.startsWith('/api/ui/panels/')) {
        const id = decodeURIComponent(pathname.slice('/api/ui/panels/'.length));
        if (method === 'PATCH' || method === 'PUT') {
          const body = await readBody(req);
          const panel = store.updateUIPanel(id, body, getAuthor(req, body));
          return sendJSON(res, 200, panel);
        }
        if (method === 'DELETE') {
          const author = getAuthor(req, null);
          return sendJSON(res, 200, store.deleteUIPanel(id, author));
        }
      }

      if (pathname === '/api/environment' && (method === 'PATCH' || method === 'POST')) {
        const body = await readBody(req);
        return sendJSON(res, 200, store.updateEnvironment(body, getAuthor(req, body)));
      }

      if (pathname === '/api/theme' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.setTheme(body.themeId || body.theme, getAuthor(req, body)));
      }

      if (pathname === '/api/camera' && method === 'POST') {
        const body = await readBody(req);
        const preset = body.preset && CAMERA_PRESETS[body.preset] ? CAMERA_PRESETS[body.preset] : null;
        return sendJSON(res, 200, store.setCamera(preset || body, getAuthor(req, body)));
      }

      if (pathname === '/api/selection' && method === 'GET') {
        return sendJSON(res, 200, store.state.selection);
      }

      if (pathname === '/api/selection' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.setSelection(body.selectedId, body.selectedKind, getAuthor(req, body)));
      }

      if (pathname === '/api/agents' && method === 'GET') {
        return sendJSON(res, 200, store.state.agents);
      }

      if (pathname === '/api/agents' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 201, store.registerAgent(body));
      }

      if (pathname.startsWith('/api/agents/') && pathname.endsWith('/status') && method === 'POST') {
        const agentId = decodeURIComponent(pathname.slice('/api/agents/'.length, -'/status'.length));
        const body = await readBody(req);
        return sendJSON(res, 200, store.setAgentStatus(agentId, body.status, body.detail || body.statusDetail || '', body.targetId || null));
      }

      if (pathname === '/api/beams' && method === 'POST') {
        const body = await readBody(req);
        const beam = store.emitBeam(body.agentId || 'antigravity', body.targetId, body.intent || 'inspect');
        if (!beam) return sendJSON(res, 400, { error: 'Unknown agentId for beam' });
        return sendJSON(res, 200, beam);
      }

      if (pathname === '/api/annotations' && method === 'GET') {
        return sendJSON(res, 200, store.state.annotations);
      }

      if (pathname === '/api/annotations' && method === 'POST') {
        const body = await readBody(req);
        const pin = store.addAnnotation({ ...body, author: getAuthor(req, body) });
        return sendJSON(res, 201, pin);
      }

      if (pathname.startsWith('/api/annotations/') && pathname.endsWith('/resolve') && method === 'POST') {
        const id = decodeURIComponent(pathname.slice('/api/annotations/'.length, -'/resolve'.length));
        const body = await readBody(req);
        return sendJSON(res, 200, store.resolveAnnotation(id, body.note || body.resolutionNote || '', getAuthor(req, body)));
      }

      if (pathname === '/api/history/undo' && method === 'POST') {
        return sendJSON(res, 200, store.undo());
      }

      if (pathname === '/api/history/redo' && method === 'POST') {
        return sendJSON(res, 200, store.redo());
      }

      if (pathname === '/api/history/jump' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.jumpToHistory(body.index));
      }

      if (pathname.startsWith('/api/presets/') && method === 'POST') {
        const id = decodeURIComponent(pathname.slice('/api/presets/'.length));
        const body = await readBody(req);
        return sendJSON(res, 200, store.applyPreset(id, getAuthor(req, body)));
      }

      if (pathname === '/api/scene/import' && method === 'POST') {
        const body = await readBody(req, 12 * 1024 * 1024);
        return sendJSON(res, 200, store.importScene(body, getAuthor(req, body)));
      }

      if (pathname.startsWith('/api/objects/') && pathname.endsWith('/ground') && method === 'POST') {
        const id = decodeURIComponent(pathname.slice('/api/objects/'.length, -'/ground'.length));
        return sendJSON(res, 200, store.groundObject(id, getAuthor(req, null)));
      }

      if (pathname === '/api/inspector/config' && (method === 'GET' || method === 'PATCH' || method === 'POST')) {
        if (method === 'GET') return sendJSON(res, 200, store.state.inspector || { strictness: 4, autoFix: true });
        const body = await readBody(req);
        return sendJSON(res, 200, store.updateInspectorConfig(body, getAuthor(req, body)));
      }

      if (pathname === '/api/inspector/run' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.runInspector(body, getAuthor(req, body)));
      }

      if (pathname === '/api/variants/save' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.saveVariant(body.label || 'Variant A', getAuthor(req, body)));
      }

      if (pathname === '/api/variants/load' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.loadVariant(body.id || body.label, getAuthor(req, body)));
      }

      if (pathname === '/api/scene/reset' && method === 'POST') {
        const body = await readBody(req);
        return sendJSON(res, 200, store.resetScene(getAuthor(req, body)));
      }

      if (pathname === '/api/demo/start' && method === 'POST') {
        return sendJSON(res, 200, simulator.start());
      }

      if (pathname === '/api/demo/stop' && method === 'POST') {
        return sendJSON(res, 200, simulator.stop());
      }

      if (pathname === '/api/demo/toggle' && method === 'POST') {
        return sendJSON(res, 200, simulator.toggle());
      }

      if (pathname.startsWith('/api/')) {
        return sendJSON(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
      }

      // Serve static built app from dist/
      const safePath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(distDir, safePath === '/' ? 'index.html' : safePath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        return sendText(
          res,
          200,
          `God's Eye server is running. Build the studio UI with "npm run build" or start Vite dev server with "npm run dev".\nAPI ready at /api/state`,
          'text/plain; charset=utf-8',
        );
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      const msg = err?.message || 'Internal server error';
      const status = /not found|Unknown/i.test(msg) ? 404 : /Invalid|required|too large/i.test(msg) ? 400 : 500;
      return sendJSON(res, status, { error: msg });
    }
  });

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    wsClients.add(ws);
    ws.send(
      JSON.stringify({
        type: 'init',
        state: store.getFullState(),
        demoRunning: simulator.isRunning(),
        clients: wsClients.size,
        cameraPresets: CAMERA_PRESETS,
      }),
    );
    broadcast({ type: 'clients:count', clients: wsClients.size }, ws);

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        return;
      }
      const author = msg.author || 'user';
      const ack = (ok, dataOrErr) => {
        if (msg.rpcId !== undefined) {
          ws.send(JSON.stringify({
            type: 'rpc:res',
            rpcId: msg.rpcId,
            ok,
            ...(ok ? { data: dataOrErr } : { error: dataOrErr }),
          }));
        }
      };
      try {
        switch (msg.type) {
          case 'object:create':
            ack(true, store.createObject(msg.payload || {}, author));
            break;
          case 'object:update':
            ack(true, store.updateObject(msg.id, msg.patch, author));
            break;
          case 'object:delete':
            ack(true, store.deleteObject(msg.id, author));
            break;
          case 'object:ground':
            ack(true, store.groundObject(msg.id, author));
            break;
          case 'inspector:config':
            ack(true, store.updateInspectorConfig(msg.patch || {}, author));
            break;
          case 'inspector:run':
            ack(true, store.runInspector(msg.options || {}, author));
            break;
          case 'variant:save':
            ack(true, store.saveVariant(msg.label || 'Variant A', author));
            break;
          case 'variant:load':
            ack(true, store.loadVariant(msg.id, author));
            break;
          case 'ui:create':
            ack(true, store.createUIPanel(msg.payload || {}, author));
            break;
          case 'ui:update':
            ack(true, store.updateUIPanel(msg.id, msg.patch, author));
            break;
          case 'ui:delete':
            ack(true, store.deleteUIPanel(msg.id, author));
            break;
          case 'environment:update':
            ack(true, store.updateEnvironment(msg.patch, author));
            break;
          case 'theme:set':
            ack(true, store.setTheme(msg.themeId, author));
            break;
          case 'preset:apply':
            ack(true, store.applyPreset(msg.presetId, author));
            break;
          case 'scene:import':
            ack(true, store.importScene(msg.payload, author));
            break;
          case 'scene:reset':
            ack(true, store.resetScene(author));
            break;
          case 'selection:change':
            ack(true, store.setSelection(msg.selectedId, msg.selectedKind, author));
            break;
          case 'camera:move':
            ack(true, store.setCamera(msg.camera, author));
            break;
          case 'agent:status':
            ack(true, store.setAgentStatus(msg.agentId, msg.status, msg.detail || '', msg.targetId || null));
            break;
          case 'agent:register':
            ack(true, store.registerAgent(msg.payload || {}));
            break;
          case 'annotation:add':
            ack(true, store.addAnnotation({ ...(msg.payload || {}), author }));
            break;
          case 'annotation:resolve':
            ack(true, store.resolveAnnotation(msg.id, msg.note || '', author));
            break;
          case 'history:undo':
            ack(true, store.undo());
            break;
          case 'history:redo':
            ack(true, store.redo());
            break;
          case 'history:jump':
            ack(true, store.jumpToHistory(msg.index));
            break;
          case 'demo:toggle':
            ack(true, simulator.toggle());
            break;
          case 'demo:start':
            ack(true, simulator.start());
            break;
          case 'demo:stop':
            ack(true, simulator.stop());
            break;
          case 'tokens:css':
            ack(true, store.exportTokensCSS());
            break;
          case 'capture:response':
            store.storeScreenshot(msg);
            break;
          case 'beam':
            ack(true, store.emitBeam(msg.agentId, msg.targetId, msg.intent));
            break;
          case 'ping':
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
            break;
          default:
            break;
        }
      } catch (err) {
        ack(false, err.message);
        ws.send(JSON.stringify({ type: 'error', message: err.message }));
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
      broadcast({ type: 'clients:count', clients: wsClients.size });
    });
  });

  function close() {
    simulator.stop();
    unsubscribe();
    store.dispose();
    for (const client of wsClients) {
      try {
        client.close();
      } catch {
        // ignore
      }
    }
    wss.close();
    return new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, wss, store, simulator, close };
}

// Run standalone if executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.GODS_EYE_PORT || process.env.PORT || 4310);
  const host = process.env.GODS_EYE_HOST || '127.0.0.1';
  const startDemo = process.argv.includes('--demo');
  const instance = createGodsEyeServer();
  instance.server.listen(port, host, () => {
    console.log(`[gods-eye] Studio & Live Sync API listening on http://${host}:${port}`);
    console.log(`[gods-eye] WebSocket live bridge ready at ws://${host}:${port}/ws`);
    if (startDemo) {
      instance.simulator.start();
      console.log('[gods-eye] Multi-agent demo choreography enabled.');
    }
  });

  const shutdown = async () => {
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
