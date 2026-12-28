import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  CAMERAMAN_WALK_GLB_URL,
  convertValveBipedAnimVecToRpm,
  sampleWalkBobY,
} from './cameramanWalkRetarget';
import {
  DEFAULT_MALE_ANATOMY_LANDMARKS,
  MALE_ANATOMY_SKELETON_GLB_URL,
  extractAnatomyLandmarksFromGltf,
} from './maleAnatomySkeleton';
import {
  OFFICIAL_MALE_GLB_URL,
  applyMaleBodyActionPose,
  updateMaleGlbWithWalkClip,
  type MaleGlbRig,
} from './maleGlbAvatar';
import { buildAutoRiggedScanMan } from './scanManAutoRig';

test('URLs officielles pointent vers 3d_scan_man_1.glb et cameraman_walking.glb', () => {
  assert.equal(
    OFFICIAL_MALE_GLB_URL,
    'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/3d_scan_man_1.glb',
  );
  assert.equal(
    CAMERAMAN_WALK_GLB_URL,
    'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/cameraman_walking.glb',
  );
  assert.equal(
    MALE_ANATOMY_SKELETON_GLB_URL,
    'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/male_human_skeleton_-_zbrush_-_anatomy_study.glb',
  );
});

test('buildAutoRiggedScanMan génère un squelette humanoïde 22 os avec poids normalisés', () => {
  // Crée un mini-scan humanoïde factice (jambes + torse + bras + tête)
  const positions: number[] = [];
  const pushBox = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const steps = 3;
    for (let ix = 0; ix <= steps; ix++) {
      for (let iy = 0; iy <= steps; iy++) {
        for (let iz = 0; iz <= steps; iz++) {
          positions.push(
            x0 + ((x1 - x0) * ix) / steps,
            y0 + ((y1 - y0) * iy) / steps,
            z0 + ((z1 - z0) * iz) / steps,
          );
        }
      }
    }
  };
  pushBox(-0.18, -0.06, 0, 0.85, -0.08, 0.08);
  pushBox(0.06, 0.18, 0, 0.85, -0.08, 0.08);
  pushBox(-0.16, 0.16, 0.85, 1.5, -0.1, 0.1);
  pushBox(-0.28, -0.2, 0.85, 1.4, -0.06, 0.06);
  pushBox(0.2, 0.28, 0.85, 1.4, -0.06, 0.06);
  pushBox(-0.09, 0.09, 1.5, 1.82, -0.09, 0.12);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.MeshStandardMaterial({ name: 'M_test' });
  const mesh = new THREE.Mesh(geo, mat);
  const scene = new THREE.Group();
  scene.add(mesh);

  const result = buildAutoRiggedScanMan(
    { scene, animations: [], scenes: [scene], cameras: [], asset: {}, parser: {} as never, userData: {} },
    1.82,
    4,
    false,
  );
  assert.equal(result.jointCount, 22);
  assert.equal(result.bones.hips.name, 'Hips');
  assert.equal(result.bones.leftHand.name, 'LeftHand');
  assert.equal(result.bones.leftToeBase.name, 'LeftToeBase');

  const weights = result.skinnedMesh.geometry.getAttribute('skinWeight') as THREE.BufferAttribute;
  for (let i = 0; i < weights.count; i++) {
    const sum = weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
    assert.ok(Math.abs(sum - 1) < 1e-4, `Somme skinWeight invalide à v=${i}: ${sum}`);
  }
  result.geometries.forEach((g) => g.dispose());
  result.materials.forEach((m) => m.dispose());
});

test('buildAutoRiggedScanMan sépare strictement les mains des jambes et coupe les triangles-ponts', () => {
  // 2 sommets hanche/cuisse + 2 sommets mains avant (gauche +X et droite -X) + 1 triangle pont
  const positions = new Float32Array([
    // 0: hanche gauche (corps)
    0.15, 0.82, 0.04,
    // 1: main gauche (+X, devant)
    0.23, 0.82, 0.06,
    // 2: main gauche supérieure
    0.23, 0.86, 0.06,
    // 3: hanche droite (corps)
    -0.15, 0.82, 0.04,
    // 4: main droite (-X, devant z > 0.025)
    -0.23, 0.82, 0.06,
    // 5: main droite supérieure
    -0.23, 0.86, 0.06,
    // 6: pied (ancrage y=0)
    0.0, 0.0, 0.0,
    // 7: sommet tête (hauteur exacte 1.82)
    0.0, 1.82, 0.0,
  ]);
  const indices = new Uint32Array([
    0, 1, 2, // pont hanche gauche <-> main gauche (doit être coupé)
    3, 4, 5, // pont hanche droite <-> main droite (doit être coupé)
    1, 2, 1, // triangle interne main gauche (doit être conservé)
    4, 5, 4, // triangle interne main droite (doit être conservé)
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  const mat = new THREE.MeshStandardMaterial({ name: 'M_test_hands' });
  const mesh = new THREE.Mesh(geo, mat);
  const scene = new THREE.Group();
  scene.add(mesh);

  const result = buildAutoRiggedScanMan(
    { scene, animations: [], scenes: [scene], cameras: [], asset: {}, parser: {} as never, userData: {} },
    1.82,
    4,
    false,
  );

  // Les 2 triangles-ponts doivent avoir été retirés, seuls les 2 internes restent
  assert.equal(result.triangleCount, 2);
  assert.equal((result.skinnedMesh.material as THREE.MeshStandardMaterial).side, THREE.DoubleSide);

  const skinIndex = result.skinnedMesh.geometry.getAttribute('skinIndex') as THREE.BufferAttribute;
  const skinWeight = result.skinnedMesh.geometry.getAttribute('skinWeight') as THREE.BufferAttribute;
  const checkHandOnly = (vIdx: number, allowedBones: Set<number>, label: string) => {
    const idxs = [skinIndex.getX(vIdx), skinIndex.getY(vIdx), skinIndex.getZ(vIdx), skinIndex.getW(vIdx)];
    const wts = [skinWeight.getX(vIdx), skinWeight.getY(vIdx), skinWeight.getZ(vIdx), skinWeight.getW(vIdx)];
    let armSum = 0;
    for (let k = 0; k < 4; k++) {
      if (wts[k] > 1e-4) {
        assert.ok(allowedBones.has(idxs[k]), `${label} (v=${vIdx}) a un os interdit ${idxs[k]} (w=${wts[k]})`);
        armSum += wts[k];
      }
    }
    assert.ok(Math.abs(armSum - 1) < 1e-4, `${label} somme bras invalide: ${armSum}`);
  };

  // LeftHand=9, LeftForeArm=8, LeftArm=7 ; RightHand=13, RightForeArm=12, RightArm=11
  checkHandOnly(1, new Set([7, 8, 9]), 'main gauche basse');
  checkHandOnly(2, new Set([7, 8, 9]), 'main gauche haute');
  checkHandOnly(4, new Set([11, 12, 13]), 'main droite basse');
  checkHandOnly(5, new Set([11, 12, 13]), 'main droite haute');

  result.geometries.forEach((g) => g.dispose());
  result.materials.forEach((m) => m.dispose());
});

test('conversion du repère monde GLTFLoader ValveBiped (-X gauche, +Y haut, -Z avant) vers Ready Player Me (+X gauche, +Y haut, +Z avant)', () => {
  const left = convertValveBipedAnimVecToRpm(new THREE.Vector3(-1, 0, 0));
  const forward = convertValveBipedAnimVecToRpm(new THREE.Vector3(0, 0, -1));
  const up = convertValveBipedAnimVecToRpm(new THREE.Vector3(0, 1, 0));

  assert.ok(Math.abs(left.x - 1) < 1e-6 && Math.abs(left.y) < 1e-6 && Math.abs(left.z) < 1e-6);
  assert.ok(Math.abs(forward.x) < 1e-6 && Math.abs(forward.y) < 1e-6 && Math.abs(forward.z - 1) < 1e-6);
  assert.ok(Math.abs(up.x) < 1e-6 && Math.abs(up.y - 1) < 1e-6 && Math.abs(up.z) < 1e-6);

  // Produit vectoriel direct conservé (repère orthonormal droitier : Gauche x Haut = Avant)
  const cross = new THREE.Vector3().crossVectors(left, up);
  assert.ok(cross.distanceTo(forward) < 1e-6);
});

test('sampleWalkBobY interpole et boucle proprement sans valeur négative', () => {
  const curve = [0, 0.04, 0.08, 0.04, 0];
  assert.equal(sampleWalkBobY(curve, 0), 0);
  assert.ok(Math.abs(sampleWalkBobY(curve, 0.5) - 0.08) < 1e-6);
  assert.ok(Math.abs(sampleWalkBobY(curve, 0.25) - 0.04) < 1e-6);
  assert.ok(Math.abs(sampleWalkBobY(curve, 1.25) - 0.04) < 1e-6);
  assert.ok(Math.abs(sampleWalkBobY(curve, -0.25) - 0.04) < 1e-6);
  assert.equal(sampleWalkBobY([], 0.5), 0);
});

test('updateMaleGlbWithWalkClip mélange correctement WALK et IDLE à poids partiel (sans aliasing slerpQuaternions)', () => {
  const model = new THREE.Group();
  const root = new THREE.Group();
  root.add(model);
  const leftUpLeg = new THREE.Bone();
  leftUpLeg.name = 'LeftUpLeg_60';
  model.add(leftUpLeg);
  model.updateMatrixWorld(true);

  const identity = new THREE.Quaternion();
  const bones = {
    hips: null,
    spine: null,
    spine1: null,
    spine2: null,
    neck: null,
    head: null,
    leftShoulder: null,
    rightShoulder: null,
    leftArm: null,
    rightArm: null,
    leftForeArm: null,
    rightForeArm: null,
    leftUpLeg,
    rightUpLeg: null,
    leftLeg: null,
    rightLeg: null,
    leftFoot: null,
    rightFoot: null,
    leftEye: null,
    rightEye: null,
  };
  const rig = {
    root,
    model,
    baseHeightCm: 182,
    bones,
    restQuats: new Map([[leftUpLeg, identity.clone()]]),
    restWorldQuats: new Map([[leftUpLeg, identity.clone()]]),
    parentRestWorldQuatInvs: new Map([[leftUpLeg, identity.clone()]]),
    restScales: new Map([[leftUpLeg, new THREE.Vector3(1, 1, 1)]]),
    leftArmRelaxWorldQ: identity.clone(),
    rightArmRelaxWorldQ: identity.clone(),
    skinMaterials: [],
    hairMaterials: [],
    originalMatStates: new Map(),
    armRelaxAngleRad: 0,
    skeletonSource: 'anatomical-fallback',
    anatomy: DEFAULT_MALE_ANATOMY_LANDMARKS,
    skinRecolor: null,
    dispose: () => {},
  } satisfies MaleGlbRig;

  const targetQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 3);
  const clip = new THREE.AnimationClip('WALK', 1, [
    new THREE.QuaternionKeyframeTrack(
      'LeftUpLeg_60.quaternion',
      [0, 1],
      [targetQ.x, targetQ.y, targetQ.z, targetQ.w, targetQ.x, targetQ.y, targetQ.z, targetQ.w],
    ),
  ]);
  const mixer = new THREE.AnimationMixer(model);
  const action = mixer.clipAction(clip);
  action.loop = THREE.LoopRepeat;
  action.enabled = true;
  action.play();

  // À poids partiel (0.5), la hanche doit être à ~30° (et surtout PAS figée à 0° IDLE)
  updateMaleGlbWithWalkClip(rig, mixer, action, 0.1, 1, 0.02, 0, 0, 0.5, 0, 26);
  const angleHalf = 2 * Math.acos(Math.min(1, Math.abs(leftUpLeg.quaternion.w)));
  assert.ok(
    Math.abs(angleHalf - Math.PI / 6) < 0.02,
    `Angle attendu ~${(Math.PI / 6).toFixed(3)} rad, reçu ${angleHalf.toFixed(3)} rad`,
  );

  // À l'arrêt (moveBlend = 0), retour propre à IDLE (0°) et hauteur racine = 0
  updateMaleGlbWithWalkClip(rig, mixer, action, 0.1, 1, 0.02, 0, 0, 0, 0, 26);
  const angleIdle = 2 * Math.acos(Math.min(1, Math.abs(leftUpLeg.quaternion.w)));
  assert.ok(angleIdle < 1e-4, `Retour IDLE attendu ~0 rad, reçu ${angleIdle.toFixed(4)} rad`);
  assert.equal(rig.root.position.y, 0);
});

test('extractAnatomyLandmarksFromGltf convertit Z-up vers Y-up et normalise les proportions osseuses', () => {
  // Mini-squelette Z-up (tête en +Z, pieds en Z=0) tourné via un nœud parent (-90° autour de X)
  const pts: number[] = [];
  const push = (x: number, y: number, z: number, n = 20) => {
    for (let i = 0; i < n; i++) pts.push(x + (i % 3) * 0.002, y, z + (i % 2) * 0.002);
  };
  push(0, 0, 0, 20); // pieds Z=0
  push(0.08, -0.1, 0.02, 20); // pointe avant
  push(0.08, 0, 0.12, 20); // cheville ~0.066
  push(0.08, 0, 0.51, 20); // genou ~0.28
  push(0.09, 0, 0.88, 20); // hanche ~0.484
  push(0, 0, 0.93, 20); // bassin ~0.51
  push(0, 0, 1.06, 20); // lombaire
  push(0, 0, 1.21, 20); // thoracique bas
  push(0, 0, 1.37, 20); // thoracique haut
  push(0.16, 0, 1.46, 20); // épaule
  push(0, 0, 1.52, 20); // cou
  push(0, 0, 1.68, 30); // crâne
  push(0, 0, 1.82, 20); // sommet

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  const parent = new THREE.Group();
  parent.rotation.x = -Math.PI / 2;
  parent.add(mesh);
  const scene = new THREE.Group();
  scene.add(parent);

  const lm = extractAnatomyLandmarksFromGltf(
    { scene, animations: [], scenes: [scene], cameras: [], asset: {}, parser: {} as never, userData: {} },
    1.82,
  );
  assert.ok(lm.skullY > lm.neckY && lm.neckY > lm.spine2Y && lm.spine2Y > lm.hipsY);
  assert.ok(lm.hipsY > lm.kneeY && lm.kneeY > lm.ankleY && lm.ankleY > lm.toeY);
  geo.dispose();
  mesh.material.dispose();
});

test('applyMaleBodyActionPose applique proprement accroupissement, saut, atterrissage et virage', () => {
  const model = new THREE.Group();
  const root = new THREE.Group();
  root.add(model);
  const mk = (name: string) => {
    const b = new THREE.Bone();
    b.name = name;
    model.add(b);
    return b;
  };
  const hips = mk('Hips');
  const spine = mk('Spine');
  const spine1 = mk('Spine1');
  const spine2 = mk('Spine2');
  const head = mk('Head');
  const leftUpLeg = mk('LeftUpLeg');
  const rightUpLeg = mk('RightUpLeg');
  const leftLeg = mk('LeftLeg');
  const rightLeg = mk('RightLeg');
  const leftFoot = mk('LeftFoot');
  const rightFoot = mk('RightFoot');
  const leftArm = mk('LeftArm');
  const rightArm = mk('RightArm');
  const leftForeArm = mk('LeftForeArm');
  const rightForeArm = mk('RightForeArm');
  model.updateMatrixWorld(true);

  const all = [
    hips, spine, spine1, spine2, head,
    leftUpLeg, rightUpLeg, leftLeg, rightLeg, leftFoot, rightFoot,
    leftArm, rightArm, leftForeArm, rightForeArm,
  ];
  const id = new THREE.Quaternion();
  const rig: MaleGlbRig = {
    root,
    model,
    baseHeightCm: 182,
    bones: {
      hips, spine, spine1, spine2, neck: null, head,
      leftShoulder: null, rightShoulder: null,
      leftArm, rightArm, leftForeArm, rightForeArm,
      leftUpLeg, rightUpLeg, leftLeg, rightLeg, leftFoot, rightFoot,
      leftEye: null, rightEye: null,
    },
    restQuats: new Map(all.map((b) => [b, id.clone()])),
    restWorldQuats: new Map(all.map((b) => [b, id.clone()])),
    parentRestWorldQuatInvs: new Map(all.map((b) => [b, id.clone()])),
    restScales: new Map(all.map((b) => [b, new THREE.Vector3(1, 1, 1)])),
    leftArmRelaxWorldQ: id.clone(),
    rightArmRelaxWorldQ: id.clone(),
    skinMaterials: [],
    hairMaterials: [],
    originalMatStates: new Map(),
    armRelaxAngleRad: 0,
    skeletonSource: 'male_human_skeleton_glb',
    anatomy: DEFAULT_MALE_ANATOMY_LANDMARKS,
    skinRecolor: null,
    dispose: () => {},
  };

  // Accroupi : centre abaissé par trigonométrie sans traverser le sol et genoux fortement fléchis
  applyMaleBodyActionPose(rig, { crouchBlend: 1, airBlend: 0, verticalVel: 0, landImpact: 0, turnLean: 0 });
  assert.ok(
    root.position.y < -0.15 && root.position.y > -0.22,
    `Hauteur accroupie ancrée attendue entre -0.22 et -0.15, reçu ${root.position.y}`,
  );
  assert.ok(Math.abs(leftLeg.quaternion.x) > 0.4, 'Le genou doit fléchir en accroupi');

  // Reset & Saut : bras levés/écartés et jambe avant groupée
  all.forEach((b) => b.quaternion.identity());
  root.position.y = 0;
  applyMaleBodyActionPose(rig, { crouchBlend: 0, airBlend: 1, verticalVel: 6, landImpact: 0, turnLean: 0 });
  assert.ok(leftUpLeg.quaternion.x < -0.2, 'La jambe avant doit se grouper à la montée du saut');
  assert.ok(leftArm.quaternion.z > 0.08, 'Le bras gauche doit s’écarter en l’air');

  // Reset & Atterrissage : amorti souple sans enfoncer les chaussures
  all.forEach((b) => b.quaternion.identity());
  root.position.y = 0;
  applyMaleBodyActionPose(rig, { crouchBlend: 0, airBlend: 0, verticalVel: 0, landImpact: 1, turnLean: 0 });
  assert.ok(
    root.position.y < -0.04 && root.position.y > -0.10,
    `Hauteur atterrissage ancrée attendue entre -0.10 et -0.04, reçu ${root.position.y}`,
  );

  // Reset & Virage : inclinaison latérale subtile du bassin
  all.forEach((b) => b.quaternion.identity());
  root.position.y = 0;
  applyMaleBodyActionPose(rig, { crouchBlend: 0, airBlend: 0, verticalVel: 0, landImpact: 0, turnLean: 0.8 });
  assert.ok(Math.abs(hips.quaternion.z) > 0.02, 'Le bassin doit s’incliner en virage');
});

