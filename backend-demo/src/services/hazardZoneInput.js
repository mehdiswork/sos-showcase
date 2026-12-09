/**
 * Builds the AI hazard-zone request for a hazard.
 *
 * AI detection only exists for hazards reported with photos, so a hazard
 * without it falls back to what the reporter supplied: their category, the
 * moderator-set severity (if any) and the description. A missing severity is
 * sent as null so the AI judges scope from the text instead of a guessed level.
 */

// Reported categories → the AI service's hazard vocabulary.
const REPORTED_TO_AI_TYPE = {
  fire: 'fire',
  flood: 'flood',
  damage: 'building_damage',
  power_lines: 'other',
  medical: 'other',
  shelter: 'other',
  other: 'other',
};

function hazardZoneInput(hazard) {
  const hasAiDetection = Boolean(hazard.aiHazardType && hazard.aiHazardType !== 'none');
  return {
    hazardType: hasAiDetection
      ? hazard.aiHazardType
      : (REPORTED_TO_AI_TYPE[hazard.type] || 'other'),
    reportedType: hazard.type || null,
    severity: hazard.aiSeverity || hazard.severity || null,
    summary: hazard.aiSummary || null,
    description: hazard.description || null,
    source: hasAiDetection ? 'ai_detection' : 'report',
  };
}

module.exports = { hazardZoneInput, REPORTED_TO_AI_TYPE };
