# God's Eye

**Live UI & 3D spatial studio + MCP server** that lets **Claude Code**, **Antigravity**, and **Codex** visually inspect your interface and 3D models, represent each agent as a distinct animated 3D construct, and perform live bidirectional edits.

---

## What It Does

- **Multi-Agent 3D Presence**: Claude Code, Antigravity, and Codex each have their own bespoke procedural 3D avatar inside the WebGL stage that reacts in real time (`thinking`, `inspecting`, `editing`, `verifying`, `completed`, `error`) and fires curved energy beams at the exact object or UI panel it touches.
  - **Claude Code** (`sentinel`) — Warm terracotta octahedron sentinel with orbiting shield shards and floating visor ring.
  - **Antigravity** (`gyro`) — Obsidian & sky-cyan inverted levitation core with counter-rotating gimbal rings and ascending particle motes.
  - **Codex** (`monolith`) — Precision lattice monolith with orbiting data cubes and a vertical holographic scan band.
- **Agents Actually *See* the Scene**: Spec-compliant **MCP stdio server** (`server/mcp-server.js`) returns live WebGL PNG screenshots via `capture_view`, the structured 3D scene graph via `get_scene`, and the UI layer stack + tokens via `get_ui_tree`.
- **Live Bidirectional Customization**:
  - **Interactive 3D Studio UI**: Select, Translate (`W`), Rotate (`E`), and Scale (`R`) gizmos; full material/lighting/theme inspector; live UI panel copy/token editor; drag-and-drop `.glb` / `.gltf` / `.json` import.
  - **4 Curated Studio Themes**: `Obsidian Studio` (default), `Gallery Daylight`, `Blueprint CAD`, and `Amber Darkroom`.
  - **Live Agent Control**: Agents update objects, UI panels, themes, lighting, camera angles, and annotations over MCP or REST/WebSocket with instant broadcast to every open viewer.

## Bonus Features Built In

1. **Time-Travel History & Diff Scrubber**: Every user and agent edit creates an author-tagged snapshot (`user`, `claude-code`, `antigravity`, `codex`). Undo/Redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`) or scrub the timeline to replay how agents built the scene.
2. **Spatial "Point & Ask" Pin Annotations (`A` or `Alt+Click`)**: Click anywhere on a 3D mesh or UI panel to drop a numbered comment pin. Agents read open pins with `get_annotations` (with exact 3D coordinates + target ID), make the edit, and call `resolve_annotation`.
3. **Exploded UI Z-Stack Mode (`X`)**: Smoothly fans out floating UI layer cards along the Z-axis with dashed depth guides so humans and AI agents can inspect hierarchy, overlap, and spacing.
4. **Live Multi-Agent Demo Choreography**: Hit **Live Demo** in the top bar (or run `npm run demo`) to watch Claude Code, Antigravity, and Codex inspect, beam, and edit the scene live.
5. **Command Palette (`Cmd/Ctrl+K`)**: Jump to any agent, object, UI panel, theme, preset, or action from the keyboard.
6. **Custom Agent Registration**: Add your own 4th/5th agent (e.g., Cursor, Gemini CLI, local Ollama) from the **Connect Agents** modal or via `.gods-eye/custom-agents.json` (see [`configs/custom-agent.example.json`](configs/custom-agent.example.json)).
7. **Multi-Format Export**: Export the studio as binary **`.GLB`**, crisp **`.PNG`** snapshot, full editable **`.JSON`** scene graph, or copy-ready **`.CSS`** design tokens.
8. **Optional Subtle Micro-Audio**: Toggle quiet Web Audio selection and beam feedback inside the Studio tab (muted by default).

---

## Architecture

```
Claude Code ─┐
Antigravity ─┼──▶ MCP stdio (server/mcp-server.js) ──▶ HTTP + WS Server (server/index.js)
Codex ───────┘                                                  │
                                                     ┌──────────┴──────────┐
                                                     ▼                     ▼
                                             SceneStore + History    Three.js Web Studio
                                           (.gods-eye/scene.json)     (web/src/scene3d.js)
```

---

## Quick Start

```bash
git clone https://github.com/schubblox/gods-eye.git
cd gods-eye
npm install
npm run build
npm start
```

Open `http://127.0.0.1:4310` in your browser.

For active development (with Vite hot reload + live server):

```bash
npm run dev
```

To launch immediately with the multi-agent simulation running:

```bash
npm run demo
```

---

## Connect Claude Code, Antigravity, and Codex

Generate ready-to-paste config files anytime:

```bash
node ./bin/gods-eye.js init --agent all --dir ./my-configs
```

Or click **Connect Agents** inside the studio UI to copy configs and fire a live test beam.

### Claude Code

Add `.mcp.json` (template at [`configs/claude-code.mcp.json`](configs/claude-code.mcp.json)):

```json
{
  "mcpServers": {
    "gods-eye": {
      "command": "node",
      "args": ["./server/mcp-server.js"],
      "env": {
        "GODS_EYE_URL": "http://127.0.0.1:4310",
        "GODS_EYE_AGENT": "claude-code"
      }
    }
  }
}
```

### Antigravity

Merge [`configs/antigravity.mcp.json`](configs/antigravity.mcp.json) into `~/.gemini/antigravity/mcp_config.json` with `"GODS_EYE_AGENT": "antigravity"`.

### Codex

Merge [`configs/codex.config.toml`](configs/codex.config.toml) into `~/.codex/config.toml`:

```toml
[mcp_servers.gods-eye]
command = "node"
args = ["./server/mcp-server.js"]

[mcp_servers.gods-eye.env]
GODS_EYE_URL = "http://127.0.0.1:4310"
GODS_EYE_AGENT = "codex"
```

---

## MCP Tools Exposed (20)

| Tool | Purpose |
| --- | --- |
| `get_scene` | Inspect full or compact 3D scene graph, agents, UI panels, camera, and selection |
| `get_ui_tree` | Inspect UI layer stack, bounds, exploded state, tokens, and annotations |
| `capture_view` | Return live WebGL PNG screenshot (`current`, `perspective`, `front`, `top`, `isometric`, `low`) |
| `get_selection` | Read what the user currently clicked in 3D space |
| `get_annotations` / `add_annotation` / `resolve_annotation` | Spatial "Point & Ask" pin workflow |
| `set_agent_status` | Animate agent 3D model and optionally emit a live beam to a target |
| `create_object` / `update_object` / `delete_object` | Spawn, restyle, transform, or remove 3D models |
| `create_ui_panel` / `update_ui_panel` | Create or live-edit floating spatial UI cards and metrics |
| `set_theme` | Switch between `obsidian`, `daylight`, `blueprint`, `amber` |
| `update_environment` | Lighting, fog, exposure, floor style, UI Z-stack explode, auto-orbit, beams, labels |
| `set_camera` | Smoothly reposition the viewport camera |
| `apply_preset` | Load `tri-agent-studio`, `ui-layer-inspector`, or `minimal-sandbox` |
| `undo` / `redo` | Step through time-travel edit history |
| `export_tokens_css` | Generate live CSS custom properties from active theme and UI panels |

Resources: `gods-eye://scene`, `gods-eye://ui-tree`, `gods-eye://tokens.css`.

---

## Keyboard Shortcuts

- `Q` / `W` / `E` / `R` — Select / Move / Rotate / Scale gizmo
- `A` (or `Alt + Click`) — Drop a spatial **Point & Ask** pin
- `X` — Toggle exploded **UI Z-Stack**
- `[` / `]` — Toggle left / right rails
- `Cmd/Ctrl + K` — Command palette
- `Cmd/Ctrl + Z` / `Cmd/Ctrl + Shift + Z` — Undo / Redo

---

## Tests

```bash
npm test
```

Covers the `SceneStore` (history, undo/redo, beams, annotations, CSS token export), HTTP + WebSocket live sync server, and MCP stdio JSON-RPC 2.0 integration tests.

## License

MIT © 2026 schubblox
