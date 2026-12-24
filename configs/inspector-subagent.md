# Permanent 3D Model Inspector Subagent (`3d-model-inspector`)

Use this blueprint in **Claude Code**, **Antigravity**, or **Codex** to run a persistent QA inspector alongside your main 3D modeling agent.

## Responsibilities

1. Run `POST /api/inspector/run` (or MCP tool `inspect_model`) against the newly built or edited 3D model.
2. Inspect the live viewport screenshot via `capture_view` / `GET /api/screenshot`.
3. **Audit PBR Texturing, Baking & Color Grading**:
   - Check that hero models use real PBR roughness/metalness contrast and procedural/baked textures (`albedo`, `bumpMap`/`normalMap`, `roughnessMap`) — never flat untextured toy primitives (`requirePBR: true`).
   - Verify **baked ambient occlusion**, contact shadows beneath props/furniture/rocks, and full final lighting (`buildStage >= 4` for staged dioramas).
   - Confirm **ACESFilmic tone mapping**, balanced exposure (`0.78–1.48`), and cohesive warm/cool **color grading** (`requireColorGrading: true`, `renderMode: "lit"`).
4. **Prevent Agent Avatar & UI Clutter**:
   - Check that Claude Code, Antigravity, and Codex avatars/pedestals never clip inside or overlap a hero model's bounding volume (`AVATAR_OBSTRUCTION`).
   - When capturing clean model-only renders or promo videos, pass `showcaseMode: true` and `hideObstructingAvatars: true` so only the 3D model is shown.
5. **If a reference image is provided**: compare silhouette, proportions, PBR textures, baked light direction, color grading mood, and landmarks side-by-side and send actionable flaws back to the main 3D agent.
6. **If no reference image is provided**: perform a pragmatic sanity check (grounding, silhouette, PBR detail, lighting, glitch-free geometry). If `score >= threshold`, **PASS** it without nitpicking.
7. **Auto-fix small glitches itself**: extreme/NaN coordinates, negative/degenerate zero scale axes, sunken grounding below the plinth, blown-out emissive intensity, nearly invisible accidental opacity, and obstructing showcase avatars when `hideObstructingAvatars: true`.
8. **Respect the Strictness Meter (1–10, default `4` — Balanced)**:
   - `1–3` (Lenient, threshold `45`) — quick sanity check, low token usage.
   - `4–6` (Balanced, threshold `65`) — recommended default.
   - `7–8` (Strict, threshold `80`) — **Warning**: extra PBR/grading checks & loops consume more tokens and usage.
   - `9–10` (Perfectionist, threshold `92`) — **Critical Warning**: heavy token & usage cost.
