import * as THREE from 'three';
import type { VehicleGlbId } from './vehicleGlbLibrary';

export type VehicleArchetype = 'coupe' | 'sedan' | 'suv';

export interface RefinedVehicleParts {
  group: THREE.Group;
  wheelMeshes: THREE.Mesh[];
  frontPivots: THREE.Group[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
}

export interface SharedVehicleAssets {
  darkTrimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  underglowMatBase: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
  tireGeo: THREE.CylinderGeometry;
  rimHubGeo: THREE.CylinderGeometry;
  spokeGeo: THREE.BoxGeometry;
  archGeo: THREE.TorusGeometry;
  mirrorGeo: THREE.BoxGeometry;
  exhaustGeo: THREE.CylinderGeometry;
  bodyGeos: Record<VehicleArchetype, THREE.ExtrudeGeometry>;
  glassGeos: Record<VehicleArchetype, THREE.ExtrudeGeometry>;
  dispose: () => void;
}

function makeBodyExtrude(archetype: VehicleArchetype): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  if (archetype === 'suv') {
    s.moveTo(-2.22, 0.36);
    s.lineTo(-2.28, 0.86);
    s.quadraticCurveTo(-2.14, 1.06, -1.62, 1.08);
    s.lineTo(1.94, 1.1);
    s.quadraticCurveTo(2.22, 1.08, 2.26, 0.84);
    s.lineTo(2.26, 0.36);
  } else if (archetype === 'sedan') {
    s.moveTo(-2.24, 0.3);
    s.lineTo(-2.28, 0.64);
    s.quadraticCurveTo(-2.1, 0.88, -1.48, 0.92);
    s.lineTo(1.86, 0.95);
    s.quadraticCurveTo(2.2, 0.92, 2.26, 0.72);
    s.lineTo(2.26, 0.3);
  } else {
    // Coupe GT basse et sculptée
    s.moveTo(-2.24, 0.28);
    s.lineTo(-2.3, 0.56);
    s.quadraticCurveTo(-2.14, 0.82, -1.5, 0.88);
    s.lineTo(1.78, 0.92);
    s.quadraticCurveTo(2.18, 0.9, 2.28, 0.72);
    s.lineTo(2.28, 0.28);
  }
  s.closePath();

  const width = archetype === 'suv' ? 1.94 : 1.84;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function makeGlassExtrude(archetype: VehicleArchetype): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  if (archetype === 'suv') {
    s.moveTo(-1.12, 1.09);
    s.lineTo(-0.56, 1.66);
    s.lineTo(1.56, 1.66);
    s.quadraticCurveTo(1.86, 1.56, 1.94, 1.1);
  } else if (archetype === 'sedan') {
    s.moveTo(-1.08, 0.93);
    s.quadraticCurveTo(-0.62, 1.44, -0.1, 1.48);
    s.lineTo(0.88, 1.46);
    s.quadraticCurveTo(1.38, 1.32, 1.68, 0.96);
  } else {
    // Fastback incliné coupé GT
    s.moveTo(-1.04, 0.91);
    s.quadraticCurveTo(-0.54, 1.38, -0.02, 1.43);
    s.lineTo(0.7, 1.4);
    s.quadraticCurveTo(1.32, 1.24, 1.72, 0.93);
  }
  s.closePath();

  const width = archetype === 'suv' ? 1.74 : 1.64;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function createSharedVehicleAssets(): SharedVehicleAssets {
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#11131a',
    metalness: 0.42,
    roughness: 0.52,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.96,
    roughness: 0.14,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0a1220',
    metalness: 0.88,
    roughness: 0.1,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#101216',
    metalness: 0.05,
    roughness: 0.88,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: new THREE.Color('#e0f2fe'),
    emissiveIntensity: 2.3,
    roughness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#ff1f6d',
    emissive: new THREE.Color('#e11d48'),
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const underglowMatBase = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fef3c7',
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  });

  const tireGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimHubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.295, 12);
  rimHubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.31, 0.44, 0.048);
  const archGeo = new THREE.TorusGeometry(0.45, 0.055, 6, 14, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.11, 0.16);
  const exhaustGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10);
  exhaustGeo.rotateX(Math.PI / 2);

  const bodyGeos: Record<VehicleArchetype, THREE.ExtrudeGeometry> = {
    coupe: makeBodyExtrude('coupe'),
    sedan: makeBodyExtrude('sedan'),
    suv: makeBodyExtrude('suv'),
  };
  const glassGeos: Record<VehicleArchetype, THREE.ExtrudeGeometry> = {
    coupe: makeGlassExtrude('coupe'),
    sedan: makeGlassExtrude('sedan'),
    suv: makeGlassExtrude('suv'),
  };

  return {
    darkTrimMat,
    chromeMat,
    glassMat,
    tireMat,
    headlightMat,
    taillightMat,
    underglowMatBase,
    beamMat,
    tireGeo,
    rimHubGeo,
    spokeGeo,
    archGeo,
    mirrorGeo,
    exhaustGeo,
    bodyGeos,
    glassGeos,
    dispose: () => {
      [
        darkTrimMat,
        chromeMat,
        glassMat,
        tireMat,
        headlightMat,
        taillightMat,
        underglowMatBase,
        beamMat,
      ].forEach((m) => m.dispose());
      [tireGeo, rimHubGeo, spokeGeo, archGeo, mirrorGeo, exhaustGeo].forEach((g) => g.dispose());
      Object.values(bodyGeos).forEach((g) => g.dispose());
      Object.values(glassGeos).forEach((g) => g.dispose());
    },
  };
}

/**
 * Construit un véhicule urbain crédible partageant les géométries/matériaux du pool
 * (carrosserie profilée, capot, verrière teintée inclinée, passages de roues, jantes, phares/feux LED).
 */
export function buildRefinedVehicleMesh(
  shared: SharedVehicleAssets,
  archetype: VehicleArchetype,
  bodyColor: string,
  accentColor: string,
  isHero: boolean,
  enableShadows: boolean,
  trackDisposable: (m: THREE.Material | THREE.BufferGeometry) => void,
): RefinedVehicleParts {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: 0.72,
    roughness: 0.24,
  });
  trackDisposable(bodyMat);

  const bodyMesh = new THREE.Mesh(shared.bodyGeos[archetype], bodyMat);
  bodyMesh.castShadow = enableShadows && isHero;
  bodyMesh.receiveShadow = enableShadows;
  group.add(bodyMesh);

  const glassMesh = new THREE.Mesh(shared.glassGeos[archetype], shared.glassMat);
  group.add(glassMesh);

  // Pavillon couleur carrosserie
  const roofW = archetype === 'suv' ? 1.58 : 1.44;
  const roofL = archetype === 'suv' ? 2.1 : archetype === 'sedan' ? 1.1 : 0.88;
  const roofY = archetype === 'suv' ? 1.7 : archetype === 'sedan' ? 1.5 : 1.44;
  const roofZ = archetype === 'suv' ? 0.5 : 0.28;
  const roofGeo = new THREE.BoxGeometry(roofW, 0.06, roofL);
  const roof = new THREE.Mesh(roofGeo, bodyMat);
  roof.position.set(0, roofY, roofZ);
  group.add(roof);
  trackDisposable(roofGeo);

  // Bas de caisse / lame avant sombre
  const splitterGeo = new THREE.BoxGeometry(archetype === 'suv' ? 2.14 : 2.06, 0.12, 4.66);
  const splitter = new THREE.Mesh(splitterGeo, shared.darkTrimMat);
  splitter.position.set(0, archetype === 'suv' ? 0.34 : 0.27, 0);
  group.add(splitter);
  trackDisposable(splitterGeo);

  // Rétroviseurs latéraux
  const sideX = archetype === 'suv' ? 1.1 : 1.06;
  [-sideX, sideX].forEach((mx) => {
    const m = new THREE.Mesh(shared.mirrorGeo, bodyMat);
    m.position.set(mx, archetype === 'suv' ? 1.18 : 1.03, -0.6);
    group.add(m);
  });

  // Aileron GT sur les coupés héroïques
  if (archetype === 'coupe' && isHero) {
    const wingGeo = new THREE.BoxGeometry(2.02, 0.06, 0.32);
    const wing = new THREE.Mesh(wingGeo, shared.darkTrimMat);
    wing.position.set(0, 1.32, 2.08);
    group.add(wing);
    trackDisposable(wingGeo);

    const strutGeo = new THREE.BoxGeometry(0.08, 0.34, 0.18);
    trackDisposable(strutGeo);
    [-0.58, 0.58].forEach((sx) => {
      const strut = new THREE.Mesh(strutGeo, shared.darkTrimMat);
      strut.position.set(sx, 1.12, 2.06);
      group.add(strut);
    });
  }

  // Rails de toit sur SUV
  if (archetype === 'suv') {
    const railGeo = new THREE.BoxGeometry(0.08, 0.08, 2.05);
    trackDisposable(railGeo);
    [-0.64, 0.64].forEach((rx) => {
      const rail = new THREE.Mesh(railGeo, shared.chromeMat);
      rail.position.set(rx, 1.76, 0.52);
      group.add(rail);
    });
  }

  // Double échappement + diffuseur arrière
  const diffGeo = new THREE.BoxGeometry(1.88, 0.22, 0.14);
  const diff = new THREE.Mesh(diffGeo, shared.darkTrimMat);
  diff.position.set(0, archetype === 'suv' ? 0.42 : 0.36, 2.31);
  group.add(diff);
  trackDisposable(diffGeo);

  [-0.55, 0.55].forEach((ex) => {
    const pipe = new THREE.Mesh(shared.exhaustGeo, shared.chromeMat);
    pipe.position.set(ex, archetype === 'suv' ? 0.42 : 0.36, 2.36);
    group.add(pipe);
  });

  // Calandre sombre avant
  const grilleGeo = new THREE.BoxGeometry(1.16, 0.22, 0.08);
  const grille = new THREE.Mesh(grilleGeo, shared.darkTrimMat);
  grille.position.set(0, archetype === 'suv' ? 0.66 : 0.52, -2.35);
  group.add(grille);
  trackDisposable(grilleGeo);

  // Phares avant LED + faisceau doux
  const hlGeo = new THREE.BoxGeometry(0.46, 0.11, 0.09);
  const beamGeo = new THREE.PlaneGeometry(1.05, isHero ? 7.2 : 5.2);
  trackDisposable(hlGeo);
  trackDisposable(beamGeo);
  [-0.68, 0.68].forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, shared.headlightMat);
    hl.position.set(hx, archetype === 'suv' ? 0.88 : 0.66, -2.34);
    group.add(hl);

    const beam = new THREE.Mesh(beamGeo, shared.beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(hx, 0.11, isHero ? -6.0 : -4.95);
    group.add(beam);
  });

  // Bandeau LED arrière dans logement sombre
  const tailHousingGeo = new THREE.BoxGeometry(1.94, 0.18, 0.08);
  const tailHousing = new THREE.Mesh(tailHousingGeo, shared.darkTrimMat);
  tailHousing.position.set(0, archetype === 'suv' ? 0.94 : 0.78, 2.33);
  group.add(tailHousing);
  trackDisposable(tailHousingGeo);

  const tailGeo = new THREE.BoxGeometry(1.86, 0.085, 0.08);
  const tail = new THREE.Mesh(tailGeo, shared.taillightMat);
  tail.position.set(0, archetype === 'suv' ? 0.94 : 0.78, 2.36);
  group.add(tail);
  trackDisposable(tailGeo);

  // Néon bas de caisse discret uniquement pour les voitures interactives héroïques
  if (isHero) {
    const glowMat = shared.underglowMatBase.clone();
    glowMat.color.set(accentColor);
    trackDisposable(glowMat);
    const glowGeo = new THREE.PlaneGeometry(2.26, 4.5);
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.095;
    group.add(glow);
    trackDisposable(glowGeo);
  }

  // Passages de roues sculptés + 4 roues sport à jantes
  const wx = archetype === 'suv' ? 1.08 : 1.03;
  const wy = archetype === 'suv' ? 0.43 : 0.39;
  const wheelPositions = [
    { x: -wx, z: -1.36, front: true },
    { x: wx, z: -1.36, front: true },
    { x: -wx, z: 1.38, front: false },
    { x: wx, z: 1.38, front: false },
  ];

  const wheelMeshes: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];

  for (const wp of wheelPositions) {
    const arch = new THREE.Mesh(shared.archGeo, shared.darkTrimMat);
    arch.position.set(wp.x * 0.95, wy, wp.z);
    group.add(arch);

    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wy, wp.z);

    const tire = new THREE.Mesh(shared.tireGeo, shared.tireMat);
    const hub = new THREE.Mesh(shared.rimHubGeo, shared.chromeMat);
    tire.add(hub);
    for (let s = 0; s < 3; s++) {
      const sp = new THREE.Mesh(shared.spokeGeo, shared.chromeMat);
      sp.rotation.x = (s * Math.PI) / 3;
      tire.add(sp);
    }
    pivot.add(tire);
    group.add(pivot);
    wheelMeshes.push(tire);
    if (wp.front) frontPivots.push(pivot);
  }

  return {
    group,
    wheelMeshes,
    frontPivots,
    headlightMat: shared.headlightMat,
    taillightMat: shared.taillightMat,
  };
}

export interface TrafficCarAgent {
  modelId: VehicleGlbId;
  group: THREE.Group;
  blockVisuals: THREE.Object3D[];
  wheelMeshes: THREE.Mesh[];
  wheelSpinNodes: THREE.Object3D[];
  wheelRadius: number;
  axis: 'x' | 'z';
  laneCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  dir: 1 | -1;
  baseSpeed: number;
  currentSpeed: number;
  wheelSpin: number;
}

/**
 * Crée un trafic urbain varié (voitures, camions, moto) circulant sur des voies dédiées
 * hors de la zone de spawn joueur, dont les visuels procéduraux sont remplacés par les
 * véritables modèles GLB du dépôt GitHub VICE-CITY-MODEL.
 */
export function buildCityTraffic(
  shared: SharedVehicleAssets,
  trackDisposable: (m: THREE.Material | THREE.BufferGeometry) => void,
): { group: THREE.Group; cars: TrafficCarAgent[] } {
  const group = new THREE.Group();
  group.name = 'vice_city_traffic';

  const specs: Array<{
    axis: 'x' | 'z';
    laneCoord: number;
    pos: number;
    minPos: number;
    maxPos: number;
    dir: 1 | -1;
    speed: number;
    archetype: VehicleArchetype;
    color: string;
    modelId: VehicleGlbId;
  }> = [
    // Avenue E-O principale (z = 0, bien devant le spawn joueur z = 22) : Tesla, Camion, Lotus, Moto
    { axis: 'x', laneCoord: -3.2, pos: -120, minPos: -186, maxPos: 186, dir: 1, speed: 12.5, archetype: 'sedan', color: '#cbd5e1', modelId: 'tesla' },
    { axis: 'x', laneCoord: -3.2, pos: 40, minPos: -186, maxPos: 186, dir: 1, speed: 11.2, archetype: 'suv', color: '#dc2626', modelId: 'truck' },
    { axis: 'x', laneCoord: 3.2, pos: 140, minPos: -186, maxPos: 186, dir: -1, speed: 13.0, archetype: 'coupe', color: '#ef4444', modelId: 'lotus' },
    { axis: 'x', laneCoord: 3.2, pos: -45, minPos: -186, maxPos: 186, dir: -1, speed: 14.5, archetype: 'coupe', color: '#f8fafc', modelId: 'moto' },
    // Avenue Nord (z = -64)
    { axis: 'x', laneCoord: -67.2, pos: -150, minPos: -186, maxPos: 186, dir: 1, speed: 10.8, archetype: 'suv', color: '#334155', modelId: 'truck' },
    { axis: 'x', laneCoord: -60.8, pos: 110, minPos: -186, maxPos: 186, dir: -1, speed: 14.2, archetype: 'coupe', color: '#f59e0b', modelId: 'mclaren' },
    // Avenue Sud île (z = 112)
    { axis: 'x', laneCoord: 108.8, pos: -80, minPos: -182, maxPos: 182, dir: 1, speed: 12.0, archetype: 'sedan', color: '#0ea5e9', modelId: 'tesla' },
    { axis: 'x', laneCoord: 115.2, pos: 120, minPos: -182, maxPos: 182, dir: -1, speed: 12.8, archetype: 'coupe', color: '#e2e8f0', modelId: 'lotus' },
    // Avenue Ouest (x = -110)
    { axis: 'z', laneCoord: -113.2, pos: -140, minPos: -186, maxPos: 46, dir: 1, speed: 12.2, archetype: 'sedan', color: '#475569', modelId: 'tesla' },
    { axis: 'z', laneCoord: -106.8, pos: -20, minPos: -186, maxPos: 46, dir: -1, speed: 11.4, archetype: 'suv', color: '#dc2626', modelId: 'truck' },
    // Avenue Est (x = 110)
    { axis: 'z', laneCoord: 106.8, pos: -120, minPos: -186, maxPos: 46, dir: 1, speed: 13.4, archetype: 'sedan', color: '#0f172a', modelId: 'tesla' },
    { axis: 'z', laneCoord: 113.2, pos: 10, minPos: -186, maxPos: 46, dir: -1, speed: 11.6, archetype: 'sedan', color: '#94a3b8', modelId: 'tesla' },
  ];

  const cars: TrafficCarAgent[] = specs.map((sp) => {
    const built = buildRefinedVehicleMesh(
      shared,
      sp.archetype,
      sp.color,
      '#38bdf8',
      false,
      false,
      trackDisposable,
    );
    const yaw =
      sp.axis === 'z'
        ? sp.dir === 1
          ? Math.PI // se déplace vers +Z (nez -Z tourné à 180°)
          : 0 // se déplace vers -Z
        : sp.dir === 1
          ? -Math.PI / 2 // +X
          : Math.PI / 2; // -X

    built.group.rotation.y = yaw;
    built.group.position.set(
      sp.axis === 'x' ? sp.pos : sp.laneCoord,
      0.08,
      sp.axis === 'z' ? sp.pos : sp.laneCoord,
    );
    const blockVisuals = [...built.group.children];
    group.add(built.group);

    return {
      modelId: sp.modelId,
      group: built.group,
      blockVisuals,
      wheelMeshes: built.wheelMeshes,
      wheelSpinNodes: [],
      wheelRadius: 0.39,
      axis: sp.axis,
      laneCoord: sp.laneCoord,
      pos: sp.pos,
      minPos: sp.minPos,
      maxPos: sp.maxPos,
      dir: sp.dir,
      baseSpeed: sp.speed,
      currentSpeed: sp.speed,
      wheelSpin: 0,
    };
  });

  return { group, cars };
}

export function updateCityTraffic(
  cars: readonly TrafficCarAgent[],
  dt: number,
  playerX: number,
  playerZ: number,
): void {
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const cx = c.axis === 'x' ? c.pos : c.laneCoord;
    const cz = c.axis === 'z' ? c.pos : c.laneCoord;

    // Ralentissement automatique si le joueur se trouve juste devant sur la voie
    const dx = playerX - cx;
    const dz = playerZ - cz;
    const ahead = c.axis === 'x' ? dx * c.dir : dz * c.dir;
    const lateral = Math.abs(c.axis === 'x' ? dz : dx);
    const blockedByPlayer = ahead > 0 && ahead < 10.5 && lateral < 2.8;
    const targetSpeed = blockedByPlayer ? 0 : c.baseSpeed;
    c.currentSpeed += (targetSpeed - c.currentSpeed) * Math.min(1, dt * 4.5);

    c.pos += c.dir * c.currentSpeed * dt;
    if (c.dir === 1 && c.pos > c.maxPos) c.pos = c.minPos;
    if (c.dir === -1 && c.pos < c.minPos) c.pos = c.maxPos;

    const distSq = dx * dx + dz * dz;
    const isVisible = distSq <= 175 * 175;
    if (c.group.visible !== isVisible) {
      c.group.visible = isVisible;
    }

    c.group.position.x = c.axis === 'x' ? c.pos : c.laneCoord;
    c.group.position.z = c.axis === 'z' ? c.pos : c.laneCoord;

    c.wheelSpin -= (c.currentSpeed * dt) / Math.max(0.18, c.wheelRadius);
    if (!isVisible) continue;
    if (c.wheelSpinNodes.length > 0) {
      for (let w = 0; w < c.wheelSpinNodes.length; w++) {
        c.wheelSpinNodes[w].rotation.x = c.wheelSpin;
      }
    } else {
      for (let w = 0; w < c.wheelMeshes.length; w++) {
        c.wheelMeshes[w].rotation.x = c.wheelSpin;
      }
    }
  }
}
