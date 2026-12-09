// Geometry for road closures: projecting a point onto an OSM way, cutting the
// blocked stretch out of it and buffering that stretch into a polygon. Written
// in-repo (no GIS dependency). Distances along the way are geodesic
// (haversine / great-circle interpolation); the buffer is built in a local
// metric projection, which is exact enough for stretches of at most 500 m.
const { haversineMeters } = require('../routing/geo');

const EARTH_RADIUS_M = 6371008.8;
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;
const round7 = (v) => Math.round(v * 1e7) / 1e7;

function validCoords(coords) {
  return Array.isArray(coords) && coords.length >= 2
    && coords.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
}

function dedupe(coords) {
  const out = [];
  for (const p of coords) {
    const prev = out[out.length - 1];
    if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) out.push(p);
  }
  return out;
}

function lineLengthMeters(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    total += haversineMeters(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
  }
  return total;
}

// Great-circle point at `fraction` (0..1) between two [lng, lat] positions.
function interpolate(a, b, fraction) {
  if (fraction <= 0) return [a[0], a[1]];
  if (fraction >= 1) return [b[0], b[1]];
  const phi1 = toRad(a[1]);
  const lambda1 = toRad(a[0]);
  const phi2 = toRad(b[1]);
  const lambda2 = toRad(b[0]);
  const delta = haversineMeters(a[1], a[0], b[1], b[0]) / EARTH_RADIUS_M;
  if (delta < 1e-12) return [a[0], a[1]];
  const A = Math.sin((1 - fraction) * delta) / Math.sin(delta);
  const B = Math.sin(fraction * delta) / Math.sin(delta);
  const x = A * Math.cos(phi1) * Math.cos(lambda1) + B * Math.cos(phi2) * Math.cos(lambda2);
  const y = A * Math.cos(phi1) * Math.sin(lambda1) + B * Math.cos(phi2) * Math.sin(lambda2);
  const z = A * Math.sin(phi1) + B * Math.sin(phi2);
  return [toDeg(Math.atan2(y, x)), toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)))];
}

/**
 * Closest point of a LineString to `point`.
 * @returns {{lat:number,lng:number,distanceMeters:number,alongMeters:number,totalMeters:number}}
 */
function projectOntoLine(point, coords) {
  if (!validCoords(coords)) throw new TypeError('projectOntoLine needs a LineString with at least two positions');
  const cosLat = Math.cos(toRad(point.lat));
  const toXY = (p) => ({
    x: toRad(p[0] - point.lng) * cosLat * EARTH_RADIUS_M,
    y: toRad(p[1] - point.lat) * EARTH_RADIUS_M,
  });
  let best = null;
  let along = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLength = haversineMeters(a[1], a[0], b[1], b[0]);
    const pa = toXY(a);
    const pb = toXY(b);
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(pa.x * dx + pa.y * dy) / lengthSq));
    const distance = Math.hypot(pa.x + t * dx, pa.y + t * dy);
    if (!best || distance < best.distanceMeters) {
      const [lng, lat] = interpolate(a, b, t);
      best = { lat, lng, distanceMeters: distance, alongMeters: along + t * segLength };
    }
    along += segLength;
  }
  return { ...best, totalMeters: along };
}

/** The part of a LineString between two distances (metres) along it. */
function sliceLine(coords, fromMeters, toMeters) {
  if (!validCoords(coords)) throw new TypeError('sliceLine needs a LineString with at least two positions');
  const total = lineLengthMeters(coords);
  const from = Math.max(0, Math.min(fromMeters, total));
  const to = Math.max(from, Math.min(toMeters, total));
  const out = [];
  let along = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLength = haversineMeters(a[1], a[0], b[1], b[0]);
    const segStart = along;
    const segEnd = along + segLength;
    if (segEnd >= from && segStart <= to && segLength > 0) {
      const t0 = Math.max(0, (from - segStart) / segLength);
      const t1 = Math.min(1, (to - segStart) / segLength);
      if (out.length === 0) out.push(interpolate(a, b, t0));
      out.push(interpolate(a, b, t1));
    }
    along = segEnd;
    if (along > to) break;
  }
  const result = dedupe(out.map(([lng, lat]) => [round7(lng), round7(lat)]));
  return result.length >= 2 ? result : null;
}

// ------------------------------------------------------------------ buffer

function makeProjection(coords) {
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length;
  const lng0 = coords.reduce((s, p) => s + p[0], 0) / coords.length;
  const cosLat = Math.cos(toRad(lat0));
  return {
    forward: (p) => [toRad(p[0] - lng0) * cosLat * EARTH_RADIUS_M, toRad(p[1] - lat0) * EARTH_RADIUS_M],
    inverse: (xy) => [round7(lng0 + toDeg(xy[0] / (cosLat * EARTH_RADIUS_M))), round7(lat0 + toDeg(xy[1] / EARTH_RADIUS_M))],
  };
}

function signedArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area / 2;
}

function orientation(p, q, r) {
  const v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  if (Math.abs(v) < 1e-12) return 0;
  return v > 0 ? 1 : -1;
}

function onSegment(p, q, r) {
  return Math.min(p[0], r[0]) - 1e-12 <= q[0] && q[0] <= Math.max(p[0], r[0]) + 1e-12
    && Math.min(p[1], r[1]) - 1e-12 <= q[1] && q[1] <= Math.max(p[1], r[1]) + 1e-12;
}

function segmentsIntersect(p1, p2, q1, q2) {
  const o1 = orientation(p1, p2, q1);
  const o2 = orientation(p1, p2, q2);
  const o3 = orientation(q1, q2, p1);
  const o4 = orientation(q1, q2, p2);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, q1, p2)) return true;
  if (o2 === 0 && onSegment(p1, q2, p2)) return true;
  if (o3 === 0 && onSegment(q1, p1, q2)) return true;
  if (o4 === 0 && onSegment(q1, p2, q2)) return true;
  return false;
}

/** True when a closed ring has no repeated vertices and no crossing edges. */
function isSimpleRing(ring) {
  const n = ring.length - 1; // last == first
  if (n < 3) return false;
  const seen = new Set();
  for (let i = 0; i < n; i += 1) {
    const key = `${ring[i][0]},${ring[i][1]}`;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const adjacent = j === i + 1 || (i === 0 && j === n - 1);
      if (!adjacent && segmentsIntersect(ring[i], ring[i + 1], ring[j], ring[j + 1])) return false;
    }
  }
  return true;
}

function convexHull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1)); // counter-clockwise
  return [...hull, hull[0]];
}

const ARC_STEP_RAD = Math.PI / 8;

// One side of the offset outline, walking the line forward. `side` is +1 for
// the left side and -1 for the right side.
function offsetSide(xy, halfWidth, side) {
  const out = [];
  const normals = [];
  for (let i = 0; i < xy.length - 1; i += 1) {
    const dx = xy[i + 1][0] - xy[i][0];
    const dy = xy[i + 1][1] - xy[i][1];
    const len = Math.hypot(dx, dy);
    normals.push([(-dy / len) * side, (dx / len) * side]);
  }
  out.push([xy[0][0] + normals[0][0] * halfWidth, xy[0][1] + normals[0][1] * halfWidth]);
  for (let i = 1; i < xy.length - 1; i += 1) {
    const n1 = normals[i - 1];
    const n2 = normals[i];
    const p = xy[i];
    const dot = n1[0] * n2[0] + n1[1] * n2[1];
    // The cross product of consecutive normals is positive for a left
    // (counter-clockwise) turn on both sides; the left side is then on the
    // inside of the bend and the right side on the outside.
    const turn = n1[0] * n2[1] - n1[1] * n2[0];
    if (Math.abs(turn) < 1e-9 && dot > 0) {
      out.push([p[0] + n1[0] * halfWidth, p[1] + n1[1] * halfWidth]);
    } else if (turn * side < 0 || dot <= -0.5) {
      // Outside of the bend (or a hairpin): round join.
      const a1 = Math.atan2(n1[1], n1[0]);
      let a2 = Math.atan2(n2[1], n2[0]);
      let delta = a2 - a1;
      while (delta > Math.PI) delta -= 2 * Math.PI;
      while (delta < -Math.PI) delta += 2 * Math.PI;
      a2 = a1 + delta;
      const steps = Math.max(1, Math.ceil(Math.abs(delta) / ARC_STEP_RAD));
      for (let s = 0; s <= steps; s += 1) {
        const a = a1 + (delta * s) / steps;
        out.push([p[0] + Math.cos(a) * halfWidth, p[1] + Math.sin(a) * halfWidth]);
      }
    } else {
      // Inside of the bend: miter point where both offset lines meet.
      const scale = halfWidth / (1 + dot);
      out.push([p[0] + (n1[0] + n2[0]) * scale, p[1] + (n1[1] + n2[1]) * scale]);
    }
  }
  const last = xy[xy.length - 1];
  const nLast = normals[normals.length - 1];
  out.push([last[0] + nLast[0] * halfWidth, last[1] + nLast[1] * halfWidth]);
  return out;
}

/**
 * Buffers a LineString into a GeoJSON Polygon `2 * halfWidthMeters` wide with
 * flat ends. When the precise outline is not a simple polygon (very sharp
 * bends), the convex hull of the outline is used instead: it is always valid
 * for MongoDB and GraphHopper and still covers the whole stretch.
 */
function bufferLine(coords, halfWidthMeters) {
  if (!validCoords(coords)) throw new TypeError('bufferLine needs a LineString with at least two positions');
  if (!Number.isFinite(halfWidthMeters) || halfWidthMeters <= 0) throw new TypeError('halfWidthMeters must be positive');
  const projection = makeProjection(coords);
  const xy = [];
  for (const p of coords.map(projection.forward)) {
    const prev = xy[xy.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) xy.push(p);
  }
  if (xy.length < 2) throw new TypeError('bufferLine needs a LineString longer than 5 cm');

  const left = offsetSide(xy, halfWidthMeters, 1);
  const right = offsetSide(xy, halfWidthMeters, -1);
  let ring = [...left, ...right.reverse()];
  ring.push(ring[0]);
  let lngLat = dedupe(ring.map(projection.inverse));
  if (lngLat.length < 4 || !isSimpleRing(lngLat)) {
    lngLat = dedupe(convexHull(ring.slice(0, -1)).map(projection.inverse));
  }
  // Counter-clockwise exterior ring (RFC 7946).
  if (signedArea(lngLat) < 0) lngLat.reverse();
  ring = lngLat;
  return { type: 'Polygon', coordinates: [ring] };
}

// ---------------------------------------------------------- polygon tests

function polygonsOf(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Point-in-(Multi)Polygon for `{lat, lng}`; holes are respected. */
function pointInPolygon(point, geometry) {
  return polygonsOf(geometry).some(([outer, ...holes]) => (
    pointInRing(point.lng, point.lat, outer) && !holes.some((h) => pointInRing(point.lng, point.lat, h))
  ));
}

/** True when the segment a-b (`[lng, lat]`) touches the (Multi)Polygon. */
function segmentIntersectsPolygon(a, b, geometry) {
  for (const rings of polygonsOf(geometry)) {
    if (pointInPolygon({ lng: a[0], lat: a[1] }, { type: 'Polygon', coordinates: rings })
      || pointInPolygon({ lng: b[0], lat: b[1] }, { type: 'Polygon', coordinates: rings })) return true;
    for (const ring of rings) {
      for (let i = 0; i < ring.length - 1; i += 1) {
        if (segmentsIntersect(a, b, ring[i], ring[i + 1])) return true;
      }
    }
  }
  return false;
}

module.exports = {
  lineLengthMeters,
  interpolate,
  projectOntoLine,
  sliceLine,
  bufferLine,
  isSimpleRing,
  convexHull,
  pointInPolygon,
  segmentIntersectsPolygon,
  polygonsOf,
};
