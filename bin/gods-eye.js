#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const cmd = args[0] || 'help';

function getFlag(name, fallback = null) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1];
  const eq = args.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  return fallback;
}

function spawnChild(bin, childArgs, env = {}) {
  const child = spawn(bin, childArgs, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  return child;
}

async function main() {
  if (cmd === 'serve' || cmd === 'demo') {
    const port = getFlag('--port', process.env.GODS_EYE_PORT || '4310');
    const serverArgs = [path.join(repoRoot, 'server/index.js')];
    if (cmd === 'demo' || args.includes('--demo')) serverArgs.push('--demo');
    spawnChild(process.execPath, serverArgs, { GODS_EYE_PORT: port });
    return;
  }

  if (cmd === 'dev') {
    const port = getFlag('--port', process.env.GODS_EYE_PORT || '4310');
    const server = spawnChild(process.execPath, [path.join(repoRoot, 'server/index.js')], { GODS_EYE_PORT: port });
    const viteBin = path.join(repoRoot, 'node_modules/.bin/vite');
    const web = spawnChild(viteBin, ['--config', path.join(repoRoot, 'web/vite.config.js')]);
    const stop = () => {
      server.kill('SIGTERM');
      web.kill('SIGTERM');
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    return;
  }

  if (cmd === 'mcp') {
    const agent = getFlag('--agent', process.env.GODS_EYE_AGENT || 'claude-code');
    const url = getFlag('--url', process.env.GODS_EYE_URL || 'http://127.0.0.1:4310');
    spawnChild(process.execPath, [path.join(repoRoot, 'server/mcp-server.js')], {
      GODS_EYE_AGENT: agent,
      GODS_EYE_URL: url,
    });
    return;
  }

  if (cmd === 'status') {
    const url = (getFlag('--url', process.env.GODS_EYE_URL || 'http://127.0.0.1:4310')).replace(/\/$/, '');
    try {
      const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      console.log(JSON.stringify(data, null, 2));
    } catch (err) {
      console.error(`God's Eye server unreachable at ${url}: ${err.message}`);
      process.exit(1);
    }
    return;
  }

  if (cmd === 'init') {
    const target = getFlag('--agent', 'all');
    const outDir = path.resolve(getFlag('--dir', process.cwd()));
    const url = getFlag('--url', 'http://127.0.0.1:4310');
    const mcpPath = path.join(repoRoot, 'server/mcp-server.js');
    fs.mkdirSync(outDir, { recursive: true });

    if (target === 'claude' || target === 'all') {
      const claudeCfg = {
        mcpServers: {
          'gods-eye': {
            command: 'node',
            args: [mcpPath],
            env: { GODS_EYE_URL: url, GODS_EYE_AGENT: 'claude-code' },
          },
        },
      };
      const file = path.join(outDir, '.mcp.json');
      fs.writeFileSync(file, JSON.stringify(claudeCfg, null, 2) + '\n', 'utf8');
      console.log(`Wrote Claude Code MCP config -> ${file}`);
    }

    if (target === 'antigravity' || target === 'all') {
      const agyCfg = {
        mcpServers: {
          'gods-eye': {
            command: 'node',
            args: [mcpPath],
            env: { GODS_EYE_URL: url, GODS_EYE_AGENT: 'antigravity' },
          },
        },
      };
      const file = path.join(outDir, 'antigravity.mcp.json');
      fs.writeFileSync(file, JSON.stringify(agyCfg, null, 2) + '\n', 'utf8');
      console.log(`Wrote Antigravity MCP snippet -> ${file} (merge into ~/.gemini/antigravity/mcp_config.json)`);
    }

    if (target === 'codex' || target === 'all') {
      const toml = `[mcp_servers.gods-eye]
command = "node"
args = ["${mcpPath}"]

[mcp_servers.gods-eye.env]
GODS_EYE_URL = "${url}"
GODS_EYE_AGENT = "codex"
`;
      const file = path.join(outDir, 'codex.config.toml');
      fs.writeFileSync(file, toml, 'utf8');
      console.log(`Wrote Codex MCP snippet -> ${file} (merge into ~/.codex/config.toml)`);
    }
    return;
  }

  console.log(`God's Eye CLI — Live UI & 3D Studio for Claude Code, Antigravity, and Codex

Usage:
  gods-eye serve [--port 4310] [--demo]   Start studio server & WebSocket bridge
  gods-eye dev [--port 4310]              Start server + Vite hot-reload dev UI
  gods-eye demo [--port 4310]             Start studio with multi-agent simulation
  gods-eye mcp [--agent <id>] [--url ...] Start MCP stdio server for AI agents
  gods-eye init --agent <claude|antigravity|codex|all> [--dir .]
  gods-eye status [--url ...]             Check running server health
`);
}

main();
