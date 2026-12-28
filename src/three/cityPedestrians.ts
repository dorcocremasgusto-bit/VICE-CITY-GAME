import * as THREE from 'three';

export interface PedestrianAgent {
  axis: 'x' | 'z';
  laneCoord: number;
  pos: number;
  minPos: number;
  maxPos: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  scale: number;
  turnPause: number;
}

export interface BuiltPedestrianSystem {
  group: THREE.Group;
  agents: PedestrianAgent[];
  update: (dt: number) => void;
  dispose: () => void;
}

// Helpers réutilisés (zéro GC par frame)
const _dummy = new THREE.Object3D();

/**
 * Peuple les trottoirs de silhouettes humaines animées (PNJ) utilisant InstancedMesh
 * pour maintenir une fluidité exemplaire sur tablette et mobile.
 * Les piétons restent strictement sur les trottoirs sans jamais bloquer la chaussée.
 */
export function buildCityPedestrians(): BuiltPedestrianSystem {
  const group = new THREE.Group();
  group.name = 'vice_city_pedestrians';

  const agents: PedestrianAgent[] = [];
  const outfitPalette = [
    '#e2e8f0',
    '#1e293b',
    '#3b82f6',
    '#f472b6',
    '#f59e0b',
    '#10b981',
    '#6366f1',
    '#ef4444',
    '#f1f5f9',
    '#475569',
  ];
  const pantsPalette = ['#1e293b', '#334155', '#1d4ed8', '#3f3f46', '#78716c', '#0f172a'];
  const skinPalette = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3820', '#ffdbac'];

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Trottoirs Nord-Sud segmentés par pâté de maisons (aucun piéton ne traverse une intersection)
  const nsSidewalks = [
    // Avenue centrale (x = 0, ±8.3)
    { x: -8.3, minZ: 10.5, maxZ: 36 },
    { x: 8.3, minZ: 10.5, maxZ: 36 },
    { x: -8.3, minZ: -52, maxZ: -10.5 },
    { x: 8.3, minZ: -52, maxZ: -10.5 },
    { x: -8.3, minZ: -168, maxZ: -74 },
    { x: 8.3, minZ: -168, maxZ: -74 },
    // Avenues Ouest & Est (x = ±110, ±7.8)
    { x: -117.8, minZ: -52, maxZ: -10.5 },
    { x: -102.2, minZ: 10.5, maxZ: 36 },
    { x: 102.2, minZ: -52, maxZ: -10.5 },
    { x: 117.8, minZ: 10.5, maxZ: 36 },
  ];
  for (const sw of nsSidewalks) {
    const span = sw.maxZ - sw.minZ;
    const count = Math.abs(sw.x) < 12 ? (span > 50 ? 4 : 3) : 2;
    for (let i = 0; i < count; i++) {
      agents.push({
        axis: 'z',
        laneCoord: sw.x + (rand() - 0.5) * 0.55,
        pos: sw.minZ + ((i + 0.25 + rand() * 0.5) / count) * span,
        minPos: sw.minZ,
        maxPos: sw.maxZ,
        dir: rand() > 0.5 ? 1 : -1,
        speed: 1.15 + rand() * 0.65,
        phase: rand() * Math.PI * 2,
        scale: 0.94 + rand() * 0.12,
        turnPause: 0,
      });
    }
  }

  // Trottoirs Est-Ouest segmentés strictement entre les carrefours
  const ewSidewalks = [
    { z: -8.3, minX: -98, maxX: -11 },
    { z: -8.3, minX: 11, maxX: 98 },
    { z: 8.3, minX: -98, maxX: -11 },
    { z: 8.3, minX: 11, maxX: 98 },
    { z: 119.4, minX: -98, maxX: -11 },
    { z: 119.4, minX: 11, maxX: 98 },
  ];
  for (const sw of ewSidewalks) {
    const span = sw.maxX - sw.minX;
    for (let i = 0; i < 3; i++) {
      agents.push({
        axis: 'x',
        laneCoord: sw.z + (rand() - 0.5) * 0.45,
        pos: sw.minX + ((i + 0.25 + rand() * 0.5) / 3) * span,
        minPos: sw.minX,
        maxPos: sw.maxX,
        dir: rand() > 0.5 ? 1 : -1,
        speed: 1.1 + rand() * 0.6,
        phase: rand() * Math.PI * 2,
        scale: 0.94 + rand() * 0.12,
        turnPause: 0,
      });
    }
  }

  const total = agents.length;

  // Géométries affinées et partagées (silhouettes humaines plus élancées, zéro bloc grossier)
  const headGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const torsoGeo = new THREE.CylinderGeometry(0.185, 0.145, 0.54, 8);
  torsoGeo.scale(1.0, 1.0, 0.65);
  const legGeo = new THREE.CylinderGeometry(0.056, 0.044, 0.74, 7);
  legGeo.translate(0, -0.37, 0);
  const armGeo = new THREE.CylinderGeometry(0.042, 0.034, 0.52, 6);
  armGeo.translate(0, -0.26, 0);

  const headMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 });
  const torsoMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });

  const heads = new THREE.InstancedMesh(headGeo, headMat, total);
  const torsos = new THREE.InstancedMesh(torsoGeo, torsoMat, total);
  const leftLegs = new THREE.InstancedMesh(legGeo, legMat, total);
  const rightLegs = new THREE.InstancedMesh(legGeo, legMat, total);
  const leftArms = new THREE.InstancedMesh(armGeo, torsoMat, total);
  const rightArms = new THREE.InstancedMesh(armGeo, torsoMat, total);

  const cTmp = new THREE.Color();
  for (let i = 0; i < total; i++) {
    cTmp.set(skinPalette[i % skinPalette.length]);
    heads.setColorAt(i, cTmp);
    cTmp.set(outfitPalette[(i * 3) % outfitPalette.length]);
    torsos.setColorAt(i, cTmp);
    leftArms.setColorAt(i, cTmp);
    rightArms.setColorAt(i, cTmp);
    cTmp.set(pantsPalette[(i * 2) % pantsPalette.length]);
    leftLegs.setColorAt(i, cTmp);
    rightLegs.setColorAt(i, cTmp);
  }

  [heads, torsos, leftLegs, rightLegs, leftArms, rightArms].forEach((inst) => {
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    group.add(inst);
  });

  const sidewalkBaseY = 0.16;

  const update = (dt: number) => {
    for (let i = 0; i < total; i++) {
      const a = agents[i];
      if (a.turnPause > 0) {
        a.turnPause -= dt;
      } else {
        a.pos += a.dir * a.speed * dt;
        if (a.pos >= a.maxPos) {
          a.pos = a.maxPos;
          a.dir = -1;
          a.turnPause = 0.4;
        } else if (a.pos <= a.minPos) {
          a.pos = a.minPos;
          a.dir = 1;
          a.turnPause = 0.4;
        }
      }

      a.phase += dt * (a.speed * 4.6);
      const swing = Math.sin(a.phase) * 0.48;
      const bob = Math.abs(Math.cos(a.phase)) * 0.032;

      const x = a.axis === 'x' ? a.pos : a.laneCoord;
      const z = a.axis === 'z' ? a.pos : a.laneCoord;
      const yaw =
        a.axis === 'z'
          ? a.dir === 1
            ? 0
            : Math.PI
          : a.dir === 1
            ? Math.PI / 2
            : -Math.PI / 2;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const sc = a.scale;
      const hipY = sidewalkBaseY + (0.74 + bob) * sc;
      const torsoY = hipY + 0.28 * sc;
      const shoulderY = hipY + 0.5 * sc;
      const headY = hipY + 0.68 * sc;

      // Tête
      _dummy.position.set(x, headY, z);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      heads.setMatrixAt(i, _dummy.matrix);

      // Torse
      _dummy.position.set(x, torsoY, z);
      _dummy.rotation.set(0.03, yaw, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      torsos.setMatrixAt(i, _dummy.matrix);

      // Jambes gauche/droite
      const legOff = 0.095 * sc;
      _dummy.position.set(x - cosY * legOff, hipY, z + sinY * legOff);
      _dummy.rotation.set(swing, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      leftLegs.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(x + cosY * legOff, hipY, z - sinY * legOff);
      _dummy.rotation.set(-swing, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      rightLegs.setMatrixAt(i, _dummy.matrix);

      // Bras gauche/droite en opposition
      const armOff = 0.215 * sc;
      _dummy.position.set(x - cosY * armOff, shoulderY, z + sinY * armOff);
      _dummy.rotation.set(-swing * 0.78, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      leftArms.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(x + cosY * armOff, shoulderY, z - sinY * armOff);
      _dummy.rotation.set(swing * 0.78, yaw, 0, 'YXZ');
      _dummy.updateMatrix();
      rightArms.setMatrixAt(i, _dummy.matrix);
    }

    heads.instanceMatrix.needsUpdate = true;
    torsos.instanceMatrix.needsUpdate = true;
    leftLegs.instanceMatrix.needsUpdate = true;
    rightLegs.instanceMatrix.needsUpdate = true;
    leftArms.instanceMatrix.needsUpdate = true;
    rightArms.instanceMatrix.needsUpdate = true;
  };

  // Initialisation immédiate des matrices à t = 0
  update(0);

  return {
    group,
    agents,
    update,
    dispose: () => {
      [headGeo, torsoGeo, legGeo, armGeo].forEach((g) => g.dispose());
      [headMat, torsoMat, legMat].forEach((m) => m.dispose());
    },
  };
}
