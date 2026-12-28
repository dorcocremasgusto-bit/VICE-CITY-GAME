export type DistrictId =
  | 'port'
  | 'vieille-ville'
  | 'centre-ville'
  | 'plaisirs'
  | 'tech'
  | 'industriel'
  | 'residentiel';

export interface DistrictDef {
  id: DistrictId;
  name: string;
  shortLabel: string;
  color: string;
  groundColor: string;
  accentColor: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  center: { x: number; z: number };
  buildingStyle: 'tower' | 'deco' | 'tech' | 'industrial' | 'villa' | 'container' | 'nightlife';
}

export interface RoadSegment {
  axis: 'x' | 'z';
  coord: number; // fixed z for axis='x', fixed x for axis='z'
  start: number;
  end: number;
  width: number;
  isBridge?: boolean;
}

export interface BridgeDef {
  id: string;
  x: number;
  startZ: number;
  endZ: number;
  width: number;
  deckPeakY: number;
}

export interface BuildingDef {
  id: string;
  districtId: DistrictId;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  style: DistrictDef['buildingStyle'];
  color: string;
  accent: string;
  hasNeonBand: boolean;
  hasRoofDome?: boolean;
}

export interface VehicleSpawnDef {
  id: string;
  label: string;
  x: number;
  z: number;
  yaw: number;
  bodyColor: string;
  accentColor: string;
}

export interface WorldBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY?: number;
}

export const WORLD_HALF_EXTENT = 210;
export const CHANNEL_MIN_Z = 62;
export const CHANNEL_MAX_Z = 94;
export const WATER_LEVEL_Y = -1.6;
export const LAND_LEVEL_Y = 0;

export const PLAYER_SPAWN = {
  x: -1.5,
  z: 22,
  yaw: Math.PI, // face north (-Z) toward Centre-Ville skyline
} as const;

export const DISTRICTS: DistrictDef[] = [
  {
    id: 'centre-ville',
    name: 'Centre-Ville',
    shortLabel: 'CENTRE',
    color: '#38bdf8',
    groundColor: '#1f2533',
    accentColor: '#38bdf8',
    bounds: { minX: -62, maxX: 62, minZ: -64, maxZ: 62 },
    center: { x: 0, z: 0 },
    buildingStyle: 'tower',
  },
  {
    id: 'vieille-ville',
    name: 'Vieille Ville',
    shortLabel: 'VIEILLE',
    color: '#f59e0b',
    groundColor: '#2d2825',
    accentColor: '#fbbf24',
    bounds: { minX: -206, maxX: -62, minZ: -64, maxZ: 62 },
    center: { x: -134, z: 0 },
    buildingStyle: 'deco',
  },
  {
    id: 'tech',
    name: 'Parc technologique',
    shortLabel: 'TECH',
    color: '#22d3ee',
    groundColor: '#1c2b33',
    accentColor: '#2dd4bf',
    bounds: { minX: 62, maxX: 206, minZ: -64, maxZ: 62 },
    center: { x: 134, z: 0 },
    buildingStyle: 'tech',
  },
  {
    id: 'industriel',
    name: 'Zone industrielle',
    shortLabel: 'INDUS',
    color: '#f97316',
    groundColor: '#262427',
    accentColor: '#fb923c',
    bounds: { minX: -206, maxX: -20, minZ: -206, maxZ: -64 },
    center: { x: -115, z: -135 },
    buildingStyle: 'industrial',
  },
  {
    id: 'residentiel',
    name: 'Résidentiel',
    shortLabel: 'RÉSID.',
    color: '#34d399',
    groundColor: '#203128',
    accentColor: '#6ee7b7',
    bounds: { minX: -20, maxX: 206, minZ: -206, maxZ: -64 },
    center: { x: 96, z: -135 },
    buildingStyle: 'villa',
  },
  {
    id: 'port',
    name: 'Port maritime',
    shortLabel: 'PORT',
    color: '#60a5fa',
    groundColor: '#252930',
    accentColor: '#38bdf8',
    bounds: { minX: -206, maxX: -12, minZ: 94, maxZ: 206 },
    center: { x: -110, z: 150 },
    buildingStyle: 'container',
  },
  {
    id: 'plaisirs',
    name: 'Quartier des plaisirs',
    shortLabel: 'PLAISIRS',
    color: '#ec4899',
    groundColor: '#281d33',
    accentColor: '#f472b6',
    bounds: { minX: -12, maxX: 206, minZ: 94, maxZ: 206 },
    center: { x: 98, z: 150 },
    buildingStyle: 'nightlife',
  },
];

export const BRIDGES: BridgeDef[] = [
  { id: 'bridge-west', x: -110, startZ: 54, endZ: 102, width: 14, deckPeakY: 4.8 },
  { id: 'bridge-center', x: 0, startZ: 54, endZ: 102, width: 16, deckPeakY: 5.2 },
  { id: 'bridge-east', x: 110, startZ: 54, endZ: 102, width: 14, deckPeakY: 4.8 },
];

export const ROADS: RoadSegment[] = [
  // Avenues Est-Ouest (continent)
  { axis: 'x', coord: -135, start: -192, end: 192, width: 12 },
  { axis: 'x', coord: -64, start: -196, end: 196, width: 12 },
  { axis: 'x', coord: 0, start: -196, end: 196, width: 14 },
  { axis: 'x', coord: 46, start: -196, end: 196, width: 12 },
  // Avenue Sud (île port / quartier des plaisirs)
  { axis: 'x', coord: 112, start: -192, end: 192, width: 12 },
  { axis: 'x', coord: 168, start: -192, end: 192, width: 12 },
  // Avenues Nord-Sud (reliées aux 3 ponts)
  { axis: 'z', coord: -176, start: -192, end: 52, width: 12 },
  { axis: 'z', coord: -110, start: -192, end: 56, width: 13 },
  { axis: 'z', coord: -110, start: 100, end: 192, width: 13 },
  { axis: 'z', coord: 0, start: -192, end: 56, width: 14 },
  { axis: 'z', coord: 0, start: 100, end: 192, width: 14 },
  { axis: 'z', coord: 110, start: -192, end: 56, width: 13 },
  { axis: 'z', coord: 110, start: 100, end: 192, width: 13 },
  { axis: 'z', coord: 176, start: -192, end: 52, width: 12 },
  // Tabliers des 3 ponts (pour affichage cohérent sur la mini-carte)
  ...BRIDGES.map((b) => ({
    axis: 'z' as const,
    coord: b.x,
    start: b.startZ,
    end: b.endZ,
    width: b.width,
    isBridge: true,
  })),
];

export const VEHICLE_SPAWNS: VehicleSpawnDef[] = [
  {
    id: 'car-plaza',
    label: 'Vice GT — Centre-Ville',
    x: 3.6,
    z: 18.5,
    yaw: 0.2,
    bodyColor: '#0ea5e9',
    accentColor: '#a855f7',
  },
  {
    id: 'car-port',
    label: 'Interceptor — Port maritime',
    x: -104,
    z: 124,
    yaw: Math.PI / 2,
    bodyColor: '#f59e0b',
    accentColor: '#38bdf8',
  },
  {
    id: 'car-plaisirs',
    label: 'Neon Spider — Plaisirs',
    x: 116,
    z: 124,
    yaw: -Math.PI / 2,
    bodyColor: '#ec4899',
    accentColor: '#38bdf8',
  },
];

// Coordonnées de la grande roue emblématique du Quartier des plaisirs
export const FERRIS_WHEEL_POS = { x: 146, z: 146 } as const;

export function getDistrictAt(x: number, z: number): DistrictDef {
  for (const d of DISTRICTS) {
    const b = d.bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return d;
    }
  }
  // Dans le canal : rattache au pont/quartier le plus proche
  if (z > CHANNEL_MIN_Z && z < CHANNEL_MAX_Z) {
    return x < -12 ? DISTRICTS[5] : DISTRICTS[6];
  }
  return DISTRICTS[0];
}

export function getBridgeAt(x: number, z: number): BridgeDef | null {
  for (const b of BRIDGES) {
    const halfW = b.width * 0.5;
    if (x >= b.x - halfW && x <= b.x + halfW && z >= b.startZ && z <= b.endZ) {
      return b;
    }
  }
  return null;
}

export function getGroundHeightAt(x: number, z: number): number {
  const bridge = getBridgeAt(x, z);
  if (bridge) {
    const len = bridge.endZ - bridge.startZ;
    const t = Math.max(0, Math.min(1, (z - bridge.startZ) / len));
    // Courbe douce cosinusoïdale 0 -> deckPeakY -> 0
    return bridge.deckPeakY * Math.sin(t * Math.PI);
  }
  if (z > CHANNEL_MIN_Z && z < CHANNEL_MAX_Z) {
    return WATER_LEVEL_Y;
  }
  return LAND_LEVEL_Y;
}

export function isWaterAt(x: number, z: number): boolean {
  if (Math.abs(x) > WORLD_HALF_EXTENT || Math.abs(z) > WORLD_HALF_EXTENT) return true;
  if (z > CHANNEL_MIN_Z && z < CHANNEL_MAX_Z && !getBridgeAt(x, z)) return true;
  return false;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isNearRoadOrSpawn(x: number, z: number, halfW: number, halfD: number): boolean {
  const pad = 3.2;
  // Place centrale de spawn et parking joueur
  if (Math.abs(x) < 22 + halfW && z > 6 && z < 38) return true;

  // Grande roue
  if (Math.abs(x - FERRIS_WHEEL_POS.x) < 18 + halfW && Math.abs(z - FERRIS_WHEEL_POS.z) < 18 + halfD) {
    return true;
  }

  // Canal + berges
  if (z + halfD + pad > CHANNEL_MIN_Z - 3 && z - halfD - pad < CHANNEL_MAX_Z + 3) {
    return true;
  }

  // Routes
  for (const r of ROADS) {
    const rh = r.width * 0.5 + pad;
    if (r.axis === 'x') {
      if (x + halfW > r.start && x - halfW < r.end && Math.abs(z - r.coord) < rh + halfD) {
        return true;
      }
    } else {
      if (z + halfD > r.start && z - halfD < r.end && Math.abs(x - r.coord) < rh + halfW) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Génère de manière déterministe tous les bâtiments des 7 quartiers et leurs colliders AABB.
 */
export function generateCityLayout(): {
  buildings: BuildingDef[];
  colliders: WorldBoxCollider[];
} {
  const rng = createRng(20260717);
  const buildings: BuildingDef[] = [];
  const colliders: WorldBoxCollider[] = [];

  const palettes: Record<DistrictDef['buildingStyle'], { walls: string[]; accents: string[] }> = {
    tower: {
      walls: ['#1f293b', '#263449', '#2b3952', '#1c2436'],
      accents: ['#38bdf8', '#a855f7', '#60a5fa', '#22d3ee'],
    },
    deco: {
      walls: ['#9c7560', '#8f6b58', '#a38976', '#7c6b64'],
      accents: ['#fbbf24', '#f59e0b', '#fb7185'],
    },
    tech: {
      walls: ['#203745', '#284556', '#223344', '#1e3a4c'],
      accents: ['#22d3ee', '#2dd4bf', '#38bdf8'],
    },
    industrial: {
      walls: ['#3b3634', '#463f3b', '#2f3238', '#4b4138'],
      accents: ['#f97316', '#f59e0b', '#ef4444'],
    },
    villa: {
      walls: ['#566d66', '#7d6e62', '#647670', '#847a6c'],
      accents: ['#34d399', '#fbbf24', '#a7f3d0'],
    },
    container: {
      walls: ['#1d4ed8', '#b91c1c', '#047857', '#d97706', '#0e7490'],
      accents: ['#38bdf8', '#facc15'],
    },
    nightlife: {
      walls: ['#321f48', '#2a1d3e', '#3c2142', '#261b39'],
      accents: ['#ec4899', '#a855f7', '#38bdf8', '#f43f5e'],
    },
  };

  let idIdx = 0;
  for (let gx = -192; gx <= 192; gx += 18) {
    for (let gz = -192; gz <= 192; gz += 18) {
      // Sauter le canal
      if (gz > CHANNEL_MIN_Z - 6 && gz < CHANNEL_MAX_Z + 6) continue;

      const x = gx + (rng() - 0.5) * 3.2;
      const z = gz + (rng() - 0.5) * 3.2;
      const district = getDistrictAt(x, z);

      let w = 12;
      let d = 12;
      let h = 16;

      switch (district.buildingStyle) {
        case 'tower':
          w = 12 + rng() * 6;
          d = 12 + rng() * 6;
          h = 26 + rng() * 38;
          break;
        case 'deco':
          w = 11 + rng() * 5;
          d = 10 + rng() * 5;
          h = 8 + rng() * 10;
          break;
        case 'tech':
          w = 13 + rng() * 6;
          d = 11 + rng() * 5;
          h = 14 + rng() * 18;
          break;
        case 'industrial':
          w = 15 + rng() * 6;
          d = 12 + rng() * 5;
          h = 8 + rng() * 9;
          break;
        case 'villa':
          w = 10 + rng() * 4;
          d = 10 + rng() * 4;
          h = 5.5 + rng() * 4.5;
          break;
        case 'container':
          w = 14 + rng() * 3;
          d = 6 + rng() * 2;
          h = 5 + rng() * 5;
          break;
        case 'nightlife':
          w = 11 + rng() * 5;
          d = 11 + rng() * 5;
          h = 13 + rng() * 22;
          break;
      }

      if (isNearRoadOrSpawn(x, z, w * 0.5, d * 0.5)) continue;
      let overlaps = false;
      for (let i = 0; i < buildings.length; i++) {
        const o = buildings[i];
        if (
          Math.abs(x - o.x) < (w + o.w) * 0.5 + 1.8 &&
          Math.abs(z - o.z) < (d + o.d) * 0.5 + 1.8
        ) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const pal = palettes[district.buildingStyle];
      const color = pal.walls[Math.floor(rng() * pal.walls.length)];
      const accent = pal.accents[Math.floor(rng() * pal.accents.length)];
      const b: BuildingDef = {
        id: `bldg_${idIdx++}`,
        districtId: district.id,
        x,
        z,
        w,
        d,
        h,
        style: district.buildingStyle,
        color,
        accent,
        hasNeonBand:
          district.buildingStyle === 'tower' ||
          district.buildingStyle === 'nightlife' ||
          district.buildingStyle === 'tech',
        hasRoofDome: district.buildingStyle === 'tech' && rng() > 0.55,
      };
      buildings.push(b);
      colliders.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        maxY: h,
      });
    }
  }

  // Garde-corps des 3 ponts (empêche de tomber dans l'eau depuis un pont)
  for (const br of BRIDGES) {
    const hw = br.width * 0.5;
    colliders.push({ minX: br.x - hw - 1.2, maxX: br.x - hw, minZ: br.startZ, maxZ: br.endZ });
    colliders.push({ minX: br.x + hw, maxX: br.x + hw + 1.2, minZ: br.startZ, maxZ: br.endZ });
  }

  return { buildings, colliders };
}

/**
 * Résout une collision circulaire (joueur ou véhicule) contre les colliders de la ville,
 * les berges du canal hors ponts et les limites de la carte.
 */
export function resolveWorldMovement(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  radius: number,
  colliders: readonly WorldBoxCollider[],
): { x: number; z: number; collided: boolean } {
  let x = nextX;
  let z = nextZ;
  let collided = false;

  const limit = WORLD_HALF_EXTENT - radius - 2;
  if (x < -limit) {
    x = -limit;
    collided = true;
  } else if (x > limit) {
    x = limit;
    collided = true;
  }
  if (z < -limit) {
    z = -limit;
    collided = true;
  } else if (z > limit) {
    z = limit;
    collided = true;
  }

  // Empêche d'entrer dans le canal hors des 3 ponts
  if (z + radius > CHANNEL_MIN_Z && z - radius < CHANNEL_MAX_Z && !getBridgeAt(x, z)) {
    if (prevZ <= CHANNEL_MIN_Z) {
      z = CHANNEL_MIN_Z - radius;
    } else if (prevZ >= CHANNEL_MAX_Z) {
      z = CHANNEL_MAX_Z + radius;
    } else {
      x = prevX;
      z = prevZ;
    }
    collided = true;
  }

  // Collisions AABB cercle multi-passes pour glissement fluide le long des murs et coins
  for (let pass = 0; pass < 3; pass++) {
    let anyHit = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const cx = Math.max(c.minX, Math.min(x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        collided = true;
        anyHit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist + 0.002;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Fallback propre vers la face la plus proche
          const toLeft = Math.abs(x - c.minX);
          const toRight = Math.abs(c.maxX - x);
          const toTop = Math.abs(z - c.minZ);
          const toBottom = Math.abs(c.maxZ - z);
          const m = Math.min(toLeft, toRight, toTop, toBottom);
          if (m === toLeft) x = c.minX - radius - 0.01;
          else if (m === toRight) x = c.maxX + radius + 0.01;
          else if (m === toTop) z = c.minZ - radius - 0.01;
          else z = c.maxZ + radius + 0.01;
        }
      }
    }
    if (!anyHit) break;
  }

  return { x, z, collided };
}

/**
 * Calcule le recul de sécurité de la caméra TPS par intersection rayon-boîte (slab test)
 * contre les bâtiments afin d'empêcher la caméra de traverser un mur ou une enseigne.
 */
export function computeSafeCameraPosition(
  targetX: number,
  targetY: number,
  targetZ: number,
  desiredX: number,
  desiredY: number,
  desiredZ: number,
  colliders: readonly WorldBoxCollider[],
  padding: number = 0.65,
): { x: number; y: number; z: number; blocked: boolean } {
  const dx = desiredX - targetX;
  const dy = desiredY - targetY;
  const dz = desiredZ - targetZ;

  let bestT = 1.0;
  let blocked = false;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    // Ignorer les garde-corps bas des ponts (maxY absent -> murs de bâtiment uniquement si large)
    const maxY = c.maxY ?? 0;
    if (maxY < 2.2) continue;
    const minY = -2;

    const minX = c.minX - padding;
    const maxX = c.maxX + padding;
    const minZ = c.minZ - padding;
    const maxZ = c.maxZ + padding;

    // Slab test 3D sur [0, bestT]
    let tMin = 0;
    let tMax = bestT;

    if (Math.abs(dx) < 1e-6) {
      if (targetX < minX || targetX > maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - targetX) * inv;
      let t2 = (maxX - targetX) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (targetY < minY || targetY > maxY + padding) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - targetY) * inv;
      let t2 = (maxY + padding - targetY) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (targetZ < minZ || targetZ > maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (minZ - targetZ) * inv;
      let t2 = (maxZ - targetZ) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin > 0 && tMin < bestT) {
      bestT = Math.max(0.22, tMin);
      blocked = true;
    }
  }

  return {
    x: targetX + dx * bestT,
    y: targetY + dy * bestT,
    z: targetZ + dz * bestT,
    blocked,
  };
}
