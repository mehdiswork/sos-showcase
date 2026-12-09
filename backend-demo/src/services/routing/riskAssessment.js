// Route risk assessment (Phase 8): metres of a route inside each risk area
// (approved hazard circles, caution closures, and any hard closure a fallback
// route crosses) -> {score 0..100, level, exposures, avoidanceApplied}.
//
//   score = round(100 · (1 − e^(−Σ w·m / 200)))   w: high 1, medium 0.4, low 0.15
//   level = none (0) | low (< 25) | medium (< 60) | high
// So 100 m through a high-risk area scores 39 (medium), 200 m scores 63
// (high); 120 m through a medium-risk area scores 21 (low).
const { haversineMeters } = require('./geo');
const { pointInPolygon, polygonsOf } = require('../roadClosures/geometry');
const { SCORE_WEIGHTS } = require('./riskLevels');

const SAMPLE_METERS = 5;
const DEG_MARGIN = 0.0005; // ~50 m bounding-box margin

function boundsOfArea(area) {
  if (area.circle) {
    const { lat, lng, radiusMeters } = area.circle;
    const dLat = radiusMeters / 111320 + DEG_MARGIN;
    const dLng = radiusMeters / (111320 * Math.max(0.01, Math.cos((lat * Math.PI) / 180))) + DEG_MARGIN;
    return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
  }
  const b = { minLat: Infinity, maxLat: -Infinity, minLng: Infinity, maxLng: -Infinity };
  for (const polygon of polygonsOf(area.area)) {
    for (const [lng, lat] of polygon[0] || []) {
      b.minLat = Math.min(b.minLat, lat); b.maxLat = Math.max(b.maxLat, lat);
      b.minLng = Math.min(b.minLng, lng); b.maxLng = Math.max(b.maxLng, lng);
    }
  }
  return { minLat: b.minLat - DEG_MARGIN, maxLat: b.maxLat + DEG_MARGIN, minLng: b.minLng - DEG_MARGIN, maxLng: b.maxLng + DEG_MARGIN };
}

function insideFn(area) {
  if (area.circle) {
    const { lat, lng, radiusMeters } = area.circle;
    return (p) => haversineMeters(p.lat, p.lng, lat, lng) < radiusMeters;
  }
  return (p) => pointInPolygon(p, area.area);
}

function validArea(area) {
  if (!area || !['hazard', 'closure'].includes(area.kind)) return false;
  if (area.circle) {
    const { lat, lng, radiusMeters } = area.circle;
    return Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(radiusMeters) && radiusMeters > 0;
  }
  return polygonsOf(area.area).length > 0;
}

/** Metres of the line (GeoJSON [lng, lat] coordinates) inside the area. */
function metersInside(coordinates, area) {
  const bounds = boundsOfArea(area);
  const inside = insideFn(area);
  let total = 0;
  for (let i = 0; i < coordinates.length - 1; i += 1) {
    const [lng1, lat1] = coordinates[i];
    const [lng2, lat2] = coordinates[i + 1];
    if (Math.max(lat1, lat2) < bounds.minLat || Math.min(lat1, lat2) > bounds.maxLat
      || Math.max(lng1, lng2) < bounds.minLng || Math.min(lng1, lng2) > bounds.maxLng) continue;
    const length = haversineMeters(lat1, lng1, lat2, lng2);
    if (!(length > 0)) continue;
    const pieces = Math.max(1, Math.ceil(length / SAMPLE_METERS));
    for (let k = 0; k < pieces; k += 1) {
      const f = (k + 0.5) / pieces;
      if (inside({ lat: lat1 + (lat2 - lat1) * f, lng: lng1 + (lng2 - lng1) * f })) total += length / pieces;
    }
  }
  return total;
}

function levelOf(score) {
  if (score <= 0) return 'none';
  if (score < 25) return 'low';
  if (score < 60) return 'medium';
  return 'high';
}

function scoreOf(weightedMeters) {
  return Math.round(100 * (1 - Math.exp(-weightedMeters / 200)));
}

/**
 * @param {Array<[number, number]>} coordinates route line ([lng, lat])
 * @param {Array<{kind:'hazard'|'closure', id:string, label:string, riskLevel:'high'|'medium'|'low',
 *   circle?:{lat,lng,radiusMeters}, area?:object}>} areas
 * @param {{avoidanceApplied:boolean}} options
 * @returns {{score:number, level:string, exposures:Array, avoidanceApplied:boolean}}
 */
function assessRouteRisk(coordinates, areas = [], { avoidanceApplied = false } = {}) {
  const exposures = [];
  let weighted = 0;
  if (Array.isArray(coordinates) && coordinates.length >= 2) {
    const seen = new Set();
    for (const area of areas) {
      if (!validArea(area)) continue;
      const key = `${area.kind}:${area.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const meters = metersInside(coordinates, area);
      if (meters < 1) continue;
      const riskLevel = SCORE_WEIGHTS[area.riskLevel] ? area.riskLevel : 'high';
      weighted += SCORE_WEIGHTS[riskLevel] * meters;
      exposures.push({ kind: area.kind, id: area.id, label: area.label || null, riskLevel, metersInside: Math.round(meters) });
    }
  }
  exposures.sort((a, b) => SCORE_WEIGHTS[b.riskLevel] * b.metersInside - SCORE_WEIGHTS[a.riskLevel] * a.metersInside);
  const score = scoreOf(weighted);
  return { score, level: levelOf(score), exposures, avoidanceApplied: Boolean(avoidanceApplied) };
}

module.exports = { assessRouteRisk, metersInside, levelOf, scoreOf };
