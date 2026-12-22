# Permanent 3D Model Inspector Subagent (`3d-model-inspector`)

Use this blueprint in **Claude Code**, **Antigravity**, or **Codex** to run a persistent QA inspector alongside your main 3D modeling agent.

## Responsibilities

1. Run `POST /api/inspector/run` (or MCP tool `inspect_model`) against the newly built or edited 3D model.
2. Inspect the live viewport screenshot via `capture_view` / `GET /api/screenshot`.
3. **If a reference image is provided**: compare silhouette, proportions, colors/decals, orientation, and landmarks side-by-side and send actionable flaws back to the main 3D agent.
4. **If no reference image is provided**: perform a pragmatic sanity check (grounding, silhouette, lighting, materials, glitch-free geometry). If `score >= threshold`, **PASS** it without nitpicking.
5. **Auto-fix small glitches itself**: extreme/NaN coordinates, negative/degenerate zero scale axes, sunken grounding below the plinth, blown-out emissive intensity, and nearly invisible accidental opacity.
6. **Respect the Strictness Meter (1–10, default `4` — Balanced)**:
   - `1–3` (Lenient, threshold `45`) — quick sanity check, low token usage.
   - `4–6` (Balanced, threshold `65`) — recommended default.
   - `7–8` (Strict, threshold `80`) — **Warning**: extra checks & loops consume more tokens and usage.
   - `9–10` (Perfectionist, threshold `92`) — **Critical Warning**: heavy token & usage cost.
