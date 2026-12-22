/**
 * God's Eye Automated 3D Model QA Inspector engine.
 * Powering the permanent `3d-model-inspector` subagent, REST API, MCP tools,
 * and Studio UI Strictness Meter (1–10 with token/usage warnings).
 */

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
      toleranceNote: 'Default pragmatic QA. Fixes obvious glitches and lets good-enough models pass.',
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
      toleranceNote: 'Tighter silhouette, grounding, and material tolerances. May request extra revision loops.',
      warningLevel: 'warn',
      usageWarning: `Strictness ${s}/10 triggers deeper checks and more retry loops — this consumes significantly more tokens and usage.`,
      estimatedTokens: 'High (~3k–6k tok/pass)',
    };
  }
  return {
    level: s,
    tier: 'Perfectionist',
    passThreshold: 92,
    toleranceNote: 'Near-zero tolerance. Flags even minor cosmetic variance against references.',
    warningLevel: 'critical',
    usageWarning: `Strictness ${s}/10 (Perfectionist) can burn heavy tokens and usage due to exhaustive multi-angle inspections and strict re-modeling loops!`,
    estimatedTokens: 'Very High (~6k–14k+ tok/pass)',
  };
}

function estimateRadiusY(obj) {
  const sy = Math.abs(obj.scale?.[1] ?? 1);
  if (obj.geometry === 'sparkleSmash') return 0.14 * sy; // wheel bottom sits near y=0 in local space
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

  const targetId = options.targetId || store.state.selection?.selectedId || null;
  const targets = targetId
    ? store.state.objects.filter((o) => o.id === targetId)
    : store.state.objects.filter((o) => o.kind !== 'prop' && o.kind !== 'agent' && o.visible !== false);

  const inspectedObjects = targets.length > 0 ? targets : store.state.objects.filter((o) => o.visible !== false && o.id !== 'stage-plinth');

  let score = 100;
  const flaws = [];
  const autoFixes = [];
  const passedChecks = [];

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

    // 3. Grounding check (non-agent, non-orb floating/sunken check)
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

    // 5. Modifier budget check (keeps God's Eye lightweight for AI)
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

    // 6. Hidden visibility check for explicitly targeted object
    if (targetId && obj.visible === false) {
      score -= 18;
      if (autoFix) {
        patch.visible = true;
        autoFixes.push({ objectId: obj.id, issue: 'Target object was hidden', fix: 'Set visible = true' });
      } else {
        flaws.push({ severity: 'major', objectId: obj.id, code: 'TARGET_HIDDEN', message: `${obj.name} is currently hidden.` });
      }
    }

    // 7. Strictness-scaled polish feedback (never nitpick below strictness 7!)
    if (strictnessMeta.level >= 7 && obj.kind !== 'agent') {
      if ((obj.roughness ?? 0.25) === 0 && (obj.metalness ?? 0.5) === 0) {
        score -= 8;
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

  // Lighting sanity check
  const env = store.state.environment || {};
  if ((env.exposure ?? 1) < 0.55 || (env.exposure ?? 1) > 1.75) {
    score -= 10;
    flaws.push({
      severity: 'minor',
      objectId: null,
      code: 'EXPOSURE_RANGE',
      message: `Studio exposure (${env.exposure}) is outside balanced range (0.55–1.75).`,
      suggestion: 'Adjust exposure closer to 1.05 for clearer AI visual inspection.',
    });
  } else {
    passedChecks.push('Studio lighting & exposure balanced');
  }

  // Partial score credit when small glitches were auto-fixed!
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
        'Compare overall silhouette and profile curvature vs reference image',
        'Verify primary & secondary color gradient / livery alignment',
        'Confirm distinct silhouette landmarks (limbs, wheels, horns, panels, decals)',
        'Check proportions and camera pitch / ground contact match reference',
      ]
    : null;

  const report = {
    id: `qa-${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    targetId: targetId || 'scene',
    inspectedCount: inspectedObjects.length,
    strictness: strictnessMeta,
    hasReference,
    referenceNote,
    referenceChecklist,
    autoFixEnabled: autoFix,
    autoFixesApplied: autoFixes,
    flawsForMainAgent: flaws,
    passedChecks,
    score,
    verdict,
    summary,
  };

  return report;
}
