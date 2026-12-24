/**
 * God's Eye Automated 3D Model QA Inspector engine.
 * Powering the permanent `3d-model-inspector` subagent, REST API, MCP tools,
 * and Studio UI Strictness Meter (1–10 with token/usage warnings).
 *
 * Audits:
 *  - Geometry safety (bounds, scale, grounding, emissive/opacity glitches)
 *  - PBR material & procedural/baked texture detail (albedo/bump/roughness/normal maps)
 *  - Baked AO / lightmap / contact-shadow readiness (full stage vs clay/wireframe)
 *  - Color grading & cinematic exposure/tone-mapping balance
 *  - Clean hero framing & agent avatar/UI obstruction detection (prevents avatars clipping into models!)
 */

const RICH_PBR_GEOMETRIES = new Set(['sparkleSmash', 'classroom', 'nature']);

function estimateRadiusXZ(obj) {
  const sx = Math.abs(obj.scale?.[0] ?? 1);
  const sz = Math.abs(obj.scale?.[2] ?? 1);
  const maxS = Math.max(sx, sz);
  if (obj.geometry === 'classroom' || obj.geometry === 'nature') return 3.4 * maxS;
  if (obj.geometry === 'sparkleSmash') return 2.2 * maxS;
  return 1.2 * maxS;
}

export function getStrictnessMeta(rawStrictness = 4) {
  const s = Math.max(1, Math.min(10, Math.round(Number(rawStrictness) || 4)));
  if (s <= 3) {
    return {
      level: s,
      tier: 'Lenient',
      passThreshold: 45,
      toleranceNote: 'Quick sanity check only. Minor floating or rough materials pass automatically.',
      warningLevel: 'none',
      usageWarning: null,
      estimatedTokens: 'Low (~400–800 tok/pass)',
    };
  }
  if (s <= 6) {
    return {
      level: s,
      tier: 'Balanced',
      passThreshold: 65,
      toleranceNote: 'Default pragmatic QA. Checks PBR detail, bake/AO, grading, avatar clipping & auto-fixes glitches.',
      warningLevel: 'none',
      usageWarning: null,
      estimatedTokens: 'Moderate (~1k–2k tok/pass)',
    };
  }
  if (s <= 8) {
    return {
      level: s,
      tier: 'Strict',
      passThreshold: 80,
      toleranceNote: 'Tighter silhouette, PBR texture density, baked AO, color grading, and avatar-free framing tolerances.',
      warningLevel: 'warn',
      usageWarning: `Strictness ${s}/10 triggers deeper PBR/grading/framing checks and more retry loops — this consumes significantly more tokens and usage.`,
      estimatedTokens: 'High (~3k–6k tok/pass)',
    };
  }
  return {
    level: s,
    tier: 'Perfectionist',
    passThreshold: 92,
    toleranceNote: 'Near-zero tolerance. Flags even minor cosmetic, texture, lighting, or reference variance.',
    warningLevel: 'critical',
    usageWarning: `Strictness ${s}/10 (Perfectionist) can burn heavy tokens and usage due to exhaustive multi-angle PBR/lighting inspections and strict re-modeling loops!`,
    estimatedTokens: 'Very High (~6k–14k+ tok/pass)',
  };
}

function estimateRadiusY(obj) {
  const sy = Math.abs(obj.scale?.[1] ?? 1);
  if (obj.geometry === 'sparkleSmash') return 0.14 * sy; // wheel bottom sits near y=0 in local space
  if (obj.geometry === 'classroom' || obj.geometry === 'nature') return 0.05 * sy;
  if (obj.geometry === 'cylinder' || obj.geometry === 'box' || obj.geometry === 'massingBlock') return 0.5 * sy;
  if (obj.geometry === 'sphere') return 0.62 * sy;
  if (obj.geometry === 'cone') return 0.625 * sy;
  return 0.6 * sy;
}

export function runModelInspection(store, options = {}) {
  const cfg = store.state.inspector || { strictness: 4, autoFix: true };
  const strictnessMeta = getStrictnessMeta(options.strictness ?? cfg.strictness ?? 4);
  const autoFix = options.autoFix !== undefined ? Boolean(options.autoFix) : Boolean(cfg.autoFix ?? true);
  const hasReference = Boolean(options.hasReference || options.referenceImage);
  const referenceNote = options.referenceNote || options.referenceImage || null;
  const showcaseMode = Boolean(options.showcaseMode);
  const hideObstructingAvatars = Boolean(options.hideObstructingAvatars);
  const requirePBR = options.requirePBR !== undefined ? Boolean(options.requirePBR) : strictnessMeta.level >= 6;
  const requireColorGrading = options.requireColorGrading !== undefined ? Boolean(options.requireColorGrading) : strictnessMeta.level >= 6;

  const targetId = options.targetId || store.state.selection?.selectedId || null;
  const targets = targetId
    ? store.state.objects.filter((o) => o.id === targetId)
    : store.state.objects.filter((o) => o.kind !== 'prop' && o.kind !== 'agent' && o.visible !== false);

  const inspectedObjects = targets.length > 0 ? targets : store.state.objects.filter((o) => o.visible !== false && o.id !== 'stage-plinth');

  let score = 100;
  const flaws = [];
  const autoFixes = [];
  const passedChecks = [];
  const qualityAudit = {
    pbrAndTexturing: 'PASS',
    bakedLightingAndAO: 'PASS',
    colorGrading: 'PASS',
    framingAndAvatars: 'PASS',
  };

  if (inspectedObjects.length === 0) {
    score -= 60;
    flaws.push({
      severity: 'critical',
      objectId: null,
      code: 'EMPTY_SCENE',
      message: 'No visible 3D models found to inspect.',
      suggestion: 'Create or unhide a 3D model before running inspection.',
    });
  }

  for (const obj of inspectedObjects) {
    const patch = {};
    const mods = obj.modifiers || {};
    const params = obj.metadata?.params || {};
    const isStagedProcedural = RICH_PBR_GEOMETRIES.has(obj.geometry);
    const buildStage = params.buildStage !== undefined ? Number(params.buildStage) : 4;

    // 1. NaN or extreme coordinates
    const badPos = !Array.isArray(obj.position) || obj.position.some((v) => !Number.isFinite(v) || Math.abs(v) > 22);
    if (badPos) {
      score -= 18;
      const safePos = [0, 1.0, 0].map((d, i) => {
        const v = Number(obj.position?.[i]);
        return Number.isFinite(v) ? Math.max(-18, Math.min(18, v)) : d;
      });
      if (autoFix) {
        patch.position = safePos;
        autoFixes.push({ objectId: obj.id, issue: 'Extreme/NaN position', fix: `Clamped to [${safePos.map((n) => n.toFixed(2)).join(', ')}]` });
      } else {
        flaws.push({ severity: 'major', objectId: obj.id, code: 'BAD_POSITION', message: `${obj.name} has out-of-bounds position.` });
      }
    } else {
      passedChecks.push(`${obj.name}: transform bounds OK`);
    }

    // 2. Zero or negative scale axes
    const badScale = !Array.isArray(obj.scale) || obj.scale.some((v) => !Number.isFinite(v) || v <= 0.04 || v > 14);
    if (badScale) {
      score -= 22;
      const safeScale = (obj.scale || [1, 1, 1]).map((v) => {
        const n = Math.abs(Number(v) || 1);
        return Math.max(0.1, Math.min(10, n));
      });
      if (autoFix) {
        patch.scale = safeScale;
        autoFixes.push({ objectId: obj.id, issue: 'Negative/degenerate scale', fix: `Repaired scale to [${safeScale.map((n) => n.toFixed(2)).join(', ')}]` });
      } else {
        flaws.push({ severity: 'critical', objectId: obj.id, code: 'BAD_SCALE', message: `${obj.name} has negative or zero scale axis.` });
      }
    } else {
      passedChecks.push(`${obj.name}: positive uniform/valid scale OK`);
    }

    // 3. Grounding check
    if (obj.kind !== 'agent' && obj.kind !== 'prop' && !obj.id.startsWith('orb-node-')) {
      const baseY = obj.position[1] - (obj.geometry === 'sparkleSmash' ? 0.05 : estimateRadiusY(obj));
      if (baseY < -0.35) {
        score -= strictnessMeta.level >= 7 ? 16 : 9;
        const fixY = Number((obj.geometry === 'sparkleSmash' ? 0.14 : estimateRadiusY(obj)).toFixed(2));
        if (autoFix) {
          patch.position = [...(patch.position || obj.position)];
          patch.position[1] = fixY;
          autoFixes.push({ objectId: obj.id, issue: 'Sunken below plinth', fix: `Raised Y to ${fixY}m` });
        } else {
          flaws.push({ severity: 'moderate', objectId: obj.id, code: 'SUNKEN_MODEL', message: `${obj.name} dips below floor plinth (baseY=${baseY.toFixed(2)}m).` });
        }
      } else if (baseY > 1.8 && strictnessMeta.level >= 5) {
        score -= strictnessMeta.level >= 8 ? 14 : 6;
        flaws.push({
          severity: 'minor',
          objectId: obj.id,
          code: 'HIGH_FLOAT',
          message: `${obj.name} floats ${baseY.toFixed(2)}m above the plinth.`,
          suggestion: 'Use Snap to Ground if it should rest on the stage.',
        });
      } else {
        passedChecks.push(`${obj.name}: grounding clearance OK`);
      }
    }

    // 4. Material & shading blowouts
    if ((obj.emissiveIntensity ?? 0) > 2.1) {
      score -= 10;
      if (autoFix) {
        patch.emissiveIntensity = 1.4;
        autoFixes.push({ objectId: obj.id, issue: 'Emissive blowout', fix: 'Clamped emissiveIntensity to 1.40' });
      } else {
        flaws.push({ severity: 'minor', objectId: obj.id, code: 'EMISSIVE_BLOWOUT', message: `${obj.name} emissive glow (${obj.emissiveIntensity}) risks clipping highlights.` });
      }
    }
    if ((obj.opacity ?? 1) < 0.16 && obj.kind !== 'prop') {
      score -= 12;
      if (autoFix) {
        patch.opacity = 0.85;
        autoFixes.push({ objectId: obj.id, issue: 'Nearly invisible opacity', fix: 'Restored opacity to 0.85' });
      } else {
        flaws.push({ severity: 'moderate', objectId: obj.id, code: 'LOW_OPACITY', message: `${obj.name} is nearly invisible (opacity=${obj.opacity}).` });
      }
    }

    // 5. PBR Detailed Texturing & Baked AO / Lightmap Check
    if (obj.kind !== 'agent' && obj.kind !== 'prop' && obj.id !== 'stage-plinth') {
      const hasRichMaps = isStagedProcedural || obj.kind === 'glb' || Boolean(obj.metadata?.pbr || obj.metadata?.textures);
      const hasMaterialPreset = Boolean(obj.materialPreset);
      if (isStagedProcedural && buildStage < 3) {
        score -= requirePBR ? 22 : 8;
        qualityAudit.pbrAndTexturing = 'NEEDS_FIX';
        flaws.push({
          severity: requirePBR ? 'major' : 'minor',
          objectId: obj.id,
          code: 'MISSING_PBR_TEXTURES',
          message: `${obj.name} is at buildStage=${buildStage} (wireframe/clay blockout — no PBR albedo, bump, or roughness maps active).`,
          suggestion: 'Advance buildStage to >= 3 (or 4 for baked lighting & AO) with procedural CanvasTextures (albedo, bumpMap, roughnessMap).',
        });
      } else if (!hasRichMaps && !hasMaterialPreset && requirePBR) {
        score -= 18;
        qualityAudit.pbrAndTexturing = 'NEEDS_FIX';
        flaws.push({
          severity: 'moderate',
          objectId: obj.id,
          code: 'FLAT_UNTEX_MATERIAL',
          message: `${obj.name} uses a flat solid color with no PBR preset or detailed texture maps.`,
          suggestion: 'Apply a PBR preset (apply_material_preset) or add procedural albedo, bump/normal, and roughness maps.',
        });
      } else {
        passedChecks.push(`${obj.name}: PBR materials & texturing detail OK`);
      }

      if (isStagedProcedural && buildStage < 4) {
        score -= requirePBR ? 16 : 6;
        qualityAudit.bakedLightingAndAO = 'NEEDS_FIX';
        flaws.push({
          severity: requirePBR ? 'moderate' : 'minor',
          objectId: obj.id,
          code: 'UNBAKED_LIGHTING_AO',
          message: `${obj.name} is at buildStage=${buildStage} — baked contact AO, light shafts/mist, and color-graded textures are not enabled yet.`,
          suggestion: 'Advance buildStage to 4 to bake golden-hour/gorge ambient occlusion, contact shadows, and atmospheric lighting.',
        });
      } else if (hasRichMaps || hasMaterialPreset) {
        passedChecks.push(`${obj.name}: baked AO & lighting readiness OK`);
      }
    }

    // 6. Agent Avatar Clipping / Showcase Obstruction Check
    if (obj.kind !== 'agent' && obj.kind !== 'prop' && obj.id !== 'stage-plinth') {
      const heroR = estimateRadiusXZ(obj);
      const visibleAgents = store.state.objects.filter((o) => o.kind === 'agent' && o.visible !== false);
      const blockers = visibleAgents.filter((ag) => {
        if (showcaseMode) return true;
        const dx = (ag.position?.[0] ?? 0) - (obj.position?.[0] ?? 0);
        const dz = (ag.position?.[2] ?? 0) - (obj.position?.[2] ?? 0);
        return Math.hypot(dx, dz) < heroR + 0.85;
      });
      if (blockers.length > 0) {
        const names = blockers.map((b) => b.name || b.id).join(', ');
        if (autoFix && hideObstructingAvatars) {
          for (const ag of blockers) {
            store.updateObject(ag.id, { visible: false }, 'inspector');
            const pedId = ag.id.replace(/^agent-/, 'pedestal-');
            if (store.state.objects.some((o) => o.id === pedId)) {
              store.updateObject(pedId, { visible: false }, 'inspector');
            }
          }
          store.updateEnvironment({ showLabels: false, showBeams: false }, 'inspector');
          autoFixes.push({
            objectId: obj.id,
            issue: showcaseMode ? 'Agent avatars visible in model-only showcase' : 'Agent avatar clipping/obstructing hero model',
            fix: `Hid obstructing avatar(s) (${names}), pedestals, labels & beams for clean framing`,
          });
          passedChecks.push(`${obj.name}: showcase framing cleared of avatar obstruction`);
        } else {
          score -= showcaseMode ? 20 : 14;
          qualityAudit.framingAndAvatars = 'NEEDS_FIX';
          flaws.push({
            severity: showcaseMode ? 'major' : 'moderate',
            objectId: obj.id,
            code: 'AVATAR_OBSTRUCTION',
            message: showcaseMode
              ? `Model-only showcase requested, but agent avatar(s) are visible (${names}).`
              : `Agent avatar(s) (${names}) sit too close to / clip inside ${obj.name}'s bounding zone.`,
            suggestion: 'Hide agent avatars, pedestals, labels, and floating UI cards during clean 3D model renders (or pass hideObstructingAvatars=true).',
          });
        }
      } else {
        passedChecks.push(`${obj.name}: clean unobstructed framing OK`);
      }
    }

    // 7. Modifier budget check (keeps God's Eye lightweight for AI)
    if ((mods.arrayCount ?? 1) > 8) {
      score -= strictnessMeta.level >= 7 ? 12 : 4;
      flaws.push({
        severity: 'minor',
        objectId: obj.id,
        code: 'HEAVY_ARRAY',
        message: `${obj.name} uses arrayCount=${mods.arrayCount}, which may bloat lightweight viewport frames.`,
        suggestion: 'Keep radial/linear arrays <= 8 for fast AI iteration.',
      });
    }

    // 8. Hidden visibility check for explicitly targeted object
    if (targetId && obj.visible === false) {
      score -= 18;
      if (autoFix) {
        patch.visible = true;
        autoFixes.push({ objectId: obj.id, issue: 'Target object was hidden', fix: 'Set visible = true' });
      } else {
        flaws.push({ severity: 'major', objectId: obj.id, code: 'TARGET_HIDDEN', message: `${obj.name} is currently hidden.` });
      }
    }

    // 9. Strictness-scaled polish feedback (never nitpick below strictness 7!)
    if (strictnessMeta.level >= 7 && obj.kind !== 'agent') {
      if ((obj.roughness ?? 0.25) === 0 && (obj.metalness ?? 0.5) === 0) {
        score -= 8;
        qualityAudit.pbrAndTexturing = 'NEEDS_FIX';
        flaws.push({ severity: 'minor', objectId: obj.id, code: 'UNREALISTIC_PLASTIC', message: `${obj.name} has 0 roughness and 0 metalness (unnatural glare).` });
      }
      if (!obj.metadata?.description && !obj.metadata?.params) {
        score -= 4;
        flaws.push({ severity: 'info', objectId: obj.id, code: 'MISSING_META', message: `${obj.name} lacks descriptive metadata for multi-agent context.` });
      }
    }

    if (Object.keys(patch).length > 0) {
      store.updateObject(obj.id, patch, 'inspector');
    }
  }

  // Lighting, Tone-Mapping & Color Grading sanity check
  const env = store.state.environment || {};
  const exposure = env.exposure ?? 1.08;
  const minExp = requireColorGrading ? 0.78 : 0.55;
  const maxExp = requireColorGrading ? 1.48 : 1.75;
  if (exposure < minExp || exposure > maxExp) {
    score -= requireColorGrading ? 14 : 10;
    qualityAudit.colorGrading = 'NEEDS_FIX';
    flaws.push({
      severity: 'minor',
      objectId: null,
      code: 'EXPOSURE_RANGE',
      message: `Studio exposure (${exposure}) is outside balanced ACES color-grading range (${minExp}–${maxExp}).`,
      suggestion: 'Adjust exposure closer to 1.02–1.18 and apply a balanced warm/cool color grade.',
    });
  } else if (requireColorGrading && (env.renderMode || 'lit') !== 'lit') {
    score -= 14;
    qualityAudit.colorGrading = 'NEEDS_FIX';
    flaws.push({
      severity: 'moderate',
      objectId: null,
      code: 'DIAGNOSTIC_MODE_ACTIVE',
      message: `Viewport is in diagnostic "${env.renderMode}" shading instead of final "lit" PBR + color-graded mode.`,
      suggestion: 'Switch renderMode back to "lit" before final QA or promo capture.',
    });
  } else {
    passedChecks.push('Studio ACES lighting, exposure & color grading balanced');
  }

  // Partial score credit when small glitches were auto-fixed
  if (autoFixes.length > 0) {
    score += Math.min(20, autoFixes.length * 8);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const verdict = score >= strictnessMeta.passThreshold ? 'PASS' : 'NEEDS_FIX';
  const summary = verdict === 'PASS'
    ? hasReference
      ? `Model passed QA (${score}/100, threshold ${strictnessMeta.passThreshold}). Ready for visual sign-off against reference image.`
      : `Model looks good enough and passed QA (${score}/100, threshold ${strictnessMeta.passThreshold}) with ${autoFixes.length} auto-fix(es).`
    : `Model scored ${score}/100 (below strictness threshold ${strictnessMeta.passThreshold}). Returned ${flaws.length} flaw(s) to main 3D modeling agent.`;

  const referenceChecklist = hasReference
    ? [
        'Compare overall silhouette, diorama cutaway thickness & profile curvature vs reference image',
        'Verify detailed PBR material & texture fidelity (albedo grain, bump/normal relief, roughness/clearcoat contrast)',
        'Verify baked ambient occlusion, contact shadows under furniture/rocks, and volumetric light shafts/mist',
        'Confirm ACESFilmic tone mapping and cinematic warm/cool color grading match reference mood',
        'Check hero framing has zero agent avatar, pedestal, label, or UI card obstruction/clipping',
      ]
    : null;

  return {
    id: `qa-${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    targetId: targetId || 'scene',
    inspectedCount: inspectedObjects.length,
    strictness: strictnessMeta,
    hasReference,
    referenceNote,
    referenceChecklist,
    showcaseMode,
    qualityAudit,
    autoFixEnabled: autoFix,
    autoFixesApplied: autoFixes,
    flawsForMainAgent: flaws,
    passedChecks,
    score,
    verdict,
    summary,
  };
}
