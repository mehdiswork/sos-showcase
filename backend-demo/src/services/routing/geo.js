// Small spherical-geometry helpers for routing. Coordinates follow GeoJSON
// order ([lng, lat]) only where a GeoJSON structure is produced or consumed.

const EARTH_RADIUS_M = 6371008.8;
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;

function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Point reached from (lat, lng) after `distance` metres on initial `bearing`.
function destinationPoint(lat, lng, distance, bearingDeg) {
  const delta = distance / EARTH_RADIUS_M;
  const theta = toRad(bearingDeg);
  const phi1 = toRad(lat);
  const lambda1 = toRad(lng);
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta),
  );
  const lambda2 = lambda1 + Math.atan2(
    Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
    Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
  );
  return { lat: toDeg(phi2), lng: ((toDeg(lambda2) + 540) % 360) - 180 };
}

/**
 * Approximates a circle with a closed GeoJSON Polygon. The vertices are placed
 * on a slightly larger radius so the polygon fully contains the circle (an
 * inscribed polygon would leave slivers of the hazard zone outside the area).
 */
function circleToPolygon({ lat, lng }, radiusMeters, steps = 32) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)
    || !Number.isFinite(radiusMeters) || radiusMeters <= 0) {
    throw new TypeError('circleToPolygon requires a finite centre and a positive radius');
  }
  const n = Math.max(8, Math.floor(steps));
  const outer = radiusMeters / Math.cos(Math.PI / n);
  const ring = [];
  for (let i = 0; i < n; i += 1) {
    // Counter-clockwise exterior ring (RFC 7946 right-hand rule).
    const p = destinationPoint(lat, lng, outer, 360 - (i * 360) / n);
    ring.push([round6(p.lng), round6(p.lat)]);
  }
  ring.push([...ring[0]]);
  return { type: 'Polygon', coordinates: [ring] };
}

function round6(value) {
  return Math.round(value * 1e6) / 1e6;
}

// Shortest distance in metres from a centre point to the segment a-b, using a
// local equirectangular projection (accurate for city-scale segments).
function distanceToSegmentMeters(center, a, b) {
  const cosLat = Math.cos(toRad(center.lat));
  const project = (p) => ({
    x: toRad(p.lng - center.lng) * cosLat * EARTH_RADIUS_M,
    y: toRad(p.lat - center.lat) * EARTH_RADIUS_M,
  });
  const pa = project(a);
  const pb = project(b);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(pa.x * dx + pa.y * dy) / lengthSq));
  return Math.hypot(pa.x + t * dx, pa.y + t * dy);
}

module.exports = {
  haversineMeters,
  destinationPoint,
  circleToPolygon,
  distanceToSegmentMeters,
};
