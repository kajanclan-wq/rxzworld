/**
 * Shared analytical terrain heightfield and road path math.
 * Used identically by simulation logic and Three.js 3D world geometry
 * so actors, carts, cottages, beacons, and trees stay grounded.
 */

import type { Vec2 } from './types';

export interface TerrainPlateau {
  x: number;
  z: number;
  radius: number;
  height: number;
  blend: number;
}

export const WORLD_RADIUS = 7800;
export const PLAYABLE_WORLD_HALF = WORLD_RADIUS - 200;
export const WATER_LEVEL = 0.35;

export const HUB_PLATEAUS: Record<string, TerrainPlateau> = {
  'castle-central': { x: 0, z: 0, radius: 17, height: 6.2, blend: 16 },
  'hamlet-north': { x: -24, z: -42, radius: 13, height: 2.1, blend: 13 },
  'waystation-east': { x: 40, z: -18, radius: 12, height: 2.8, blend: 12 },
  'timber-south': { x: -24, z: 36, radius: 12, height: 2.0, blend: 12 },
  'quarry-west': { x: -58, z: -10, radius: 12, height: 4.5, blend: 13 },
  'rival-keep': { x: 64, z: -64, radius: 14, height: 10.5, blend: 18 },
  'river-crossing': { x: 18, z: -30, radius: 10, height: 1.85, blend: 10 },
  'deep-woods': { x: -46, z: 32, radius: 10, height: 2.6, blend: 11 },
};

/**
 * Winding shallow river flowing diagonally across the vast 7800m frontier basin.
 */
export function riverCenterZ(x: number): number {
  const outerBend = smoothstep(55, 115, Math.abs(x)) * Math.sin(x * 0.028) * 14;
  const farBend = smoothstep(450, 1400, Math.abs(x)) * Math.cos(x * 0.0022) * 140;
  const deepBend = smoothstep(2200, 5600, Math.abs(x)) * Math.sin(x * 0.00095) * 320;
  return -30 + Math.sin(x * 0.045 + 0.6) * 11 + x * 0.28 + outerBend + farBend + deepBend;
}

export function riverHalfWidth(x: number): number {
  return 4.2 + Math.sin(x * 0.09) * 0.9;
}

export function distanceToRiver(x: number, z: number): number {
  return Math.abs(z - riverCenterZ(x));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic valley terrain height in meters at world (x, z).
 * Central castle rises gently above surrounding misty valley; outer ridges form natural barriers at 5600–7600m.
 */
export function terrainHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);

  // Rolling valley undulation across central & 10x expanded frontier plains
  let h =
    Math.sin(x * 0.032) * Math.cos(z * 0.028) * 3.1 +
    Math.sin(x * 0.075 + 1.2) * Math.sin(z * 0.068 + 0.4) * 1.15 +
    Math.cos((x + z) * 0.022) * 1.8 +
    Math.sin((x - z) * 0.015) * 2.1 +
    smoothstep(220, 1200, dist) * Math.sin(x * 0.0028 - z * 0.0031) * 4.2 +
    smoothstep(1800, 5200, dist) * Math.cos(x * 0.0012 + z * 0.0014) * 6.5 +
    1.95;

  // Natural valley rim rising into dramatic rocky mountains around the 7800m frontier perimeter
  const rimT = smoothstep(5600, 7600, dist);
  const ridgeDetail =
    0.7 +
    0.35 * Math.sin(Math.atan2(z, x) * 5.0 + 0.8) +
    0.2 * Math.cos(Math.atan2(z, x) * 11.0 - 0.3);
  h += rimT * rimT * 125.0 * ridgeDetail;

  // Slight basin around central road corridor
  const basinT = 1 - smoothstep(22, 94, dist);
  h -= basinT * 0.65;

  // Blend hub plateaus smoothly so settlements sit level on stone/earth
  for (const p of Object.values(HUB_PLATEAUS)) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.radius + p.blend) {
      const w = 1 - smoothstep(p.radius, p.radius + p.blend, d);
      h = h * (1 - w) + p.height * w;
    }
  }

  // Carve winding river bed cleanly below WATER_LEVEL (protect central castle plateau)
  if (dist > 16.5) {
    const rDist = distanceToRiver(x, z);
    const rw = riverHalfWidth(x);
    if (rDist < rw + 5.5) {
      const carve = 1 - smoothstep(rw * 0.5, rw + 5.5, rDist);
      const castleShield = smoothstep(16.5, 20.5, dist);
      const bedTarget = WATER_LEVEL - 1.1;
      h = h * (1 - carve * castleShield) + Math.min(h - 1.2, bedTarget) * (carve * castleShield);
    }
  }

  return h;
}

/**
 * Evaluate point and unit tangent along a polyline road segment at t in [0, 1].
 */
export function samplePolyline(waypoints: Vec2[], t: number): { pos: Vec2; heading: number } {
  if (waypoints.length < 2) {
    return { pos: waypoints[0] ?? { x: 0, z: 0 }, heading: 0 };
  }
  const clamped = Math.max(0, Math.min(1, t));
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].z - waypoints[i].z);
    segLengths.push(len);
    total += len;
  }
  const targetDist = clamped * total;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (acc + len >= targetDist || i === segLengths.length - 1) {
      const localT = len > 0.0001 ? (targetDist - acc) / len : 0;
      const a = waypoints[i];
      const b = waypoints[i + 1];
      return {
        pos: { x: a.x + (b.x - a.x) * localT, z: a.z + (b.z - a.z) * localT },
        heading: Math.atan2(b.x - a.x, b.z - a.z),
      };
    }
    acc += len;
  }
  const last = waypoints[waypoints.length - 1];
  return { pos: { ...last }, heading: 0 };
}

export function roadLength(waypoints: Vec2[]): number {
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    total += Math.hypot(waypoints[i + 1].x - waypoints[i].x, waypoints[i + 1].z - waypoints[i].z);
  }
  return total;
}

export function terrainSlope(x: number, z: number): number {
  const e = 1.0;
  const dx = terrainHeightAt(x + e, z) - terrainHeightAt(x - e, z);
  const dz = terrainHeightAt(x, z + e) - terrainHeightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}
