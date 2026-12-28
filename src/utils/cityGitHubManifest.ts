import {
  CHANNEL_MAX_Z,
  CHANNEL_MIN_Z,
  FERRIS_WHEEL_POS,
  PLAYER_SPAWN,
  ROADS,
  type WorldBoxCollider,
} from './openWorldData';

export const VICE_CITY_MODEL_REPO_BASE =
  'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODEL/main/';

export type CityAssetId =
  | 'park'
  | 'palm'
  | 'light_modern'
  | 'light_double'
  | 'house_modern'
  | 'house_modern_01'
  | 'house_exterior'
  | 'billboard_low'
  | 'bench'
  | 'billboard_jack'
  | 'billboard_old'
  | 'bollard'
  | 'chicago'
  | 'tesla'
  | 'villa'
  | 'villa_luxury'
  | 'atlanta_office'
  | 'asian_city'
  | 'singapore';

export interface CityAssetPlacement {
  x: number;
  z: number;
  yaw: number;
  scaleMul?: number;
  groundY?: number;
}

export interface CityGitHubAssetDef {
  id: CityAssetId;
  label: string;
  relativePath: string;
  tier: 'core' | 'hero';
  /** Mode de mise à l'échelle : par hauteur cible ('height') ou empreinte horizontale max ('footprint') */
  fitMode: 'height' | 'footprint';
  targetSize: number;
  /** Rotation X appliquée avant normalisation (ex. -Math.PI/2 pour convertir un GLB Z-up vers Y-up) */
  rotX?: number;
  /** Empreinte de collision et de réservation de parcelle (mètres) si solide */
  reserveHalfW?: number;
  reserveHalfD?: number;
  addCollider?: boolean;
  colliderMaxY?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Désactive un groupe procédural homonyme quand le modèle GLB est chargé */
  replacesProcedural?: 'palms' | 'poles';
  /** Décalage vertical optionnel (utile pour un parc plat posé juste au-dessus du sol) */
  yOffset?: number;
  /** Skyline lointaine de fond (hors réseau routier jouable, sans collider) */
  isBackdrop?: boolean;
  placements: CityAssetPlacement[];
}

export function getCityAssetUrl(relativePath: string): string {
  return `${VICE_CITY_MODEL_REPO_BASE}${relativePath}`;
}

export const CITY_GITHUB_ASSETS: readonly CityGitHubAssetDef[] = [
  // --- PACK CORE ULTRA-LÉGER (~12 MB au total, chargement très rapide) ---
  {
    id: 'light_modern',
    label: 'Lampadaire moderne',
    relativePath: '03_Environment/Street_Lights/realistic_modern_street_light.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 6.4,
    rotX: -Math.PI / 2,
    castShadow: false,
    receiveShadow: false,
    replacesProcedural: 'poles',
    placements: [
      { x: -8.8, z: -150, yaw: Math.PI / 2 },
      { x: 8.8, z: -150, yaw: -Math.PI / 2 },
      { x: -8.8, z: -120, yaw: Math.PI / 2 },
      { x: 8.8, z: -120, yaw: -Math.PI / 2 },
      { x: -8.8, z: -90, yaw: Math.PI / 2 },
      { x: 8.8, z: -90, yaw: -Math.PI / 2 },
      { x: -8.8, z: -35, yaw: Math.PI / 2 },
      { x: 8.8, z: -35, yaw: -Math.PI / 2 },
      { x: -8.8, z: -14, yaw: Math.PI / 2 },
      { x: 8.8, z: -14, yaw: -Math.PI / 2 },
      { x: -8.8, z: 14, yaw: Math.PI / 2 },
      { x: 8.8, z: 14, yaw: -Math.PI / 2 },
      { x: -8.8, z: 34, yaw: Math.PI / 2 },
      { x: 8.8, z: 34, yaw: -Math.PI / 2 },
      { x: -85, z: -8.8, yaw: 0 },
      { x: -45, z: -8.8, yaw: 0 },
      { x: 45, z: -8.8, yaw: 0 },
      { x: 85, z: -8.8, yaw: 0 },
      { x: -140, z: 8.8, yaw: Math.PI },
      { x: 140, z: 8.8, yaw: Math.PI },
    ],
  },
  {
    id: 'light_double',
    label: 'Lampadaire double tête',
    relativePath: '03_Environment/Street_Lights/double_head_street_light.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 7.0,
    rotX: -Math.PI / 2,
    castShadow: false,
    receiveShadow: false,
    placements: [
      { x: -9.2, z: -165, yaw: 0 },
      { x: 9.2, z: -165, yaw: 0 },
      { x: -9.2, z: -75, yaw: 0 },
      { x: 9.2, z: -75, yaw: 0 },
      { x: -9.2, z: -50, yaw: 0 },
      { x: 9.2, z: -50, yaw: 0 },
      { x: -9.2, z: 38.2, yaw: 0 },
      { x: 9.2, z: 38.2, yaw: 0 },
      { x: -9.2, z: 104, yaw: 0 },
      { x: 9.2, z: 104, yaw: 0 },
      { x: -9.2, z: 128, yaw: 0 },
      { x: 9.2, z: 128, yaw: 0 },
    ],
  },
  {
    id: 'park',
    label: 'Parc urbain Vice City',
    relativePath: '03_Environment/Parks/vice_city_realistic_park.glb',
    tier: 'core',
    fitMode: 'footprint',
    targetSize: 42,
    rotX: -Math.PI / 2,
    reserveHalfW: 21,
    reserveHalfD: 21,
    addCollider: false,
    castShadow: false,
    receiveShadow: true,
    yOffset: 0.04,
    placements: [
      { x: 52, z: -98, yaw: 0 },
      { x: -56, z: -98, yaw: Math.PI / 2 },
    ],
  },
  {
    id: 'house_modern',
    label: 'Maison moderne',
    relativePath: '01_Buildings/Houses/modern_house.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 7.4,
    reserveHalfW: 8,
    reserveHalfD: 8,
    addCollider: true,
    colliderMaxY: 7.4,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: 28, z: -164, yaw: 0 },
      { x: 58, z: -164, yaw: 0 },
      { x: 88, z: -164, yaw: 0 },
      { x: 132, z: -164, yaw: 0 },
      { x: 158, z: -164, yaw: Math.PI },
      { x: 144, z: -98, yaw: -Math.PI / 2 },
      // Remplacement complet des dernières maisons en bloc (Résidentiel & Vieille Ville)
      { x: 20, z: -83, yaw: Math.PI * 0.5 },
      { x: -192, z: -30, yaw: Math.PI * 0.5 },
      { x: 194, z: -84, yaw: -Math.PI * 0.5 },
      { x: 194, z: -190, yaw: Math.PI },
    ],
  },
  {
    id: 'palm',
    label: 'Palmier tropical',
    relativePath: '03_Environment/Trees/realistic_tropical_palm_tree.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 8.8,
    rotX: -Math.PI / 2,
    castShadow: true,
    receiveShadow: true,
    replacesProcedural: 'palms',
    placements: [
      // Encadrement de la place de spawn
      { x: -11.5, z: 12, yaw: 0.4, scaleMul: 1.05 },
      { x: 11.5, z: 12, yaw: 2.1, scaleMul: 1.08 },
      { x: -11.5, z: 32, yaw: 1.2, scaleMul: 0.98 },
      { x: 11.5, z: 32, yaw: 3.4, scaleMul: 1.02 },
      // Promenade nord du canal
      { x: -160, z: 56.5, yaw: 0.7, scaleMul: 0.96 },
      { x: -134, z: 56.5, yaw: 1.9, scaleMul: 1.04 },
      { x: -84, z: 56.5, yaw: 2.8, scaleMul: 1.0 },
      { x: -56, z: 56.5, yaw: 0.2, scaleMul: 1.06 },
      { x: -28, z: 56.5, yaw: 4.1, scaleMul: 0.94 },
      { x: 28, z: 56.5, yaw: 1.5, scaleMul: 1.03 },
      { x: 56, z: 56.5, yaw: 3.2, scaleMul: 0.97 },
      { x: 84, z: 56.5, yaw: 5.0, scaleMul: 1.05 },
      { x: 134, z: 56.5, yaw: 2.4, scaleMul: 1.0 },
      { x: 160, z: 56.5, yaw: 0.9, scaleMul: 1.08 },
      // Promenade sud du canal
      { x: -160, z: 99.5, yaw: 3.6, scaleMul: 1.01 },
      { x: -134, z: 99.5, yaw: 0.5, scaleMul: 0.95 },
      { x: -84, z: 99.5, yaw: 4.4, scaleMul: 1.06 },
      { x: -56, z: 99.5, yaw: 1.1, scaleMul: 0.99 },
      { x: -28, z: 99.5, yaw: 2.7, scaleMul: 1.04 },
      { x: 28, z: 99.5, yaw: 5.2, scaleMul: 0.97 },
      { x: 56, z: 99.5, yaw: 0.8, scaleMul: 1.03 },
      { x: 84, z: 99.5, yaw: 3.9, scaleMul: 1.0 },
      { x: 134, z: 99.5, yaw: 1.6, scaleMul: 1.07 },
      { x: 160, z: 99.5, yaw: 4.8, scaleMul: 0.95 },
      // Autour des parcs Vice City
      { x: 30, z: -80, yaw: 0.3, scaleMul: 1.1 },
      { x: 74, z: -116, yaw: 2.6, scaleMul: 1.08 },
      { x: -34, z: -80, yaw: 1.8, scaleMul: 1.05 },
      { x: -78, z: -116, yaw: 4.2, scaleMul: 1.08 },
    ],
  },
  {
    id: 'billboard_low',
    label: 'Panneau publicitaire',
    relativePath: '07_City_Assets/Signs/billboard_lowpoly.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 9.5,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -15, z: -14, yaw: 0.4 },
      { x: 15, z: -14, yaw: -0.4 },
      { x: 16, z: 126, yaw: 0.3 },
      { x: 126, z: 124, yaw: -0.5 },
    ],
  },
  {
    id: 'bench',
    label: 'Banc urbain PBR',
    relativePath: '07_City_Assets/Street_Furniture/street_bench_with_pbr_textures.glb',
    tier: 'core',
    fitMode: 'footprint',
    targetSize: 2.3,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -9.8, z: 17, yaw: Math.PI / 2 },
      { x: -9.8, z: 27, yaw: Math.PI / 2 },
      { x: 9.8, z: 17, yaw: -Math.PI / 2 },
      { x: 9.8, z: 27, yaw: -Math.PI / 2 },
      { x: -9.8, z: -15, yaw: Math.PI / 2 },
      { x: 9.8, z: -15, yaw: -Math.PI / 2 },
      { x: -9.8, z: -35, yaw: Math.PI / 2 },
      { x: 9.8, z: -35, yaw: -Math.PI / 2 },
      { x: 44, z: -88, yaw: 0 },
      { x: 60, z: -108, yaw: Math.PI },
      { x: -48, z: -88, yaw: 0 },
      { x: -64, z: -108, yaw: Math.PI },
    ],
  },
  {
    id: 'billboard_jack',
    label: 'Panneau avenue',
    relativePath: '07_City_Assets/Signs/jack_election_billboard.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 9.0,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -15, z: 36, yaw: Math.PI - 0.35 },
      { x: -126, z: -15, yaw: 0.5 },
      { x: 125, z: 14, yaw: -0.5 },
    ],
  },
  {
    id: 'billboard_old',
    label: 'Panneau rétro',
    relativePath: '07_City_Assets/Signs/old_billboard.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 8.6,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -126, z: -80, yaw: 0.4 },
      { x: -15, z: 126, yaw: 0.25 },
      { x: -92, z: 126, yaw: -0.35 },
    ],
  },
  {
    id: 'bollard',
    label: 'Borne en béton',
    relativePath: '07_City_Assets/Props/concrete_bollard_scan_01__retopologized.glb',
    tier: 'core',
    fitMode: 'height',
    targetSize: 0.95,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -8.5, z: 12, yaw: 0 },
      { x: -8.5, z: 20, yaw: 0.4 },
      { x: -8.5, z: 28, yaw: 0.8 },
      { x: -8.5, z: 35, yaw: 1.2 },
      { x: 8.5, z: 12, yaw: 0.3 },
      { x: 8.5, z: 20, yaw: 0.9 },
      { x: 8.5, z: 28, yaw: 1.5 },
      { x: 8.5, z: 35, yaw: 2.1 },
      { x: -9.0, z: 52.8, yaw: 0 },
      { x: 9.0, z: 52.8, yaw: 0 },
      { x: -9.0, z: 103.5, yaw: 0 },
      { x: 9.0, z: 103.5, yaw: 0 },
      { x: -118.2, z: 53, yaw: 0 },
      { x: 118.2, z: 53, yaw: 0 },
    ],
  },
  {
    id: 'chicago',
    label: 'Immeubles Chicago',
    relativePath: '01_Buildings/Skyscrapers/realistic_chicago_buildings.glb',
    tier: 'core',
    fitMode: 'footprint',
    targetSize: 42,
    reserveHalfW: 21,
    reserveHalfD: 11,
    addCollider: true,
    colliderMaxY: 16,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -40, z: 23, yaw: 0 },
      { x: 40, z: 23, yaw: Math.PI },
      { x: -64, z: -32, yaw: 0 },
      { x: 64, z: -32, yaw: Math.PI },
      { x: -144, z: 24, yaw: Math.PI / 2 },
      { x: -56, z: 140, yaw: 0 },
      // Remplacement des derniers blocs industriels & portuaires
      { x: -146, z: -188, yaw: 0 },
      { x: -146, z: 186, yaw: Math.PI },
      { x: -64, z: 186, yaw: Math.PI },
      { x: -146, z: 140, yaw: 0 },
    ],
  },

  // --- PACK HERO ARCHITECTURE & VÉHICULES (~31 MB, streaming asynchrone) ---
  {
    id: 'singapore',
    label: 'Gratte-ciel Singapour',
    relativePath: '01_Buildings/Skyscrapers/singapore_office_skyscraper_free.glb',
    tier: 'hero',
    fitMode: 'height',
    targetSize: 46,
    reserveHalfW: 13,
    reserveHalfD: 13,
    addCollider: true,
    colliderMaxY: 46,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -26, z: -32, yaw: 0 },
      { x: 26, z: -32, yaw: Math.PI },
      { x: 142, z: -32, yaw: -Math.PI / 2 },
    ],
  },
  {
    id: 'asian_city',
    label: 'Skyline urbaine nocturne',
    relativePath: '01_Buildings/Commercial/asian_themed_low_poly_night_city_buildings.glb',
    tier: 'hero',
    fitMode: 'footprint',
    targetSize: 135,
    addCollider: false,
    castShadow: false,
    receiveShadow: false,
    isBackdrop: true,
    placements: [
      { x: -72, z: -236, yaw: 0, groundY: -1.2 },
      { x: 72, z: -236, yaw: Math.PI, groundY: -1.2 },
      { x: 240, z: -24, yaw: -Math.PI / 2, groundY: -1.2 },
      { x: -240, z: -24, yaw: Math.PI / 2, groundY: -1.2 },
    ],
  },
  {
    id: 'villa',
    label: 'Villa de luxe',
    relativePath: '01_Buildings/Villas/maison_barbara_et_cedric.glb',
    tier: 'hero',
    fitMode: 'footprint',
    targetSize: 20,
    reserveHalfW: 10,
    reserveHalfD: 9,
    addCollider: true,
    colliderMaxY: 8.5,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -80, z: 24, yaw: Math.PI },
      { x: 80, z: 24, yaw: 0 },
      { x: 142, z: 24, yaw: -Math.PI / 2 },
      // Villas côtières du Quartier des plaisirs
      { x: 28, z: 187, yaw: Math.PI },
      { x: 54, z: 187, yaw: Math.PI },
      { x: 80, z: 187, yaw: Math.PI },
      { x: 132, z: 187, yaw: Math.PI },
      { x: 156, z: 187, yaw: Math.PI },
    ],
  },
  // --- MAISONS, VILLAS & IMMEUBLES COMMERCIAUX (VICE-CITY-MODEL/01_Buildings) ---
  {
    id: 'house_modern_01',
    label: 'Maison moderne 01',
    relativePath: '01_Buildings/Houses/modern_house_01.glb',
    tier: 'hero',
    fitMode: 'footprint',
    targetSize: 16,
    reserveHalfW: 8,
    reserveHalfD: 8,
    addCollider: true,
    colliderMaxY: 7.9,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: 24, z: -192, yaw: 0 },
      { x: 60, z: -192, yaw: 0 },
      { x: 130, z: -192, yaw: 0 },
      { x: 130, z: -116, yaw: Math.PI },
      { x: -156, z: -29, yaw: Math.PI / 2 },
      { x: 194, z: -158, yaw: -Math.PI / 2 },
    ],
  },
  {
    id: 'house_exterior',
    label: 'Maison contemporaine extérieur',
    relativePath: '01_Buildings/Houses/modern_house_exterior.glb',
    tier: 'hero',
    fitMode: 'footprint',
    targetSize: 16,
    reserveHalfW: 8,
    reserveHalfD: 8,
    addCollider: true,
    colliderMaxY: 9.1,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: 42, z: -192, yaw: 0 },
      { x: 78, z: -192, yaw: 0 },
      { x: 150, z: -192, yaw: 0 },
      { x: 150, z: -116, yaw: Math.PI },
      { x: -156, z: -47, yaw: 0 },
      { x: 194, z: -116, yaw: -Math.PI / 2 },
    ],
  },
  {
    id: 'villa_luxury',
    label: 'Villa moderne de luxe',
    relativePath: '01_Buildings/Villas/modern_luxury_villa_house_building_design.glb',
    tier: 'hero',
    fitMode: 'footprint',
    targetSize: 25,
    reserveHalfW: 12.5,
    reserveHalfD: 12.5,
    addCollider: true,
    colliderMaxY: 9.0,
    castShadow: false,
    receiveShadow: true,
    placements: [
      { x: 88, z: -99, yaw: -Math.PI / 2 },
      { x: 185, z: 140, yaw: -Math.PI / 2 },
      { x: 185, z: 187, yaw: Math.PI },
    ],
  },
  {
    id: 'atlanta_office',
    label: 'Immeuble commercial Atlanta',
    relativePath: '01_Buildings/Commercial/free__atlanta_corperate_office_building.glb',
    tier: 'hero',
    fitMode: 'height',
    targetSize: 54,
    reserveHalfW: 12.5,
    reserveHalfD: 12.5,
    addCollider: true,
    colliderMaxY: 54,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -134, z: -32, yaw: 0 },
      { x: 28, z: 140, yaw: 0 },
      { x: 56, z: 140, yaw: Math.PI },
      { x: 84, z: 140, yaw: 0 },
      { x: -140, z: -98, yaw: Math.PI / 2 },
      { x: -34, z: -176, yaw: 0 },
      { x: -78, z: -168, yaw: Math.PI },
    ],
  },
  {
    id: 'tesla',
    label: 'Tesla Model S Plaid',
    relativePath: '04_Vehicles/Cars/tesla_model_s_plaid_2023.glb',
    tier: 'hero',
    fitMode: 'footprint',
    targetSize: 4.8,
    reserveHalfW: 1.6,
    reserveHalfD: 2.5,
    addCollider: true,
    colliderMaxY: 1.6,
    castShadow: true,
    receiveShadow: true,
    placements: [
      { x: -13.5, z: 22, yaw: Math.PI * 0.85 },
      { x: 122, z: -15, yaw: -Math.PI * 0.5 },
      { x: 28, z: -152, yaw: Math.PI * 0.5 },
    ],
  },
];

export interface ReservedLot {
  assetId: CityAssetId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function getGitHubReservedLots(): ReservedLot[] {
  const lots: ReservedLot[] = [];
  for (const def of CITY_GITHUB_ASSETS) {
    if (!def.reserveHalfW || !def.reserveHalfD) continue;
    for (const p of def.placements) {
      const s = p.scaleMul ?? 1;
      const hw = def.reserveHalfW * s;
      const hd = def.reserveHalfD * s;
      lots.push({
        assetId: def.id,
        minX: p.x - hw,
        maxX: p.x + hw,
        minZ: p.z - hd,
        maxZ: p.z + hd,
      });
    }
  }
  return lots;
}

export function getGitHubStaticColliders(): WorldBoxCollider[] {
  const out: WorldBoxCollider[] = [];
  for (const def of CITY_GITHUB_ASSETS) {
    if (!def.addCollider || !def.reserveHalfW || !def.reserveHalfD) continue;
    for (const p of def.placements) {
      const s = p.scaleMul ?? 1;
      const hw = def.reserveHalfW * s;
      const hd = def.reserveHalfD * s;
      out.push({
        minX: p.x - hw,
        maxX: p.x + hw,
        minZ: p.z - hd,
        maxZ: p.z + hd,
        maxY: def.colliderMaxY ?? def.targetSize,
      });
    }
  }
  return out;
}

export function intersectsReservedLot(
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  lots: readonly ReservedLot[],
  pad = 1.5,
): boolean {
  for (let i = 0; i < lots.length; i++) {
    const l = lots[i];
    if (
      x + halfW + pad > l.minX &&
      x - halfW - pad < l.maxX &&
      z + halfD + pad > l.minZ &&
      z - halfD - pad < l.maxZ
    ) {
      return true;
    }
  }
  return false;
}

export function getTotalCityPlacements(): number {
  return CITY_GITHUB_ASSETS.reduce((acc, def) => acc + def.placements.length, 0);
}

/** Utilitaire de validation pure : vérifie qu'un point ou rectangle ne bloque pas les routes / spawn / canal / grande roue. */
export function isPlacementClearOfInfrastructure(
  x: number,
  z: number,
  halfW: number,
  halfD: number,
): boolean {
  // Zone spawn joueur
  if (Math.hypot(x - PLAYER_SPAWN.x, z - PLAYER_SPAWN.z) < 4.5 + Math.max(halfW, halfD)) {
    return false;
  }
  // Grande roue
  if (
    Math.abs(x - FERRIS_WHEEL_POS.x) < 16 + halfW &&
    Math.abs(z - FERRIS_WHEEL_POS.z) < 16 + halfD
  ) {
    return false;
  }
  // Canal
  if (z + halfD > CHANNEL_MIN_Z - 1 && z - halfD < CHANNEL_MAX_Z + 1) {
    return false;
  }
  // Chaussée des routes
  for (const r of ROADS) {
    const rh = r.width * 0.5;
    if (r.axis === 'x') {
      if (x + halfW > r.start && x - halfW < r.end && Math.abs(z - r.coord) < rh + halfD) {
        return false;
      }
    } else {
      if (z + halfD > r.start && z - halfD < r.end && Math.abs(x - r.coord) < rh + halfW) {
        return false;
      }
    }
  }
  return true;
}
