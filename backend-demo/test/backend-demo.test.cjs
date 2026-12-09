const { strict: assert } = require('node:assert');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { test } = require('node:test');

const { hazardZoneInput } = require('../src/services/hazardZoneInput');
const { bufferLine, pointInPolygon } = require('../src/services/roadClosures/geometry');
const { assessRouteRisk } = require('../src/services/routing/riskAssessment');

test('normalizes a text report without inventing a severity', () => {
  const report = hazardZoneInput({ type: 'damage', description: 'Synthetic example' });
  assert.deepEqual(report, {
    hazardType: 'building_damage',
    reportedType: 'damage',
    severity: null,
    summary: null,
    description: 'Synthetic example',
    source: 'report',
  });
});

test('uses supplied detection fields when the report includes a classification', () => {
  const report = hazardZoneInput({
    type: 'other',
    aiHazardType: 'flood',
    aiSeverity: 'moderate',
    aiSummary: 'Synthetic classification',
  });
  assert.equal(report.hazardType, 'flood');
  assert.equal(report.severity, 'moderate');
  assert.equal(report.source, 'ai_detection');
});

test('buffers a synthetic segment into a closed polygon', () => {
  const area = bufferLine([[-0.001, 0], [0.001, 0]], 25);
  const [ring] = area.coordinates;
  assert.equal(area.type, 'Polygon');
  assert.deepEqual(ring[0], ring.at(-1));
  assert.equal(pointInPolygon({ lng: 0, lat: 0 }, area), true);
  assert.equal(pointInPolygon({ lng: 0, lat: 0.001 }, area), false);
});

test('counts a circle once when the same risk area appears twice', () => {
  const route = [[-0.0015, 0], [0.0015, 0]];
  const area = {
    kind: 'hazard',
    id: 'synthetic-circle',
    riskLevel: 'high',
    circle: { lng: 0, lat: 0, radiusMeters: 50 },
  };
  const result = assessRouteRisk(route, [area, area]);
  assert.equal(result.level, 'medium');
  assert.equal(result.exposures.length, 1);
  assert.ok(Math.abs(result.exposures[0].metersInside - 100) < 10);
});

test('the offline demo reports both crossings and an unaffected path', () => {
  const result = JSON.parse(execFileSync(process.execPath, [join(__dirname, '..', 'demo.cjs')], {
    encoding: 'utf8',
  }));
  assert.deepEqual(result.crossingAssessment.exposures.map(({ kind }) => kind), ['hazard', 'closure']);
  assert.ok(result.crossingAssessment.score > 0);
  assert.equal(result.bypassAssessment.score, 0);
  assert.deepEqual(result.bypassAssessment.exposures, []);
});
