import * as THREE from 'three';
import {
  HEIGHT_LIMITS,
  resolveBodyBuild,
  resolveHairColor,
  resolveSkinTone,
  type CharacterGender,
  type CharacterProfile,
} from '../utils/characterConfig';
import type { StudioTextures } from './proceduralTextures';

export interface AvatarRig {
  root: THREE.Group;
  gender: CharacterGender;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  eyelids: THREE.Mesh[];
  hairGroups: Record<string, THREE.Group>;
  ageDetailGroup: THREE.Group;
  materials: {
    skin: THREE.MeshPhysicalMaterial;
    lips: THREE.MeshStandardMaterial;
    hair: THREE.MeshPhysicalMaterial;
    brows: THREE.MeshStandardMaterial;
    jacket: THREE.MeshPhysicalMaterial;
    innerTop: THREE.MeshStandardMaterial;
    pants: THREE.MeshStandardMaterial;
    boots: THREE.MeshStandardMaterial;
    sole: THREE.MeshStandardMaterial;
    metal: THREE.MeshStandardMaterial;
    belt: THREE.MeshStandardMaterial;
    eyeWhite: THREE.MeshStandardMaterial;
    iris: THREE.MeshStandardMaterial;
    pupil: THREE.MeshStandardMaterial;
    catchlight: THREE.MeshBasicMaterial;
  };
  baseHeightCm: number;
  baseHipY: number;
  dispose: () => void;
}

const _colorTemp = new THREE.Color();
const _silverColor = new THREE.Color('#c3c9d4');

function makeLathe(
  radiiY: Array<[number, number]>,
  segments = 28,
  scaleX = 1,
  scaleZ = 1,
): THREE.LatheGeometry {
  const pts = radiiY.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function setShadow(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/**
 * Construit 5 coiffures 3D distinctes par genre positionnées STRICTEMENT
 * au-dessus du front (y >= 0.052 à l'avant) pour laisser les yeux et sourcils 100% visibles.
 */
function buildHairStyles(
  gender: CharacterGender,
  hairMat: THREE.MeshPhysicalMaterial,
): Record<string, THREE.Group> {
  const groups: Record<string, THREE.Group> = {};

  // Calotte crânienne inclinée vers l'arrière pour dégager totalement le front et le regard
  const makeCrown = (radius = 0.106, y = 0.045, tiltBack = -0.28): THREE.Mesh => {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat,
    );
    cap.position.set(0, y, -0.012);
    cap.rotation.x = tiltBack;
    cap.scale.set(0.98, 0.96, 1.09);
    return cap;
  };

  // Volume nuque/arrière du crâne (jamais sur le visage)
  const makeNape = (y = 0.01, sy = 0.92, z = -0.052): THREE.Mesh => {
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 16), hairMat);
    back.position.set(0, y, z);
    back.scale.set(1.02, sy, 0.72);
    return back;
  };

  if (gender === 'male') {
    // 1. quiff — Volume court élégant (dégage le front)
    const quiff = new THREE.Group();
    quiff.add(makeCrown(0.108, 0.046, -0.32));
    quiff.add(makeNape(0.018, 0.88, -0.05));
    const wave = new THREE.Mesh(new THREE.SphereGeometry(0.068, 22, 16), hairMat);
    wave.position.set(0, 0.118, 0.04);
    wave.scale.set(1.18, 0.62, 0.92);
    wave.rotation.x = -0.36;
    quiff.add(wave);
    const sideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.068, 6, 10), hairMat);
    sideL.position.set(0.09, 0.032, -0.025);
    sideL.scale.set(0.65, 1, 1.35);
    const sideR = sideL.clone();
    sideR.position.x = -0.09;
    quiff.add(sideL, sideR);
    groups.quiff = quiff;

    // 2. fade — Dégradé court moderne
    const fade = new THREE.Group();
    fade.add(makeCrown(0.105, 0.048, -0.34));
    const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.032, 22), hairMat);
    topDeck.position.set(0, 0.116, 0.008);
    topDeck.scale.set(1.04, 1, 1.18);
    fade.add(topDeck);
    groups.fade = fade;

    // 3. slick — Coiffé arrière lisse
    const slick = new THREE.Group();
    slick.add(makeCrown(0.107, 0.044, -0.36));
    slick.add(makeNape(0.02, 0.92, -0.056));
    const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.1, 8, 16), hairMat);
    ridge.rotation.x = Math.PI / 2 - 0.22;
    ridge.position.set(0, 0.112, -0.015);
    ridge.scale.set(1.52, 0.58, 1);
    slick.add(ridge);
    groups.slick = slick;

    // 4. curly — Texturé bouclé (strictement au-dessus de la ligne des sourcils y >= 0.085)
    const curly = new THREE.Group();
    curly.add(makeCrown(0.106, 0.048, -0.34));
    curly.add(makeNape(0.028, 0.88, -0.052));
    const offsets: Array<[number, number, number, number]> = [
      [0, 0.132, 0.032, 0.036],
      [-0.044, 0.122, 0.026, 0.033],
      [0.044, 0.122, 0.026, 0.033],
      [-0.068, 0.105, -0.004, 0.032],
      [0.068, 0.105, -0.004, 0.032],
      [0, 0.142, -0.016, 0.038],
      [-0.046, 0.128, -0.044, 0.034],
      [0.046, 0.128, -0.044, 0.034],
      [0, 0.108, -0.072, 0.036],
      [-0.054, 0.072, -0.072, 0.03],
      [0.054, 0.072, -0.072, 0.03],
    ];
    offsets.forEach(([x, y, z, r]) => {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), hairMat);
      curl.position.set(x, y, z);
      curly.add(curl);
    });
    groups.curly = curly;

    // 5. buzz — Rasé très net
    const buzz = new THREE.Group();
    buzz.add(makeCrown(0.102, 0.049, -0.34));
    groups.buzz = buzz;
  } else {
    // 1. undercut — Asymétrique moderne (mèche balayée d'un seul côté, regard 100% dégagé)
    const undercut = new THREE.Group();
    undercut.add(makeCrown(0.103, 0.044, -0.3));
    undercut.add(makeNape(0.005, 1.12, -0.048));
    const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 10, 18), hairMat);
    sideLock.position.set(-0.088, 0.03, 0.004);
    sideLock.rotation.z = 0.22;
    sideLock.scale.set(0.75, 1, 1.25);
    undercut.add(sideLock);
    const crownSweep = new THREE.Mesh(new THREE.SphereGeometry(0.068, 20, 14), hairMat);
    crownSweep.position.set(-0.022, 0.118, 0.028);
    crownSweep.scale.set(1.22, 0.56, 0.92);
    crownSweep.rotation.z = -0.18;
    undercut.add(crownSweep);
    groups.undercut = undercut;

    // 2. bob — Carré court structuré
    const bob = new THREE.Group();
    bob.add(makeCrown(0.105, 0.042, -0.28));
    const bobBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.104, 0.18, 22, 1, false, Math.PI * 0.58, Math.PI * 1.84),
      hairMat,
    );
    bobBack.position.set(0, -0.012, -0.024);
    bobBack.scale.set(1.03, 1, 0.92);
    bob.add(bobBack);
    const bobL = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.138, 8, 12), hairMat);
    bobL.position.set(0.098, -0.014, -0.004);
    bobL.scale.set(0.68, 1, 1.22);
    const bobR = bobL.clone();
    bobR.position.x = -0.098;
    bob.add(bobL, bobR);
    groups.bob = bob;

    // 3. long — Long lisse encadrant délicatement les épaules
    const long = new THREE.Group();
    long.add(makeCrown(0.104, 0.044, -0.28));
    const backFall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.118, 0.34, 22, 1, false, Math.PI * 0.62, Math.PI * 1.76),
      hairMat,
    );
    backFall.position.set(0, -0.11, -0.048);
    backFall.scale.set(1.04, 1, 0.62);
    long.add(backFall);
    const lockL = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.25, 8, 12), hairMat);
    lockL.position.set(0.088, -0.072, -0.008);
    lockL.scale.set(0.62, 1, 1.05);
    lockL.rotation.z = -0.05;
    const lockR = lockL.clone();
    lockR.position.x = -0.088;
    lockR.rotation.z = 0.05;
    long.add(lockL, lockR);
    groups.long = long;

    // 4. ponytail — Queue haute
    const ponytail = new THREE.Group();
    ponytail.add(makeCrown(0.103, 0.044, -0.32));
    ponytail.add(makeNape(0.024, 0.85, -0.056));
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.009, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.7 }),
    );
    band.position.set(0, 0.092, -0.098);
    band.rotation.x = Math.PI / 2 - 0.5;
    ponytail.add(band);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.24, 10, 16), hairMat);
    tail.position.set(0, -0.028, -0.145);
    tail.rotation.x = 0.28;
    tail.scale.set(0.9, 1, 0.86);
    ponytail.add(tail);
    groups.ponytail = ponytail;

    // 5. pixie — Coupe courte effilée
    const pixie = new THREE.Group();
    pixie.add(makeCrown(0.103, 0.044, -0.32));
    pixie.add(makeNape(0.008, 0.86, -0.048));
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.054, 18, 12), hairMat);
    fringe.position.set(0.015, 0.108, 0.038);
    fringe.scale.set(1.24, 0.5, 0.76);
    fringe.rotation.z = -0.18;
    pixie.add(fringe);
    groups.pixie = pixie;
  }

  return groups;
}

export function buildAvatarRig(
  gender: CharacterGender,
  textures: StudioTextures,
): AvatarRig {
  if (gender === 'male') {
    throw new Error('Male avatar must be loaded via loadOfficialMaleGlbRig (official GLB).');
  }
  const isMale = false;
  const root = new THREE.Group();
  root.name = `avatar_${gender}`;

  // Calibrated matte PBR materials so the black leather bomber/biker looks rich & realistic, never silvery!
  const skin = new THREE.MeshPhysicalMaterial({
    color: '#c8956e',
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.85,
    bumpMap: textures.skinBump,
    bumpScale: 0.0014,
  });

  const lips = new THREE.MeshStandardMaterial({
    color: '#9e5d56',
    roughness: 0.54,
    metalness: 0.0,
  });

  const hair = new THREE.MeshPhysicalMaterial({
    color: '#14151a',
    roughness: 0.58,
    metalness: 0.04,
    clearcoat: 0.12,
    clearcoatRoughness: 0.62,
    bumpMap: textures.hairBump,
    bumpScale: 0.006,
  });

  const brows = new THREE.MeshStandardMaterial({
    color: '#1a1b20',
    roughness: 0.82,
    metalness: 0.0,
  });

  const jacket = new THREE.MeshPhysicalMaterial({
    color: isMale ? '#161820' : '#1b1d26',
    roughness: 0.58,
    metalness: 0.06,
    clearcoat: 0.16,
    clearcoatRoughness: 0.58,
    bumpMap: textures.leatherBump,
    bumpScale: 0.008,
  });

  const innerTop = new THREE.MeshStandardMaterial({
    color: isMale ? '#2d323e' : '#232732',
    roughness: 0.94,
    metalness: 0.0,
    bumpMap: textures.fabricBump,
    bumpScale: 0.003,
  });

  const pants = new THREE.MeshStandardMaterial({
    color: isMale ? '#1c202a' : '#141620',
    roughness: 0.92,
    metalness: 0.0,
    bumpMap: textures.fabricBump,
    bumpScale: 0.004,
  });

  const boots = new THREE.MeshStandardMaterial({
    color: '#111216',
    roughness: 0.52,
    metalness: 0.08,
    bumpMap: textures.leatherBump,
    bumpScale: 0.004,
  });

  const sole = new THREE.MeshStandardMaterial({
    color: '#090a0d',
    roughness: 0.88,
    metalness: 0.0,
  });

  const metal = new THREE.MeshStandardMaterial({
    color: '#aeb6c4',
    roughness: 0.28,
    metalness: 0.88,
  });

  const belt = new THREE.MeshStandardMaterial({
    color: '#121318',
    roughness: 0.54,
    metalness: 0.04,
  });

  const eyeWhite = new THREE.MeshStandardMaterial({
    color: '#eef1f6',
    roughness: 0.22,
    metalness: 0.0,
  });

  const iris = new THREE.MeshStandardMaterial({
    color: isMale ? '#3f627e' : '#4a7f8c',
    roughness: 0.22,
    metalness: 0.08,
  });

  const pupil = new THREE.MeshStandardMaterial({
    color: '#090a0c',
    roughness: 0.15,
  });

  const catchlight = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // Skeleton Hierarchy (bottom-center grounded at y = 0)
  const baseHipY = isMale ? 0.95 : 0.93;
  const hips = new THREE.Group();
  hips.position.set(0, baseHipY, 0);
  root.add(hips);

  // Pelvis
  const pelvisGeo = makeLathe(
    isMale
      ? [
          [0.128, -0.09],
          [0.156, -0.02],
          [0.154, 0.06],
          [0.146, 0.095],
        ]
      : [
          [0.118, -0.095],
          [0.146, -0.025],
          [0.138, 0.048],
          [0.122, 0.095],
        ],
    28,
    1.12,
    0.78,
  );
  hips.add(new THREE.Mesh(pelvisGeo, pants));

  // Belt & Metallic Buckle (flush against waist)
  const beltMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(isMale ? 0.156 : 0.132, isMale ? 0.156 : 0.138, 0.036, 28),
    belt,
  );
  beltMesh.scale.set(1.13, 1, 0.8);
  beltMesh.position.y = 0.078;
  hips.add(beltMesh);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.034, 0.012), metal);
  buckle.position.set(0, 0.078, isMale ? 0.125 : 0.109);
  hips.add(buckle);

  // Spine
  const spine = new THREE.Group();
  spine.position.set(0, 0.09, 0);
  hips.add(spine);

  // Inner Tee / Top core cleanly contoured
  const torsoInnerGeo = makeLathe(
    isMale
      ? [
          [0.144, 0],
          [0.144, 0.1],
          [0.162, 0.23],
          [0.172, 0.34],
          [0.166, 0.44],
          [0.088, 0.48],
        ]
      : [
          [0.122, 0],
          [0.114, 0.09],
          [0.136, 0.22],
          [0.15, 0.34],
          [0.142, 0.43],
          [0.074, 0.46],
        ],
    28,
    1.12,
    0.76,
  );
  spine.add(new THREE.Mesh(torsoInnerGeo, innerTop));

  // Chest bone pivoted at upper torso
  const chest = new THREE.Group();
  chest.position.set(0, isMale ? 0.22 : 0.21, 0);
  spine.add(chest);

  // Contoured OPEN leather jacket shell (wraps back & sides cleanly, revealing inner tee in front — NO protruding slab!)
  const jacketWrapGeo = new THREE.CylinderGeometry(
    isMale ? 0.184 : 0.156,
    isMale ? 0.156 : 0.134,
    isMale ? 0.42 : 0.32,
    30,
    6,
    false,
    0.34,
    Math.PI * 2 - 0.68,
  );
  // Subtle chest-to-waist sculpting on the open jacket cylinder
  const jPos = jacketWrapGeo.attributes.position;
  for (let i = 0; i < jPos.count; i++) {
    const y = jPos.getY(i);
    const halfH = isMale ? 0.21 : 0.16;
    const t = (y + halfH) / (halfH * 2); // 0 bottom, 1 top
    const swell = isMale
      ? 1 + 0.08 * Math.sin(t * Math.PI * 0.9)
      : 1 + 0.12 * Math.sin(t * Math.PI * 0.88);
    jPos.setX(i, jPos.getX(i) * swell);
    jPos.setZ(i, jPos.getZ(i) * swell);
  }
  jacketWrapGeo.computeVertexNormals();
  const jacketMesh = new THREE.Mesh(jacketWrapGeo, jacket);
  jacketMesh.scale.set(1.13, 1, 0.78);
  jacketMesh.position.y = isMale ? 0.025 : 0.07;
  chest.add(jacketMesh);

  // Ribbed shoulder yoke cap sealing the top of the open jacket smoothly
  const yokeGeo = new THREE.SphereGeometry(
    isMale ? 0.195 : 0.162,
    26,
    14,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.42,
  );
  const yoke = new THREE.Mesh(yokeGeo, jacket);
  yoke.scale.set(1.09, 0.48, 0.74);
  yoke.position.set(0, isMale ? 0.185 : 0.17, -0.005);
  chest.add(yoke);

  // Subtle ribbed hem trim at bottom of jacket
  const hem = new THREE.Mesh(
    new THREE.TorusGeometry(isMale ? 0.156 : 0.134, 0.014, 10, 28, Math.PI * 1.56),
    jacket,
  );
  hem.scale.set(1.12, 0.8, 1);
  hem.rotation.x = Math.PI / 2;
  hem.rotation.z = Math.PI * 0.72;
  hem.position.y = isMale ? -0.182 : -0.088;
  chest.add(hem);

  // Sleek metallic vertical zipper edges tracing the open jacket front
  const zipGeo = new THREE.CylinderGeometry(0.0045, 0.0045, isMale ? 0.39 : 0.3, 8);
  const zipL = new THREE.Mesh(zipGeo, metal);
  zipL.position.set(isMale ? 0.062 : 0.052, isMale ? 0.02 : 0.068, isMale ? 0.136 : 0.118);
  zipL.rotation.z = isMale ? -0.04 : -0.06;
  const zipR = zipL.clone();
  zipR.position.x = -zipL.position.x;
  zipR.rotation.z = -zipL.rotation.z;
  chest.add(zipL, zipR);

  // Ribbed Collar / Asymmetric Biker Lapels
  if (isMale) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.017, 10, 24, Math.PI * 1.52),
      jacket,
    );
    collar.position.set(0, 0.258, -0.006);
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = Math.PI * 0.74;
    chest.add(collar);
  } else {
    const lapelGeo = new THREE.BoxGeometry(0.046, 0.1, 0.016);
    const lapelL = new THREE.Mesh(lapelGeo, jacket);
    lapelL.position.set(0.062, 0.18, 0.106);
    lapelL.rotation.set(-0.22, 0.32, -0.44);
    const lapelR = lapelL.clone();
    lapelR.position.x = -0.062;
    lapelR.rotation.set(-0.22, -0.32, 0.44);
    chest.add(lapelL, lapelR);
    const snapGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10);
    const snapL = new THREE.Mesh(snapGeo, metal);
    snapL.rotation.x = Math.PI / 2;
    snapL.position.set(0.074, 0.205, 0.114);
    const snapR = snapL.clone();
    snapR.position.x = -0.074;
    chest.add(snapL, snapR);
  }

  // Neck
  const neck = new THREE.Group();
  neck.position.set(0, isMale ? 0.256 : 0.238, 0);
  chest.add(neck);

  const neckGeo = makeLathe(
    isMale
      ? [
          [0.064, 0],
          [0.056, 0.058],
          [0.058, 0.098],
        ]
      : [
          [0.05, 0],
          [0.043, 0.056],
          [0.046, 0.098],
        ],
    22,
    0.96,
    0.96,
  );
  neck.add(new THREE.Mesh(neckGeo, skin));

  // Head
  const head = new THREE.Group();
  head.position.set(0, isMale ? 0.172 : 0.166, 0.008);
  neck.add(head);

  // Smooth sculpted cranium & defined jaw
  const headGeo = makeLathe(
    isMale
      ? [
          [0.002, -0.104],
          [0.048, -0.09],
          [0.082, -0.052],
          [0.096, -0.004],
          [0.101, 0.044],
          [0.092, 0.092],
          [0.058, 0.122],
          [0.002, 0.132],
        ]
      : [
          [0.002, -0.098],
          [0.039, -0.084],
          [0.07, -0.046],
          [0.088, -0.002],
          [0.095, 0.044],
          [0.086, 0.09],
          [0.054, 0.118],
          [0.002, 0.126],
        ],
    32,
    0.96,
    1.07,
  );
  head.add(new THREE.Mesh(headGeo, skin));

  // Ears
  const earGeo = new THREE.SphereGeometry(0.022, 12, 10);
  const earL = new THREE.Mesh(earGeo, skin);
  earL.position.set(isMale ? 0.093 : 0.086, 0.0, -0.01);
  earL.scale.set(0.42, 1.12, 0.7);
  const earR = earL.clone();
  earR.position.x = -earL.position.x;
  head.add(earL, earR);

  if (!isMale) {
    const studGeo = new THREE.SphereGeometry(0.0065, 10, 8);
    const studL = new THREE.Mesh(studGeo, metal);
    studL.position.set(0.09, -0.022, -0.006);
    const studR = studL.clone();
    studR.position.x = -0.09;
    head.add(studL, studR);
  }

  // Nose bridge + soft tip
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.036, 6, 10), skin);
  nose.position.set(0, -0.004, 0.099);
  nose.rotation.x = 0.22;
  nose.scale.set(isMale ? 1.02 : 0.8, 1, 0.9);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(isMale ? 0.0125 : 0.0105, 12, 10), skin);
  noseTip.position.set(0, -0.024, 0.106);
  noseTip.scale.set(1.22, 0.74, 0.92);
  head.add(nose, noseTip);

  // Expressive Eyes (100% uncovered below hairline)
  const eyelids: THREE.Mesh[] = [];
  [-1, 1].forEach((side) => {
    const ex = side * (isMale ? 0.033 : 0.032);
    const ey = 0.018;
    const ez = 0.086;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 12), eyeWhite);
    sclera.position.set(ex, ey, ez);
    sclera.scale.set(1.18, 0.82, 0.62);
    head.add(sclera);

    const irisMesh = new THREE.Mesh(new THREE.CircleGeometry(0.0082, 18), iris);
    irisMesh.position.set(ex, ey, ez + 0.0098);
    head.add(irisMesh);

    const pupilMesh = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 14), pupil);
    pupilMesh.position.set(ex, ey, ez + 0.0103);
    head.add(pupilMesh);

    const lightDot = new THREE.Mesh(new THREE.CircleGeometry(0.0023, 8), catchlight);
    lightDot.position.set(ex + 0.0026, ey + 0.0028, ez + 0.0108);
    head.add(lightDot);

    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0162, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      skin,
    );
    lid.position.set(ex, ey, ez);
    lid.scale.set(1.2, 0.85, 0.68);
    lid.rotation.x = -Math.PI * 0.6;
    head.add(lid);
    eyelids.push(lid);

    // Sculpted eyebrow
    const brow = new THREE.Mesh(
      new THREE.BoxGeometry(isMale ? 0.035 : 0.033, isMale ? 0.0075 : 0.0052, 0.01),
      brows,
    );
    brow.position.set(ex, ey + 0.021, ez + 0.008);
    brow.rotation.z = side * (isMale ? 0.04 : 0.06);
    head.add(brow);
  });

  // Sculpted Lips
  const upperLip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0056, isMale ? 0.022 : 0.024, 6, 12),
    lips,
  );
  upperLip.position.set(0, -0.048, 0.09);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.scale.set(0.82, 1, 0.72);
  const lowerLip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0064, isMale ? 0.019 : 0.022, 6, 12),
    lips,
  );
  lowerLip.position.set(0, -0.056, 0.088);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.scale.set(0.86, 1, 0.72);
  head.add(upperLip, lowerLip);

  // Subtle age lines (visible >= 38 ans)
  const ageDetailGroup = new THREE.Group();
  const lineMat = new THREE.MeshStandardMaterial({
    color: '#3a2a24',
    roughness: 0.9,
    transparent: true,
    opacity: 0.24,
  });
  [-1, 1].forEach((side) => {
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.028, 0.003), lineMat);
    fold.position.set(side * 0.032, -0.034, 0.088);
    fold.rotation.z = side * 0.24;
    ageDetailGroup.add(fold);
  });
  const foreheadLine = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.0028, 0.0028), lineMat);
  foreheadLine.position.set(0, 0.06, 0.091);
  ageDetailGroup.add(foreheadLine);
  ageDetailGroup.visible = false;
  head.add(ageDetailGroup);

  // 5 distinct sculpted hairstyles per gender
  const hairGroups = buildHairStyles(gender, hair);
  Object.values(hairGroups).forEach((hg) => {
    hg.visible = false;
    head.add(hg);
  });

  // Arms seated smoothly inside shoulder yoke
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isMale ? 0.21 : 0.174), isMale ? 0.178 : 0.168, -0.006);
    shoulder.rotation.z = side * (isMale ? 0.13 : 0.11);
    chest.add(shoulder);

    const deltoid = new THREE.Mesh(
      new THREE.SphereGeometry(isMale ? 0.064 : 0.052, 18, 14),
      jacket,
    );
    deltoid.scale.set(1.04, 1.06, 1.0);
    shoulder.add(deltoid);

    const upperArmGeo = makeLathe(
      isMale
        ? [
            [0.058, 0.01],
            [0.06, -0.09],
            [0.054, -0.2],
            [0.046, -0.275],
          ]
        : [
            [0.047, 0.01],
            [0.047, -0.09],
            [0.042, -0.19],
            [0.036, -0.255],
          ],
      20,
    );
    shoulder.add(new THREE.Mesh(upperArmGeo, jacket));

    const elbow = new THREE.Group();
    elbow.position.set(0, isMale ? -0.27 : -0.25, 0);
    elbow.rotation.x = -0.12;
    shoulder.add(elbow);

    const forearmGeo = makeLathe(
      isMale
        ? [
            [0.048, 0.01],
            [0.046, -0.1],
            [0.036, -0.22],
            [0.033, -0.262],
          ]
        : [
            [0.037, 0.01],
            [0.036, -0.09],
            [0.028, -0.2],
            [0.025, -0.242],
          ],
      18,
    );
    elbow.add(new THREE.Mesh(forearmGeo, jacket));

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(isMale ? 0.034 : 0.026, 0.006, 8, 18),
      side === -1 ? metal : jacket,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = isMale ? -0.246 : -0.228;
    elbow.add(cuff);

    const hand = new THREE.Mesh(
      new THREE.CapsuleGeometry(isMale ? 0.022 : 0.018, isMale ? 0.044 : 0.038, 6, 12),
      skin,
    );
    hand.scale.set(0.76, 1, 1.18);
    hand.position.set(0, isMale ? -0.296 : -0.275, 0.008);
    elbow.add(hand);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.026, 6, 8), skin);
    thumb.position.set(side * -0.012, isMale ? -0.282 : -0.264, 0.032);
    thumb.rotation.x = 0.55;
    elbow.add(thumb);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Legs + Sculpted Rounded Boots (flush at y = 0, NO blocky slab!)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * (isMale ? 0.094 : 0.086), -0.038, 0);
    hips.add(hip);

    const thighGeo = makeLathe(
      isMale
        ? [
            [0.084, 0.02],
            [0.086, -0.11],
            [0.075, -0.28],
            [0.059, -0.44],
          ]
        : [
            [0.084, 0.02],
            [0.086, -0.1],
            [0.07, -0.27],
            [0.051, -0.43],
          ],
      22,
      0.98,
      1.04,
    );
    hip.add(new THREE.Mesh(thighGeo, pants));

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const calfGeo = makeLathe(
      isMale
        ? [
            [0.06, 0.02],
            [0.063, -0.11],
            [0.053, -0.25],
            [0.044, -0.375],
          ]
        : [
            [0.052, 0.02],
            [0.054, -0.11],
            [0.044, -0.25],
            [0.035, -0.375],
          ],
      22,
    );
    knee.add(new THREE.Mesh(calfGeo, pants));

    // Rounded contoured leather boot
    const bootShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(isMale ? 0.047 : 0.041, isMale ? 0.051 : 0.044, 0.115, 20),
      boots,
    );
    bootShaft.position.set(0, -0.39, 0.002);
    knee.add(bootShaft);

    const bootVamp = new THREE.Mesh(
      new THREE.CapsuleGeometry(isMale ? 0.046 : 0.04, isMale ? 0.105 : 0.092, 10, 18),
      boots,
    );
    bootVamp.rotation.x = Math.PI / 2;
    bootVamp.position.set(0, -0.442, 0.055);
    bootVamp.scale.set(0.96, 1, 0.78);
    knee.add(bootVamp);

    const bootSole = new THREE.Mesh(
      new THREE.CapsuleGeometry(isMale ? 0.047 : 0.041, isMale ? 0.108 : 0.096, 8, 16),
      sole,
    );
    bootSole.rotation.x = Math.PI / 2;
    bootSole.position.set(0, -0.468, 0.056);
    bootSole.scale.set(1.0, 1.0, 0.36);
    knee.add(bootSole);

    // Subtle ankle strap / eyelet highlight
    const lacePlate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.046, 0.008), metal);
    lacePlate.position.set(0, -0.402, 0.048);
    knee.add(lacePlate);

    return { hip, knee };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // Align strictly flush with y = 0
  root.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(root);
  hips.position.y += -bbox.min.y;

  setShadow(root, true, true);

  const rig: AvatarRig = {
    root,
    gender,
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    eyelids,
    hairGroups,
    ageDetailGroup,
    materials: {
      skin,
      lips,
      hair,
      brows,
      jacket,
      innerTop,
      pants,
      boots,
      sole,
      metal,
      belt,
      eyeWhite,
      iris,
      pupil,
      catchlight,
    },
    baseHeightCm: HEIGHT_LIMITS[gender].default,
    baseHipY: hips.position.y,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      Object.values(rig.materials).forEach((m) => m.dispose());
      lineMat.dispose();
    },
  };

  return rig;
}

export function applyCharacterProfile(rig: AvatarRig, profile: CharacterProfile): void {
  const skinOpt = resolveSkinTone(profile.skinToneId);
  const hairOpt = resolveHairColor(profile.hairColorId);
  const buildOpt = resolveBodyBuild(profile.buildId);

  const ageFactor = Math.max(0, Math.min(1, (profile.age - 18) / (65 - 18)));
  rig.materials.skin.color.set(skinOpt.hex);
  rig.materials.skin.roughness = 0.56 + ageFactor * 0.16;
  rig.materials.lips.color.set(skinOpt.lipHex);
  rig.ageDetailGroup.visible = profile.age >= 38;

  if (rig.gender === 'male') {
    Object.entries(rig.hairGroups).forEach(([id, group]) => {
      group.visible = id === 'afro';
    });
    // Nuance poivre et sel subtile après 46 ans (sans blanchir brutalement les cheveux)
    const silverBlend = profile.age > 46 ? Math.min(0.18, ((profile.age - 46) / 19) * 0.18) : 0;
    _colorTemp.set('#111115').lerp(_silverColor, silverBlend);
    rig.materials.hair.color.copy(_colorTemp);
    rig.materials.brows.color.copy(_colorTemp);
    rig.hairGroups.afro?.traverse((child) => {
      const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && mat.userData?.syncHairColor) {
        mat.color.copy(_colorTemp);
      }
    });
    rig.ageDetailGroup.visible = profile.age >= 36;
  } else {
    Object.entries(rig.hairGroups).forEach(([id, group]) => {
      group.visible = id === profile.hairStyleId;
    });
    const silverBlend = profile.age > 46 ? Math.min(0.45, ((profile.age - 46) / 19) * 0.45) : 0;
    _colorTemp.set(hairOpt.hex).lerp(_silverColor, silverBlend);
    rig.materials.hair.color.copy(_colorTemp);
    rig.materials.brows.color.copy(_colorTemp);
  }

  const shoulderScale = rig.gender === 'male' ? 1 + (buildOpt.shoulderScale - 1) * 0.58 : buildOpt.shoulderScale;
  const chestScale = rig.gender === 'male' ? 1 + (buildOpt.chestScale - 1) * 0.72 : buildOpt.chestScale;
  const waistScale = rig.gender === 'male' ? 1 + (buildOpt.waistScale - 1) * 0.72 : buildOpt.waistScale;
  const hipScale = rig.gender === 'male' ? 1 + (buildOpt.hipScale - 1) * 0.65 : buildOpt.hipScale;
  const limbScale = rig.gender === 'male' ? 1 + (buildOpt.limbScale - 1) * 0.62 : buildOpt.limbScale;

  rig.chest.scale.set(shoulderScale, 1, chestScale);
  rig.spine.scale.set(waistScale, 1, waistScale);
  rig.hips.scale.set(hipScale, 1, Math.max(0.92, hipScale * 0.98));

  rig.neck.scale.set(1 / shoulderScale, 1, 1 / chestScale);
  rig.head.scale.set(1, 1 - ageFactor * 0.02, 1 + ageFactor * 0.035);

  const limbInvChestX = 1 / shoulderScale;
  const limbInvChestZ = 1 / chestScale;
  rig.leftShoulder.scale.set(limbScale * limbInvChestX, 1, limbScale * limbInvChestZ);
  rig.rightShoulder.scale.set(limbScale * limbInvChestX, 1, limbScale * limbInvChestZ);
  rig.leftHip.scale.set(
    limbScale / hipScale,
    1,
    limbScale / Math.max(0.92, hipScale * 0.98),
  );
  rig.rightHip.scale.set(
    limbScale / hipScale,
    1,
    limbScale / Math.max(0.92, hipScale * 0.98),
  );

  const heightRatio = profile.heightCm / rig.baseHeightCm;
  rig.root.scale.set(Math.pow(heightRatio, 0.35), heightRatio, Math.pow(heightRatio, 0.35));
  rig.root.position.y = 0;
}

export function updateAvatarAnimation(rig: AvatarRig, elapsedSec: number, age: number): void {
  const breath = Math.sin(elapsedSec * 1.65);
  const slowSway = Math.sin(elapsedSec * 0.72);
  const agePosture = Math.max(0, (age - 42) / 23) * 0.045;

  rig.spine.rotation.x = agePosture + breath * 0.012;
  rig.chest.rotation.x = breath * 0.016;
  rig.head.rotation.y = slowSway * 0.065;
  rig.head.rotation.x = -agePosture * 0.5 + Math.sin(elapsedSec * 0.9) * 0.02;

  const isMale = rig.gender === 'male';
  const baseZ = isMale ? 0.14 : 0.11;
  rig.leftShoulder.rotation.z = baseZ + breath * 0.012;
  rig.rightShoulder.rotation.z = -baseZ - breath * 0.012;
  rig.leftElbow.rotation.x = (isMale ? -0.18 : -0.14) + Math.sin(elapsedSec * 0.9) * 0.018;
  rig.rightElbow.rotation.x = (isMale ? -0.16 : -0.12) - Math.sin(elapsedSec * 0.9) * 0.018;

  const blinkPhase = elapsedSec % 4.2;
  const blinkAmount = blinkPhase > 4.02 ? Math.sin(((blinkPhase - 4.02) / 0.18) * Math.PI) : 0;
  const restLid = isMale ? -Math.PI * 0.48 : -Math.PI * 0.6;
  const closeDelta = isMale ? Math.PI * 0.5 : Math.PI * 0.62;
  rig.eyelids.forEach((lid) => {
    lid.rotation.x = restLid + blinkAmount * closeDelta;
  });
}
