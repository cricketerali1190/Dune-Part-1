import type { ZoneId } from './types';

export const WORLD_RADIUS = 340;

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  isRock?: boolean;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic multi-octave Arrakis heightfield covering all 6 interconnected regions
 * plus the expanded outer erg, canyons, and distant ruins.
 */
export function getTerrainHeight(x: number, z: number): number {
  // Primary sweeping erg dunes + wind-carved slipfaces
  const duneA = Math.sin(x * 0.018 + z * 0.009) * Math.cos(z * 0.016 - x * 0.007) * 6.8;
  const duneB = Math.sin(x * 0.044 - z * 0.032 + 1.2) * 2.3;
  const ridge = Math.abs(Math.sin((x * 0.015 + z * 0.021) * 1.35));
  const sharpCrest = Math.pow(1 - ridge, 1.35) * 4.4;
  // Subtle micro wind ripples so close-up terrain feels sculpted
  const microRipple = Math.sin(x * 0.14 + z * 0.08) * 0.28 + Math.cos(z * 0.17 - x * 0.05) * 0.18;
  let h = duneA + duneB + sharpCrest + microRipple;

  // Flatten Arrakeen Citadel landing plaza around (0, 6)
  const dArrakeen = Math.hypot(x - 0, z - 6);
  const arrakeenMask = 1 - smoothstep(26, 56, dArrakeen);
  h = h * (1 - arrakeenMask) + 0.0 * arrakeenMask;

  // Slightly flatten Spice Fields basin around (88, -76)
  const dSpice = Math.hypot(x - 88, z + 76);
  const spiceMask = 1 - smoothstep(24, 54, dSpice);
  h = h * (1 - spiceMask) + (-0.8 + Math.sin(x * 0.03) * 0.9) * spiceMask;

  // Raise Imperial Outpost basalt shelf around (112, 58)
  const dOutpost = Math.hypot(x - 112, z - 58);
  const outpostMask = 1 - smoothstep(20, 44, dOutpost);
  h = h * (1 - outpostMask) + 5.8 * outpostMask;

  // Jagged Rocky Mountains ridges west around (-112, -38)
  const dRock = Math.hypot(x + 112, z + 38);
  const rockMask = 1 - smoothstep(14, 54, dRock);
  h += rockMask * (6.8 + Math.sin(x * 0.09) * Math.cos(z * 0.09) * 3.8);

  // Carve flat pocket inside Dry Wind Cave area (-124, -62)
  const dCave = Math.hypot(x + 124, z + 62);
  const caveMask = 1 - smoothstep(8, 22, dCave);
  h = h * (1 - caveMask) + 3.2 * caveMask;

  // Raised Fremen Territory Sietch cliff terrace (-108, -136)
  const dFremen = Math.hypot(x + 108, z + 136);
  const fremenMask = 1 - smoothstep(16, 40, dFremen);
  h = h * (1 - fremenMask) + 6.8 * fremenMask;

  // Expanded Outer Frontier terraces:
  // 1. Abandoned Ecological Station (-215, 118)
  const dEco = Math.hypot(x + 215, z - 118);
  const ecoMask = 1 - smoothstep(16, 42, dEco);
  h = h * (1 - ecoMask) + 4.4 * ecoMask;

  // 2. Downed Carryall Wreckage basin (210, -185)
  const dWreck = Math.hypot(x - 210, z + 185);
  const wreckMask = 1 - smoothstep(18, 46, dWreck);
  h = h * (1 - wreckMask) + (-1.4 + Math.cos(z * 0.05) * 0.6) * wreckMask;

  // 3. Southern Sandstone Arch flat (48, 225)
  const dArch = Math.hypot(x - 48, z - 225);
  const archMask = 1 - smoothstep(18, 46, dArch);
  h = h * (1 - archMask) + 2.2 * archMask;

  // 4. Northern Watchtower basalt ridge (-32, -235)
  const dSpire = Math.hypot(x + 32, z + 235);
  const spireMask = 1 - smoothstep(14, 38, dSpire);
  h = h * (1 - spireMask) + 9.2 * spireMask;

  // Dramatic towering Shield Wall rim enclosing the expanded world
  const dCenter = Math.hypot(x, z);
  const rim = smoothstep(WORLD_RADIUS - 38, WORLD_RADIUS + 46, dCenter);
  h += rim * (48 + Math.sin(Math.atan2(z, x) * 13) * 14 + Math.cos(x * 0.045) * 7);

  return h;
}

export function getZoneAt(x: number, z: number): ZoneId {
  if (Math.hypot(x + 108, z + 136) < 48) return 'fremen_territory';
  if (Math.hypot(x + 112, z + 38) < 52 || Math.hypot(x + 124, z + 62) < 34 || Math.hypot(x + 215, z - 118) < 34) {
    return 'rocky_mountains';
  }
  if (Math.hypot(x - 112, z - 58) < 48 || Math.hypot(x + 32, z + 235) < 32) return 'imperial_outposts';
  if (Math.hypot(x - 88, z + 76) < 54 || Math.hypot(x - 210, z + 185) < 38) return 'spice_fields';
  if (Math.hypot(x - 0, z - 6) < 50) return 'arrakeen';
  return 'great_sand_sea';
}

export function isOnSolidRock(x: number, z: number): boolean {
  const zone = getZoneAt(x, z);
  return zone === 'arrakeen' || zone === 'rocky_mountains' || zone === 'fremen_territory' || zone === 'imperial_outposts';
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  actorRadius: number,
  colliders: CircleCollider[],
): [number, number] {
  let nx = x;
  let nz = z;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dx = nx - c.x;
    const dz = nz - c.z;
    const minDist = actorRadius + c.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const push = minDist - dist;
      nx += (dx / dist) * push;
      nz += (dz / dist) * push;
    }
  }

  // Soft natural mountain barrier clamp
  const d = Math.hypot(nx, nz);
  const maxPlay = WORLD_RADIUS - 22;
  if (d > maxPlay) {
    nx = (nx / d) * maxPlay;
    nz = (nz / d) * maxPlay;
  }

  return [nx, nz];
}
