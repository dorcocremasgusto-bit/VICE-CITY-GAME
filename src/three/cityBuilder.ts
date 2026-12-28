import * as THREE from 'three';
import {
  BRIDGES,
  CHANNEL_MAX_Z,
  CHANNEL_MIN_Z,
  DISTRICTS,
  FERRIS_WHEEL_POS,
  ROADS,
  WATER_LEVEL_Y,
  WORLD_HALF_EXTENT,
  type BuildingDef,
  type VehicleSpawnDef,
} from '../utils/openWorldData';
import { buildCityPedestrians, type BuiltPedestrianSystem } from './cityPedestrians';
import {
  buildCityTraffic,
  buildRefinedVehicleMesh,
  createSharedVehicleAssets,
  type TrafficCarAgent,
} from './cityTraffic';
import {
  DRIVABLE_VEHICLE_MODEL_MAP,
  type VehicleGlbId,
} from './vehicleGlbLibrary';

export interface SportsCarRig {
  def: VehicleSpawnDef;
  modelId: VehicleGlbId;
  group: THREE.Group;
  blockVisuals: THREE.Object3D[];
  wheelMeshes: THREE.Mesh[];
  frontPivots: THREE.Group[];
  glbWheelNodes: THREE.Object3D[];
  wheelRadius: number;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
}

export interface BuiltCityScene {
  group: THREE.Group;
  oceanMat: THREE.MeshStandardMaterial;
  oceanTex: THREE.CanvasTexture;
  ferrisWheelRotor: THREE.Group;
  vehicles: SportsCarRig[];
  beaconMarkers: THREE.Mesh[];
  trafficCars: TrafficCarAgent[];
  pedestrians: BuiltPedestrianSystem;
  proceduralPalmsGroup: THREE.Group;
  proceduralPolesGroup: THREE.Group;
  dispose: () => void;
}

/**
 * Génère des façades architecturales réalistes inspirées de Miami / New York / Tokyo / Dubaï :
 * - tower (NY / Dubaï) : mur-rideau en verre sombre réfléchissant, lisses alu, bureaux rares
 * - deco (Miami / Vieille Ville) : pierre claire/terracotta avec baies verticales élégantes
 * - tech (Tokyo / Tech) : rubans vitrés horizontaux continus sur bardage anthracite
 * - nightlife (Tokyo) : verre indigo sombre avec liserés architecturaux sobres
 * - industrial : bardage tôle ondulée et portes de quai détaillées
 */
function createWindowAtlasMaps(
  variant: 'tower' | 'deco' | 'tech' | 'nightlife' | 'industrial',
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  let seed =
    variant === 'tower' ? 19 : variant === 'deco' ? 31 : variant === 'tech' ? 47 : variant === 'nightlife' ? 71 : 103;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (variant === 'industrial') {
    ctx.fillStyle = '#2d2b2e';
    ctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#c8c8c8';
    rctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 10) {
      ctx.fillStyle = x % 20 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, 5, size);
    }
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, size - 132, size, 10);
    for (const dx of [54, 316]) {
      ctx.fillStyle = '#181a20';
      ctx.fillRect(dx, size - 114, 132, 114);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.strokeRect(dx, size - 114, 132, 114);
      for (let ry = size - 96; ry < size; ry += 16) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(dx + 6, ry, 120, 2);
      }
    }
  } else if (variant === 'tower') {
    // Mur-rideau gratte-ciel verre sombre (New York / Dubaï) — reflets sombres, zéro damier
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#0f1c2e');
    grad.addColorStop(0.5, '#13243a');
    grad.addColorStop(1, '#0c1625');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    // Verre très lisse globalement
    rctx.fillStyle = '#242424';
    rctx.fillRect(0, 0, size, size);

    const floors = 16;
    const bays = 12;
    const fH = size / floors;
    const bW = size / bays;

    for (let r = 0; r < floors; r++) {
      // Légères variations d'étages habités (bandes continues de bureaux réalistes)
      const floorActivity = rand() > 0.45 ? 0.14 + rand() * 0.28 : 0.0;
      for (let c = 0; c < bays; c++) {
        const x = c * bW + 2;
        const y = r * fH + 5;
        const w = bW - 4;
        const h = fH - 9;

        // Légère nuance de ciel/reflet par vitre sombre
        const shade = rand();
        ctx.fillStyle =
          shade > 0.72
            ? 'rgba(110, 165, 220, 0.18)'
            : shade > 0.42
              ? 'rgba(30, 58, 92, 0.35)'
              : 'rgba(6, 12, 24, 0.55)';
        ctx.fillRect(x, y, w, h);

        // Quelques rares bureaux éclairés chauds ou neutres
        if (rand() < floorActivity) {
          ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 220, 165, 0.55)' : 'rgba(175, 225, 255, 0.48)';
          ctx.fillRect(x + 2, y + 3, w - 4, h - 5);
          // Store horizontal subtil
          ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.fillRect(x + 2, y + 3, w - 4, h * 0.38);
        }
      }

      // Bandeau de dalle aluminium brossé (mat)
      ctx.fillStyle = '#253142';
      ctx.fillRect(0, r * fH, size, 4);
      rctx.fillStyle = '#9e9e9e';
      rctx.fillRect(0, r * fH, size, 4);
    }

    // Meneaux verticaux fins
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    for (let c = 0; c <= bays; c++) {
      ctx.fillRect(c * bW, 0, 2, size);
    }
  } else if (variant === 'tech') {
    // Rubans vitrés continus anthracite (Tokyo / Quartier d'affaires moderne)
    ctx.fillStyle = '#1e2530';
    ctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#a0a0a0';
    rctx.fillRect(0, 0, size, size);

    const floors = 14;
    const fH = size / floors;
    for (let r = 0; r < floors; r++) {
      const y = r * fH + 7;
      const h = fH - 13;
      // Ruban de verre teinté continu
      ctx.fillStyle = '#0c1c29';
      ctx.fillRect(0, y, size, h);
      rctx.fillStyle = '#1c1c1c';
      rctx.fillRect(0, y, size, h);

      // Reflet bleuté du ciel + rares zones allumées
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.fillRect(0, y + 1, size, h * 0.42);
      for (let bx = 0; bx < size; bx += 32) {
        if (rand() < 0.24) {
          ctx.fillStyle = rand() > 0.4 ? 'rgba(200, 242, 255, 0.46)' : 'rgba(255, 224, 178, 0.4)';
          ctx.fillRect(bx + 2, y + 2, 28, h - 4);
        }
        ctx.fillStyle = '#2c3646';
        ctx.fillRect(bx, y, 3, h);
      }
      // Corniche fine claire
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, r * fH + 3, size, 2);
    }
  } else if (variant === 'nightlife') {
    // Façades sombres urbaines Tokyo / Miami Beach avec néons fins horizontaux
    ctx.fillStyle = '#181426';
    ctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#626262';
    rctx.fillRect(0, 0, size, size);

    const floors = 12;
    const bays = 8;
    const fH = size / floors;
    const bW = size / bays;
    for (let r = 0; r < floors; r++) {
      ctx.fillStyle = r % 4 === 0 ? '#31254d' : '#241c38';
      ctx.fillRect(0, r * fH, size, 6);
      for (let c = 0; c < bays; c++) {
        const x = c * bW + 6;
        const y = r * fH + 10;
        const w = bW - 12;
        const h = fH - 16;
        ctx.fillStyle = '#090b14';
        ctx.fillRect(x, y, w, h);
        rctx.fillStyle = '#1b1b1b';
        rctx.fillRect(x, y, w, h);
        if (rand() < 0.28) {
          ctx.fillStyle =
            rand() > 0.6
              ? 'rgba(255, 214, 165, 0.5)'
              : rand() > 0.5
                ? 'rgba(244, 114, 182, 0.36)'
                : 'rgba(56, 189, 248, 0.38)';
          ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        }
      }
    }
  } else {
    // Art-Déco / Miami / Vieille Ville : pierre calcaire chaude, baies élancées, modénatures
    ctx.fillStyle = '#9c8672';
    ctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#d8d8d8';
    rctx.fillRect(0, 0, size, size);

    const floors = 8;
    const bays = 6;
    const fH = size / floors;
    const bW = size / bays;
    for (let r = 0; r < floors; r++) {
      // Bandeau de pierre en relief
      ctx.fillStyle = 'rgba(255, 244, 224, 0.16)';
      ctx.fillRect(0, r * fH, size, 6);
      ctx.fillStyle = 'rgba(30, 20, 14, 0.22)';
      ctx.fillRect(0, r * fH + 6, size, 3);

      for (let c = 0; c < bays; c++) {
        const x = c * bW + 18;
        const y = r * fH + 14;
        const w = bW - 36;
        const h = fH - 22;
        ctx.fillStyle = '#1c1816';
        ctx.fillRect(x, y, w, h);
        rctx.fillStyle = '#262626';
        rctx.fillRect(x, y, w, h);
        if (rand() < 0.34) {
          ctx.fillStyle = rand() > 0.3 ? 'rgba(255, 224, 160, 0.62)' : 'rgba(254, 240, 205, 0.42)';
          ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        }
        ctx.strokeStyle = 'rgba(255, 245, 225, 0.24)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createRoadMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rctx = rCanvas.getContext('2d')!;

  ctx.fillStyle = '#1f232c';
  ctx.fillRect(0, 0, w, h);

  // Rugosité uniforme élevée (évite tout reflet blanc carré ou éblouissant)
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, w, h);

  let seed = 88213;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(rand() * w);
    const y = Math.floor(rand() * h);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
    if (i % 6 === 0) {
      rctx.fillStyle = rand() > 0.5 ? 'rgba(155,155,155,0.22)' : 'rgba(210,210,210,0.22)';
      rctx.fillRect(x, y, 2, 2);
    }
  }

  // Bandes blanches nettes de rive
  ctx.fillStyle = 'rgba(241,245,249,0.68)';
  ctx.fillRect(16, 0, 10, h);
  ctx.fillRect(w - 26, 0, 10, h);

  // Traces de pneus sombres subtiles
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(112, 0, 56, h);
  ctx.fillRect(w - 168, 0, 56, h);

  // Double ligne jaune centrale discontinue nette
  ctx.fillStyle = 'rgba(251,191,36,0.88)';
  ctx.fillRect(w / 2 - 10, 32, 8, 176);
  ctx.fillRect(w / 2 + 4, 32, 8, 176);
  ctx.fillRect(w / 2 - 10, 296, 8, 176);
  ctx.fillRect(w / 2 + 4, 296, 8, 176);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255, 214, 150, 0.34)');
  grad.addColorStop(0.45, 'rgba(255, 196, 120, 0.14)');
  grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeonSignTexture(label: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 52;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.94)';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#f1f5f9';
  ctx.fillText(label, c.width / 2, c.height / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOceanTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1e38';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    ctx.strokeStyle = y % 16 === 0 ? 'rgba(251,146,60,0.16)' : 'rgba(56,189,248,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wave = Math.sin((x / size) * Math.PI * 4 + y * 0.14) * 3;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = maxAnisotropy;
  return tex;
}



/**
 * Construit le monde ouvert réaliste VICE CITY :
 * ciel heure dorée / crépuscule avec disque solaire, brouillard atmosphérique,
 * asphaltes spéculaires, trottoirs surélevés, passages piétons, façades modernes
 * à grilles de fenêtres, balcons et enseignes lumineuses, 3 ponts arqués,
 * grande roue animée, palmiers à frondes arquées et supercars profilées.
 */
export function buildOpenWorldCity(
  buildings: readonly BuildingDef[],
  vehiclesDefs: readonly VehicleSpawnDef[],
  maxAnisotropy: number,
  enableShadows: boolean,
): BuiltCityScene {
  const group = new THREE.Group();
  group.name = 'vice_city_open_world';

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  const track = (item: THREE.BufferGeometry | THREE.Material) => {
    if ((item as THREE.BufferGeometry).isBufferGeometry) {
      disposableGeos.push(item as THREE.BufferGeometry);
    } else {
      disposableMats.push(item as THREE.Material);
    }
  };

  // 1. Ciel dégradé Heure dorée / Crépuscule urbain nuancé (or/corail -> violet -> indigo)
  const skyGeo = new THREE.SphereGeometry(540, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#0a1533') },
      midColor: { value: new THREE.Color('#2c305c') },
      horizonColor: { value: new THREE.Color('#d88f84') },
      sunGlowColor: { value: new THREE.Color('#ffd3a1') },
      sunDir: { value: new THREE.Vector3(0.45, 0.14, -0.88).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunGlowColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
        col = mix(col, topColor, smoothstep(0.18, 0.65, h));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += sunGlowColor * pow(sunAmt, 6.0) * 0.42;
        col += vec3(1.0, 0.85, 0.62) * pow(sunAmt, 42.0) * 0.55;
        col += vec3(1.0, 0.96, 0.86) * pow(sunAmt, 220.0) * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);
  track(skyGeo);
  track(skyMat);

  // 2. Océan jusqu'à l'horizon avec reflets du coucher de soleil
  const oceanTex = createOceanTexture(maxAnisotropy);
  disposableTexs.push(oceanTex);
  const oceanGeo = new THREE.PlaneGeometry(1150, 1150);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: '#113a63',
    metalness: 0.82,
    roughness: 0.18,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = WATER_LEVEL_Y;
  group.add(ocean);
  track(oceanGeo);
  track(oceanMat);

  // 3. Continent Nord & Île Sud
  const landSideMat = new THREE.MeshStandardMaterial({ color: '#27303f', roughness: 0.9 });
  track(landSideMat);
  const northLen = CHANNEL_MIN_Z + WORLD_HALF_EXTENT;
  const northLand = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD_HALF_EXTENT * 2, 4, northLen),
    landSideMat,
  );
  northLand.position.set(0, -2.02, -WORLD_HALF_EXTENT + northLen * 0.5);
  northLand.receiveShadow = enableShadows;
  group.add(northLand);
  track(northLand.geometry);

  const southLen = WORLD_HALF_EXTENT - CHANNEL_MAX_Z;
  const southLand = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD_HALF_EXTENT * 2, 4, southLen),
    landSideMat,
  );
  southLand.position.set(0, -2.02, CHANNEL_MAX_Z + southLen * 0.5);
  southLand.receiveShadow = enableShadows;
  group.add(southLand);
  track(southLand.geometry);

  // 4. Sol distinct par quartier
  for (const d of DISTRICTS) {
    const bw = d.bounds.maxX - d.bounds.minX;
    const bd = d.bounds.maxZ - d.bounds.minZ;
    const gGeo = new THREE.PlaneGeometry(bw, bd);
    const gMat = new THREE.MeshStandardMaterial({
      color: d.groundColor,
      roughness: 0.86,
      metalness: 0.06,
    });
    const patch = new THREE.Mesh(gGeo, gMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(
      (d.bounds.minX + d.bounds.maxX) * 0.5,
      0.0,
      (d.bounds.minZ + d.bounds.maxZ) * 0.5,
    );
    patch.receiveShadow = enableShadows;
    group.add(patch);
    track(gGeo);
    track(gMat);
  }

  // 5. Réseau routier spéculaire + trottoirs surélevés + passages piétons
  const roadMaps = createRoadMaps(maxAnisotropy);
  disposableTexs.push(roadMaps.map, roadMaps.roughnessMap);

  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: '#4b5563',
    roughness: 0.82,
    metalness: 0.04,
  });
  const crosswalkMat = new THREE.MeshBasicMaterial({
    color: '#f1f5f9',
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  [sidewalkMat, crosswalkMat].forEach(track);

  for (const r of ROADS) {
    if (r.isBridge) continue;
    const length = r.end - r.start;
    const tex = roadMaps.map.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.max(1, Math.round(length / 18)));
    const rTex = roadMaps.roughnessMap.clone();
    rTex.needsUpdate = true;
    rTex.repeat.copy(tex.repeat);
    disposableTexs.push(tex, rTex);

    const rGeo = new THREE.PlaneGeometry(r.width, length);
    const rMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughnessMap: rTex,
      roughness: 0.78,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: r.axis === 'z' ? -3 : -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(rGeo, rMat);
    mesh.receiveShadow = enableShadows;
    if (r.axis === 'z') {
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(r.coord, 0.08, (r.start + r.end) * 0.5);
    } else {
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set((r.start + r.end) * 0.5, 0.04, r.coord);
    }
    group.add(mesh);
    track(rGeo);
    track(rMat);

    // Trottoirs béton surélevés le long des axes Nord-Sud majeurs
    if (r.axis === 'z' && (r.coord === 0 || Math.abs(r.coord) === 110)) {
      const curbGeo = new THREE.BoxGeometry(2.6, 0.16, length);
      track(curbGeo);
      [-1, 1].forEach((side) => {
        const curb = new THREE.Mesh(curbGeo, sidewalkMat);
        curb.position.set(
          r.coord + side * (r.width * 0.5 + 1.3),
          0.08,
          (r.start + r.end) * 0.5,
        );
        curb.receiveShadow = enableShadows;
        group.add(curb);
      });
    }
  }

  // Passages piétons élégants à l'avenue centrale
  const stripeGeo = new THREE.PlaneGeometry(0.9, 3.2);
  track(stripeGeo);
  for (const cz of [-8.2, 8.2]) {
    for (let sx = -5.2; sx <= 5.2; sx += 1.72) {
      const stripe = new THREE.Mesh(stripeGeo, crosswalkMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(sx, 0.1, cz);
      group.add(stripe);
    }
  }

  // 6. Les 3 ponts arqués illuminés traversant le canal
  const deckMat = new THREE.MeshStandardMaterial({ color: '#272d3b', roughness: 0.68, metalness: 0.14 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });
  const archNeonMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 1.7,
  });
  const pierMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 });
  [deckMat, railMat, archNeonMat, pierMat].forEach(track);

  for (const br of BRIDGES) {
    const segs = 16;
    const len = br.endZ - br.startZ;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const z0 = br.startZ + t0 * len;
      const z1 = br.startZ + t1 * len;
      const y0 = br.deckPeakY * Math.sin(t0 * Math.PI);
      const y1 = br.deckPeakY * Math.sin(t1 * Math.PI);
      const dy = y1 - y0;
      const dz = z1 - z0;
      const segLen = Math.hypot(dz, dy) + 0.15;
      const slope = Math.atan2(dy, dz);

      const dGeo = new THREE.BoxGeometry(br.width, 0.5, segLen);
      const dMesh = new THREE.Mesh(dGeo, deckMat);
      dMesh.position.set(br.x, (y0 + y1) * 0.5 - 0.25, (z0 + z1) * 0.5);
      dMesh.rotation.x = -slope;
      dMesh.receiveShadow = enableShadows;
      group.add(dMesh);
      track(dGeo);

      const railGeo = new THREE.BoxGeometry(0.45, 0.9, segLen);
      track(railGeo);
      [-1, 1].forEach((side) => {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(
          br.x + side * (br.width * 0.5 + 0.2),
          (y0 + y1) * 0.5 + 0.42,
          (z0 + z1) * 0.5,
        );
        rail.rotation.x = -slope;
        group.add(rail);
      });
    }

    const pierGeo = new THREE.CylinderGeometry(0.95, 1.25, 6.2, 10);
    track(pierGeo);
    [br.startZ + 14, br.endZ - 14].forEach((pz) => {
      const tPier = (pz - br.startZ) / len;
      const deckY = br.deckPeakY * Math.sin(tPier * Math.PI);
      const pierTop = deckY - 0.65;
      [-br.width * 0.42, br.width * 0.42].forEach((ox) => {
        const pier = new THREE.Mesh(pierGeo, pierMat);
        pier.position.set(br.x + ox, pierTop - 3.1, pz);
        group.add(pier);
      });
    });

    const archGeo = new THREE.TorusGeometry(len * 0.36, 0.32, 8, 28, Math.PI);
    track(archGeo);
    [-1, 1].forEach((side) => {
      const arch = new THREE.Mesh(archGeo, archNeonMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(br.x + side * (br.width * 0.5 + 0.15), 2.2, (br.startZ + br.endZ) * 0.5);
      group.add(arch);
    });
  }

  // 7. Façades modernes PBR (512px) + balcons + enseignes néon
  const facadeMaps = {
    tower: createWindowAtlasMaps('tower', maxAnisotropy),
    deco: createWindowAtlasMaps('deco', maxAnisotropy),
    tech: createWindowAtlasMaps('tech', maxAnisotropy),
    nightlife: createWindowAtlasMaps('nightlife', maxAnisotropy),
    industrial: createWindowAtlasMaps('industrial', maxAnisotropy),
  };
  Object.values(facadeMaps).forEach((m) => disposableTexs.push(m.map, m.roughnessMap));

  const signLabels = ['VICE TOWER', 'PALM HOTEL', 'CLUB NEON', 'TECH HUB', 'OCEAN BLVD', 'MARINA'];
  const signColors = ['#38bdf8', '#f472b6', '#a855f7', '#22d3ee', '#fbbf24'];
  const signTexs = signLabels.map((lbl, idx) =>
    createNeonSignTexture(lbl, signColors[idx % signColors.length]),
  );
  signTexs.forEach((t) => disposableTexs.push(t));

  const sharedMats = new Map<string, THREE.MeshStandardMaterial>();
  const getFacadeMat = (b: BuildingDef) => {
    const key = `${b.style}_${b.color}`;
    let mat = sharedMats.get(key);
    if (!mat) {
      const useAtlas = b.style !== 'villa' && b.style !== 'container';
      const params: THREE.MeshStandardMaterialParameters = {
        color: useAtlas ? '#ffffff' : b.color,
        emissive:
          b.style === 'nightlife'
            ? new THREE.Color('#3b0764')
            : b.style === 'tech'
              ? new THREE.Color('#083344')
              : b.style === 'tower'
                ? new THREE.Color('#0c1e38')
                : new THREE.Color('#000000'),
        emissiveIntensity: b.style === 'nightlife' ? 0.42 : b.style === 'tech' ? 0.34 : 0.24,
        roughness: b.style === 'tower' || b.style === 'tech' ? 0.38 : 0.72,
        metalness:
          b.style === 'tower' || b.style === 'tech'
            ? 0.52
            : b.style === 'container'
              ? 0.42
              : 0.1,
      };
      if (b.style !== 'villa' && b.style !== 'container') {
        const atlas = facadeMaps[b.style];
        params.map = atlas.map;
        params.roughnessMap = atlas.roughnessMap;
      }
      mat = new THREE.MeshStandardMaterial(params);
      sharedMats.set(key, mat);
      track(mat);
    }
    return mat;
  };

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const unitDomeGeo = new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const spireGeo = new THREE.CylinderGeometry(0.08, 0.24, 1, 6);
  const beaconGeo = new THREE.SphereGeometry(0.32, 8, 8);
  const signGeo = new THREE.PlaneGeometry(5.6, 1.15);
  [unitBoxGeo, unitDomeGeo, spireGeo, beaconGeo, signGeo].forEach(track);

  // Texture procédurale de vitrines commerciales lumineuses pour les socles urbains
  const storeCanvas = document.createElement('canvas');
  storeCanvas.width = 512;
  storeCanvas.height = 128;
  const sctx = storeCanvas.getContext('2d')!;
  sctx.fillStyle = '#0f1626';
  sctx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 6; i++) {
    const bx = 14 + i * 82;
    const lit = i % 3 !== 1;
    const grad = sctx.createLinearGradient(0, 26, 0, 114);
    if (lit) {
      grad.addColorStop(0, i % 2 === 0 ? '#5c6b8a' : '#7a5d48');
      grad.addColorStop(0.55, i % 2 === 0 ? '#31415f' : '#d6a46c');
      grad.addColorStop(1, '#1a2234');
    } else {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(1, '#0c111d');
    }
    sctx.fillStyle = grad;
    sctx.fillRect(bx, 26, 68, 92);
    sctx.strokeStyle = '#334155';
    sctx.lineWidth = 3;
    sctx.strokeRect(bx, 26, 68, 92);
    // Meneau vertical fin + reflet intérieur discret
    sctx.fillStyle = 'rgba(255,255,255,0.08)';
    sctx.fillRect(bx + 32, 26, 3, 92);
    if (lit) {
      sctx.fillStyle = 'rgba(254, 240, 199, 0.25)';
      sctx.fillRect(bx + 6, 34, 56, 8);
    }
  }
  const storeTex = new THREE.CanvasTexture(storeCanvas);
  storeTex.colorSpace = THREE.SRGBColorSpace;
  storeTex.wrapS = THREE.RepeatWrapping;
  storeTex.wrapT = THREE.ClampToEdgeWrapping;
  storeTex.repeat.set(1.5, 1);
  storeTex.anisotropy = maxAnisotropy;
  disposableTexs.push(storeTex);

  const roofCapMat = new THREE.MeshStandardMaterial({ color: '#141926', roughness: 0.72 });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: '#d8e0ef',
    map: storeTex,
    emissive: new THREE.Color('#2a2330'),
    emissiveMap: storeTex,
    emissiveIntensity: 0.78,
    metalness: 0.45,
    roughness: 0.28,
  });
  const warmStoreMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
  const balconyMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.42,
    roughness: 0.38,
  });
  const hvacMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 });
  const aviationMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const domeMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    metalness: 0.88,
    roughness: 0.12,
    emissive: new THREE.Color('#0891b2'),
    emissiveIntensity: 0.45,
  });
  [roofCapMat, podiumMat, warmStoreMat, balconyMat, hvacMat, aviationMat, domeMat].forEach(track);

  buildings.forEach((b, bIdx) => {
    const mat = getFacadeMat(b);
    const mesh = new THREE.Mesh(unitBoxGeo, mat);
    mesh.scale.set(b.w, b.h, b.d);
    mesh.position.set(b.x, b.h * 0.5, b.z);
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = enableShadows;
    group.add(mesh);

    // Socle commercial vitré au rez-de-chaussée (architecture urbaine NY / Tokyo / Miami)
    if (b.style === 'tower' || b.style === 'tech' || b.style === 'nightlife' || b.style === 'deco') {
      const podH = Math.min(4.6, b.h * 0.35);
      const podium = new THREE.Mesh(unitBoxGeo, podiumMat);
      podium.scale.set(b.w + 0.55, podH, b.d + 0.55);
      podium.position.set(b.x, podH * 0.5, b.z);
      group.add(podium);

      // Liseré lumineux chaleureux de vitrine au niveau piéton
      const storeStrip = new THREE.Mesh(unitBoxGeo, warmStoreMat);
      storeStrip.scale.set(b.w + 0.62, 0.24, b.d + 0.62);
      storeStrip.position.set(b.x, podH - 0.55, b.z);
      group.add(storeStrip);
    }

    // Corniche supérieure + étages en retrait (setbacks) + flèche type Dubaï
    if (b.hasNeonBand) {
      const bandMat = new THREE.MeshBasicMaterial({ color: b.accent });
      track(bandMat);
      const band = new THREE.Mesh(unitBoxGeo, bandMat);
      band.scale.set(b.w + 0.35, 0.38, b.d + 0.35);
      band.position.set(b.x, b.h - 0.65, b.z);
      group.add(band);
    } else {
      const cornice = new THREE.Mesh(unitBoxGeo, roofCapMat);
      cornice.scale.set(b.w + 0.6, 0.5, b.d + 0.6);
      cornice.position.set(b.x, b.h + 0.15, b.z);
      group.add(cornice);
    }

    // Multi-niveaux : corps supérieur en retrait + local technique / flèche
    if (b.style === 'tower' && b.h > 26) {
      const tierH = Math.min(9.5, b.h * 0.24);
      const tier = new THREE.Mesh(unitBoxGeo, mat);
      tier.scale.set(b.w * 0.72, tierH, b.d * 0.72);
      tier.position.set(b.x, b.h + tierH * 0.5, b.z);
      group.add(tier);

      const crown = new THREE.Mesh(unitBoxGeo, roofCapMat);
      crown.scale.set(b.w * 0.54, 1.8, b.d * 0.54);
      crown.position.set(b.x, b.h + tierH + 0.9, b.z);
      group.add(crown);

      if (b.h > 38 && bIdx % 2 === 0) {
        const spireH = 11;
        const spire = new THREE.Mesh(spireGeo, balconyMat);
        spire.scale.set(1, spireH, 1);
        spire.position.set(b.x, b.h + tierH + 1.8 + spireH * 0.5, b.z);
        group.add(spire);
        const beacon = new THREE.Mesh(beaconGeo, aviationMat);
        beacon.position.set(b.x, b.h + tierH + 1.8 + spireH, b.z);
        group.add(beacon);
      }
    } else if (b.style !== 'container' && b.style !== 'villa') {
      // Toits techniques (blocs climatisation / machinerie ascenseur)
      const hvac = new THREE.Mesh(unitBoxGeo, hvacMat);
      hvac.scale.set(Math.max(2.2, b.w * 0.28), 1.4, Math.max(2.0, b.d * 0.26));
      hvac.position.set(b.x + b.w * 0.14, b.h + 0.7, b.z - b.d * 0.12);
      group.add(hvac);
    }

    // Balcons architecturaux fins (Miami / Résidentiel / Art-Déco)
    if ((b.style === 'tower' || b.style === 'deco' || b.style === 'nightlife') && bIdx % 2 === 0) {
      const floors = Math.min(4, Math.floor(b.h / 9));
      for (let f = 1; f <= floors; f++) {
        const balc = new THREE.Mesh(unitBoxGeo, balconyMat);
        balc.scale.set(b.w * 0.62, 0.24, 0.85);
        balc.position.set(b.x, f * 5.8 + 1.8, b.z + b.d * 0.5 + 0.32);
        group.add(balc);
      }
    }

    // Enseignes sobres de façade sur avenues majeures
    if (
      (b.style === 'tower' || b.style === 'nightlife' || b.style === 'tech') &&
      Math.abs(b.x) < 42 &&
      bIdx % 2 === 0
    ) {
      const sTex = signTexs[bIdx % signTexs.length];
      const sMat = new THREE.MeshBasicMaterial({ map: sTex });
      track(sMat);
      const sign = new THREE.Mesh(signGeo, sMat);
      sign.position.set(b.x, Math.min(b.h - 2.5, 8.2), b.z + b.d * 0.5 + 0.32);
      group.add(sign);
    }

    if (b.hasRoofDome) {
      const dome = new THREE.Mesh(unitDomeGeo, domeMat);
      dome.scale.set(b.w * 0.65, Math.min(6, b.w * 0.5), b.d * 0.65);
      dome.position.set(b.x, b.h, b.z);
      group.add(dome);
    }
  });

  // 8. Grues portuaires & cargo (Port maritime)
  const craneMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    metalness: 0.45,
    roughness: 0.42,
  });
  const bargeMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.5,
    roughness: 0.55,
  });
  track(craneMat);
  track(bargeMat);
  [-150, -82].forEach((cx) => {
    const crane = new THREE.Group();
    crane.position.set(cx, 0, 102);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.8, 22, 2.8), craneMat);
    tower.position.y = 11;
    const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 24), craneMat);
    boom.position.set(0, 21.5, -6);
    track(tower.geometry);
    track(boom.geometry);
    crane.add(tower, boom);
    group.add(crane);
  });
  const barge = new THREE.Mesh(new THREE.BoxGeometry(34, 4.2, 10), bargeMat);
  barge.position.set(-135, WATER_LEVEL_Y + 2.0, 82);
  track(barge.geometry);
  group.add(barge);

  // 9. Grande roue lumineuse (Quartier des plaisirs)
  const ferrisGroup = new THREE.Group();
  ferrisGroup.position.set(FERRIS_WHEEL_POS.x, 0, FERRIS_WHEEL_POS.z);
  const ferrisBaseMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.72,
    roughness: 0.34,
  });
  const ferrisRimMat = new THREE.MeshStandardMaterial({
    color: '#f472b6',
    emissive: new THREE.Color('#ec4899'),
    emissiveIntensity: 1.6,
  });
  const ferrisCabMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 1.0,
  });
  [ferrisBaseMat, ferrisRimMat, ferrisCabMat].forEach(track);

  [-2.6, 2.6].forEach((oz) => {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.9, 17, 0.9), ferrisBaseMat);
    legA.position.set(-4.2, 7.6, oz);
    legA.rotation.z = -0.26;
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.9, 17, 0.9), ferrisBaseMat);
    legB.position.set(4.2, 7.6, oz);
    legB.rotation.z = 0.26;
    track(legA.geometry);
    track(legB.geometry);
    ferrisGroup.add(legA, legB);
  });

  const ferrisWheelRotor = new THREE.Group();
  ferrisWheelRotor.position.y = 15.5;
  const wheelRimGeo = new THREE.TorusGeometry(11.5, 0.45, 8, 32);
  ferrisWheelRotor.add(new THREE.Mesh(wheelRimGeo, ferrisRimMat));
  track(wheelRimGeo);
  const spokeGeo = new THREE.CylinderGeometry(0.14, 0.14, 23, 6);
  const cabGeo = new THREE.BoxGeometry(1.7, 1.4, 1.8);
  track(spokeGeo);
  track(cabGeo);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(spokeGeo, ferrisBaseMat);
    spoke.rotation.z = (i * Math.PI) / 6;
    ferrisWheelRotor.add(spoke);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const cab = new THREE.Mesh(cabGeo, ferrisCabMat);
    cab.position.set(Math.cos(a) * 11.5, Math.sin(a) * 11.5, 0);
    ferrisWheelRotor.add(cab);
  }
  ferrisGroup.add(ferrisWheelRotor);
  group.add(ferrisGroup);

  // 10. Palmiers tropicaux luxuriants (8 palmes arquées par arbre)
  const palmPositions: Array<{ x: number; z: number; scale: number; rot: number }> = [];
  for (let x = -170; x <= 170; x += 26) {
    if (Math.abs(x) < 18) continue;
    palmPositions.push({ x, z: 56.5, scale: 0.92 + ((x * 13) & 7) * 0.04, rot: x * 0.3 });
    palmPositions.push({ x, z: 99.5, scale: 0.94 + ((x * 7) & 7) * 0.04, rot: x * 0.4 });
    palmPositions.push({ x, z: 10.5, scale: 0.88 + ((x * 11) & 7) * 0.04, rot: x * 0.2 });
    palmPositions.push({ x, z: -10.5, scale: 0.9 + ((x * 5) & 7) * 0.04, rot: x * 0.5 });
  }
  [-11.5, 11.5].forEach((px) => {
    [13, 30].forEach((pz) => {
      palmPositions.push({ x: px, z: pz, scale: 1.08, rot: px * 0.2 });
    });
  });

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 5.9, 8);
  trunkGeo.translate(0, 2.95, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });

  // Palme courbée effilée (arche naturelle tropicale)
  const frondGeo = new THREE.PlaneGeometry(0.92, 3.2, 1, 6);
  const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const u = fPos.getX(i); // largeur
    const v = (fPos.getY(i) + 1.6) / 3.2; // 0 = base, 1 = pointe
    const taper = Math.sin(v * Math.PI * 0.92);
    fPos.setX(i, u * (0.28 + 0.85 * taper));
    fPos.setZ(i, v * 3.1);
    fPos.setY(i, Math.sin(v * Math.PI * 0.72) * 0.52 - v * v * 0.95);
  }
  frondGeo.computeVertexNormals();
  const crownMat = new THREE.MeshStandardMaterial({
    color: '#1b6f3b',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  [trunkGeo, trunkMat, frondGeo, crownMat].forEach(track);

  const frondsPerPalm = 9;
  const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);
  const crownsInst = new THREE.InstancedMesh(
    frondGeo,
    crownMat,
    palmPositions.length * frondsPerPalm,
  );
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let fIdx = 0;
  palmPositions.forEach((p, idx) => {
    const sc = p.scale * 0.92;
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0.05 * Math.sin(idx), p.rot, 0.05 * Math.cos(idx));
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunksInst.setMatrixAt(idx, dummy.matrix);

    const topY = 5.75 * sc;
    for (let f = 0; f < frondsPerPalm; f++) {
      const ang = p.rot + (f / frondsPerPalm) * Math.PI * 2;
      dummy.position.set(p.x, topY, p.z);
      dummy.rotation.set(0.08 + (f % 2) * 0.14, ang, 0);
      dummy.scale.set(
        sc * (0.95 + (f % 2) * 0.14),
        sc,
        sc * (0.92 + (idx % 3) * 0.08),
      );
      dummy.updateMatrix();
      crownsInst.setMatrixAt(fIdx, dummy.matrix);
      cTmp.setHSL(0.34 + ((idx + f) % 5) * 0.015, 0.54, 0.24 + (f % 2) * 0.07);
      crownsInst.setColorAt(fIdx, cTmp);
      fIdx++;
    }
  });
  trunksInst.instanceMatrix.needsUpdate = true;
  crownsInst.instanceMatrix.needsUpdate = true;
  if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
  trunksInst.computeBoundingSphere();
  crownsInst.computeBoundingSphere();
  const proceduralPalmsGroup = new THREE.Group();
  proceduralPalmsGroup.name = 'procedural_palms';
  proceduralPalmsGroup.add(trunksInst, crownsInst);
  group.add(proceduralPalmsGroup);

  // 11. Lampadaires courbés avec halo radial doux (sans bord dur ni coupure sur le trottoir)
  const polePositions: Array<{ x: number; z: number; side: number }> = [];
  for (let z = -150; z <= 42; z += 28) {
    polePositions.push({ x: -8.8, z, side: 1 });
    polePositions.push({ x: 8.8, z, side: -1 });
  }
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 6.0, 6);
  poleGeo.translate(0, 3.0, 0);
  const armGeo = new THREE.BoxGeometry(1.6, 0.12, 0.14);
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.78,
    roughness: 0.3,
  });
  const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
  const glowTex = createRadialGlowTexture();
  disposableTexs.push(glowTex);
  const poolGeo = new THREE.PlaneGeometry(6.8, 6.8);
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  [poleGeo, armGeo, poleMat, bulbGeo, bulbMat, poolGeo, poolMat].forEach(track);

  const polesInst = new THREE.InstancedMesh(poleGeo, poleMat, polePositions.length);
  const armsInst = new THREE.InstancedMesh(armGeo, poleMat, polePositions.length);
  const bulbsInst = new THREE.InstancedMesh(bulbGeo, bulbMat, polePositions.length);
  const poolsInst = new THREE.InstancedMesh(poolGeo, poolMat, polePositions.length);
  polePositions.forEach((p, idx) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    polesInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x + p.side * 0.75, 5.95, p.z);
    dummy.updateMatrix();
    armsInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x + p.side * 1.45, 5.82, p.z);
    dummy.updateMatrix();
    bulbsInst.setMatrixAt(idx, dummy.matrix);

    // Centré sous l'ampoule au-dessus de la chaussée, fondu radial doux
    dummy.position.set(p.x + p.side * 2.8, 0.175, p.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    poolsInst.setMatrixAt(idx, dummy.matrix);
  });
  const proceduralPolesGroup = new THREE.Group();
  proceduralPolesGroup.name = 'procedural_street_poles';
  [polesInst, armsInst, bulbsInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    proceduralPolesGroup.add(inst);
  });
  poolsInst.instanceMatrix.needsUpdate = true;
  poolsInst.computeBoundingSphere();
  group.add(proceduralPolesGroup, poolsInst);

  // 12. Pool partagé de véhicules crédibles (coupés, berlines, SUV) + trafic + piétons PNJ
  const sharedVehicles = createSharedVehicleAssets();
  const vehicles: SportsCarRig[] = [];
  const beaconMarkers: THREE.Mesh[] = [];
  const ringGeo = new THREE.RingGeometry(2.7, 2.95, 36);
  track(ringGeo);

  for (const vDef of vehiclesDefs) {
    const built = buildRefinedVehicleMesh(
      sharedVehicles,
      vDef.id === 'car-port' ? 'suv' : vDef.id === 'car-plaisirs' ? 'sedan' : 'coupe',
      vDef.bodyColor,
      vDef.accentColor,
      true,
      enableShadows,
      track,
    );
    built.group.name = `vehicle_${vDef.id}`;
    built.group.position.set(vDef.x, 0.08, vDef.z);
    built.group.rotation.y = vDef.yaw;
    group.add(built.group);

    const blockVisuals = [...built.group.children];
    const modelId = DRIVABLE_VEHICLE_MODEL_MAP[vDef.id] ?? 'mclaren';

    vehicles.push({
      def: vDef,
      modelId,
      group: built.group,
      blockVisuals,
      wheelMeshes: built.wheelMeshes,
      frontPivots: built.frontPivots,
      glbWheelNodes: [],
      wheelRadius: 0.38,
      headlightMats: [built.headlightMat],
      taillightMat: built.taillightMat,
      x: vDef.x,
      z: vDef.z,
      yaw: vDef.yaw,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
    });

    const rMat = new THREE.MeshBasicMaterial({
      color: vDef.accentColor,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    track(rMat);
    const beacon = new THREE.Mesh(ringGeo, rMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.set(vDef.x, 0.145, vDef.z);
    group.add(beacon);
    beaconMarkers.push(beacon);
  }

  // Trafic varié sur les voies (12 véhicules : coupés, berlines, SUV)
  const traffic = buildCityTraffic(sharedVehicles, track);
  group.add(traffic.group);

  // Arbres urbains feuillus réalistes à couronne multi-touffes (InstancedMesh)
  const cityTreePositions: Array<{ x: number; z: number; scale: number }> = [];
  for (let z = -152; z <= 32; z += 28) {
    // Éviter strictement les intersections E-O (z = 0, -64)
    if (Math.abs(z) < 13 || Math.abs(z + 64) < 13) continue;
    cityTreePositions.push({ x: -12.4, z, scale: 0.88 + ((Math.abs(z) * 3) % 5) * 0.05 });
    cityTreePositions.push({ x: 12.4, z, scale: 0.92 + ((Math.abs(z) * 5) % 5) * 0.05 });
  }
  const treeTrunkGeo = new THREE.CylinderGeometry(0.11, 0.19, 3.0, 7);
  treeTrunkGeo.translate(0, 1.5, 0);
  const treeClusterGeo = new THREE.DodecahedronGeometry(1.05, 1);
  const treePitGeo = new THREE.BoxGeometry(1.5, 0.16, 1.5);
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#4c382d', roughness: 0.92 });
  const treeCrownMat = new THREE.MeshStandardMaterial({ color: '#8fa98b', roughness: 0.94 });
  const treePitMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.9 });
  [treeTrunkGeo, treeClusterGeo, treePitGeo, treeTrunkMat, treeCrownMat, treePitMat].forEach(track);

  const clusterOffsets = [
    { ox: 0.0, oy: 3.45, oz: 0.0, sx: 1.15, sy: 0.85, sz: 1.1 },
    { ox: 0.72, oy: 2.95, oz: 0.42, sx: 0.82, sy: 0.68, sz: 0.84 },
    { ox: -0.68, oy: 3.02, oz: 0.36, sx: 0.85, sy: 0.65, sz: 0.8 },
    { ox: 0.12, oy: 3.05, oz: -0.68, sx: 0.88, sy: 0.68, sz: 0.78 },
  ];
  const tTrunks = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, cityTreePositions.length);
  const tPits = new THREE.InstancedMesh(treePitGeo, treePitMat, cityTreePositions.length);
  const tCrowns = new THREE.InstancedMesh(
    treeClusterGeo,
    treeCrownMat,
    cityTreePositions.length * clusterOffsets.length,
  );
  let crownIdx = 0;
  cityTreePositions.forEach((tp, idx) => {
    const yaw = idx * 1.37;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    dummy.position.set(tp.x, 0.08, tp.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    tTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tp.x, 0.08, tp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    tPits.setMatrixAt(idx, dummy.matrix);

    clusterOffsets.forEach((co, ci) => {
      const rx = co.ox * cosY - co.oz * sinY;
      const rz = co.ox * sinY + co.oz * cosY;
      dummy.position.set(tp.x + rx * tp.scale, co.oy * tp.scale, tp.z + rz * tp.scale);
      dummy.rotation.set(ci * 0.4, yaw + ci * 0.8, 0);
      dummy.scale.set(co.sx * tp.scale, co.sy * tp.scale, co.sz * tp.scale);
      dummy.updateMatrix();
      tCrowns.setMatrixAt(crownIdx, dummy.matrix);
      cTmp.setHSL(0.32 + ((idx + ci) % 4) * 0.02, 0.44, 0.09 + (ci === 0 ? 0.035 : 0.005) + ((idx + ci) % 3) * 0.015);
      tCrowns.setColorAt(crownIdx, cTmp);
      crownIdx++;
    });
  });
  tTrunks.instanceMatrix.needsUpdate = true;
  tPits.instanceMatrix.needsUpdate = true;
  tCrowns.instanceMatrix.needsUpdate = true;
  if (tCrowns.instanceColor) tCrowns.instanceColor.needsUpdate = true;
  tTrunks.computeBoundingSphere();
  tPits.computeBoundingSphere();
  tCrowns.computeBoundingSphere();
  group.add(tPits, tTrunks, tCrowns);

  // Piétons vivants (PNJ) sur les trottoirs
  const pedestrians = buildCityPedestrians();
  group.add(pedestrians.group);

  return {
    group,
    oceanMat,
    oceanTex,
    ferrisWheelRotor,
    vehicles,
    beaconMarkers,
    trafficCars: traffic.cars,
    pedestrians,
    proceduralPalmsGroup,
    proceduralPolesGroup,
    dispose: () => {
      pedestrians.dispose();
      sharedVehicles.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
