const { hazardZoneInput } = require('./src/services/hazardZoneInput');
const { bufferLine } = require('./src/services/roadClosures/geometry');
const { assessRouteRisk } = require('./src/services/routing/riskAssessment');
const { hazardRiskLevel } = require('./src/services/routing/riskLevels');

const report = {
  type: 'damage',
  severity: 'high',
  description: 'Synthetic report of debris near a simulated path.',
};

const areas = [
  {
    kind: 'hazard',
    id: 'demo-debris',
    label: 'Simulated debris',
    riskLevel: hazardRiskLevel(report),
    circle: { lat: 0, lng: -0.001, radiusMeters: 55 },
  },
  {
    kind: 'closure',
    id: 'demo-closure',
    label: 'Simulated closure',
    riskLevel: 'medium',
    area: bufferLine([[0.001, -0.0004], [0.001, 0.0004]], 24),
  },
];

const crossing = [[-0.0025, 0], [0.0025, 0]];
const bypass = [[-0.0025, 0.001], [0.0025, 0.001]];

console.log(JSON.stringify({
  scenario: 'Synthetic geometry for an offline demo',
  normalizedReport: hazardZoneInput(report),
  crossingAssessment: assessRouteRisk(crossing, areas),
  bypassAssessment: assessRouteRisk(bypass, areas),
}, null, 2));
