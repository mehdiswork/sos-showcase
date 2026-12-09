// Risk levels used by routing (Phase 8). Each level is a GraphHopper soft
// priority factor (ROUTING_RISK_FACTORS, default high:0.05,medium:0.3,low:0.7):
// an edge inside a high-risk area costs 20x its normal weight, medium ~3x,
// low ~1.4x. Hard closures stay `multiply_by 0`.
const LEVELS = ['high', 'medium', 'low'];
const DEFAULT_FACTORS = Object.freeze({ high: 0.05, medium: 0.3, low: 0.7 });
// Weight of one metre inside an area in the route risk score.
const SCORE_WEIGHTS = Object.freeze({ high: 1, medium: 0.4, low: 0.15 });

const SEVERITY_LEVEL = {
  critical: 'high',
  severe: 'high',
  high: 'high',
  moderate: 'medium',
  medium: 'medium',
  low: 'low',
};

/** Parsed ROUTING_RISK_FACTORS ("high:0.05,medium:0.3,low:0.7"); bad parts keep the default. */
function riskFactors(env = process.env) {
  const factors = { ...DEFAULT_FACTORS };
  const raw = String(env.ROUTING_RISK_FACTORS || '').trim();
  if (!raw) return factors;
  for (const part of raw.split(',')) {
    const [name, value] = part.split(':').map((s) => s.trim().toLowerCase());
    const n = Number(value);
    if (LEVELS.includes(name) && Number.isFinite(n) && n > 0 && n < 1) factors[name] = n;
  }
  return factors;
}

function isLevel(value) {
  return LEVELS.includes(value);
}

/** Routing level of an approved hazard: moderator's riskLevel, else from severity. */
function hazardRiskLevel(doc, severity = null) {
  if (isLevel(doc?.riskLevel)) return doc.riskLevel;
  return SEVERITY_LEVEL[severity || doc?.severity || doc?.aiSeverity] || 'medium';
}

function levelFromSeverity(severity) {
  return SEVERITY_LEVEL[severity] || null;
}

module.exports = {
  LEVELS,
  DEFAULT_FACTORS,
  SCORE_WEIGHTS,
  riskFactors,
  isLevel,
  hazardRiskLevel,
  levelFromSeverity,
};
