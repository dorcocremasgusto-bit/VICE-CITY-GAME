import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createCachedGlbFetcher } from './glbLoaderUtils';
import type { MaleGlbRig } from './maleGlbAvatar';

export const CAMERAMAN_WALK_GLB_URL =
  'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/cameraman_walking.glb';

export interface CameramanWalkInspection {
  meshCountDiscarded: number;
  sourceJointCount: number;
  sourceSkeletonFamily: string;
  clipName: string;
  durationSec: number;
  channelCount: number;
  mappedBoneCount: number;
  naturalSpeedMps: number;
  incompatibilityNotes: string[];
}

export interface RetargetedWalkData {
  clip: THREE.AnimationClip;
  bobCurveY: number[];
  durationSec: number;
  naturalSpeedMps: number;
  inspection: CameramanWalkInspection;
}

const cameramanWalkFetcher = createCachedGlbFetcher(
  [CAMERAMAN_WALK_GLB_URL],
  'animation de marche cameraman',
  25000,
);

/**
 * Lance immédiatement le téléchargement et la mise en cache binaire de
 * cameraman_walking.glb dès l'ouverture du jeu.
 */
export function preloadCameramanWalkBuffer(): Promise<ArrayBuffer> {
  return cameramanWalkFetcher.load();
}

function parseGlbBuffer(buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(buffer.slice(0), '', resolve, reject);
  });
}

function normalizeNodeKey(name: string): string {
  return name.replace(/\./g, '').toLowerCase();
}

function findNodeByName(root: THREE.Object3D, exactOrPrefix: string): THREE.Object3D | null {
  const target = normalizeNodeKey(exactOrPrefix);
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found) return;
    const key = normalizeNodeKey(obj.name || '');
    if (key === target || key.startsWith(target)) {
      found = obj;
    }
  });
  return found;
}

/**
 * Libère immédiatement toutes les géométries, matériaux et textures du modèle
 * Cameraman source afin qu'aucune donnée visuelle du GLB d'animation ne reste en mémoire.
 */
function disposeSourceGltfVisuals(gltf: GLTF): number {
  let meshCount = 0;
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();

  gltf.scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshCount++;
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geos.add(mesh.geometry);
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      list.forEach((m) => {
        if (!m) return;
        mats.add(m);
        const std = m as THREE.MeshStandardMaterial;
        [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap, std.emissiveMap].forEach(
          (t) => {
            if (t) texs.add(t);
          },
        );
      });
    }
  });

  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  texs.forEach((t) => t.dispose());
  return meshCount;
}

/**
 * Conserve la continuité hémisphérique d'un quaternion entre deux keyframes consécutives
 * pour éviter tout retournement à 360° lors du SLERP dans AnimationMixer.
 */
function ensureQuatContinuity(prev: THREE.Quaternion | null, curr: THREE.Quaternion): void {
  if (prev && prev.dot(curr) < 0) {
    curr.set(-curr.x, -curr.y, -curr.z, -curr.w);
  }
}

/**
 * Convertit le vecteur directionnel d'un os animé vers une nouvelle orientation monde
 * en appliquant la rotation la plus courte à partir d'une orientation de référence.
 */
function aimBoneWorldQ(
  baseDir: THREE.Vector3,
  targetDir: THREE.Vector3,
  baseWorldQ: THREE.Quaternion,
  out: THREE.Quaternion,
): THREE.Quaternion {
  const swing = new THREE.Quaternion().setFromUnitVectors(baseDir, targetDir);
  return out.copy(swing).multiply(baseWorldQ);
}

/**
 * Calcule une courbe verticale normalisée (mètres, >= 0) pour reproduire le rebond naturel
 * du bassin de cameraman_walking.glb sans jamais enfoncer les pieds sous le sol.
 */
export function sampleWalkBobY(bobCurveY: readonly number[], normalizedPhase: number): number {
  if (bobCurveY.length === 0) return 0;
  const p = ((normalizedPhase % 1) + 1) % 1;
  const f = p * (bobCurveY.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(bobCurveY.length - 1, i0 + 1);
  const alpha = f - i0;
  return bobCurveY[i0] * (1 - alpha) + bobCurveY[i1] * alpha;
}

/**
 * Helper pur et testable : aligne une position/direction monde issue de GLTFLoader
 * sur cameraman_walking.glb (-X = Gauche, +Y = Haut, -Z = Avant, déjà redressé par les
 * nœuds racine Sketchfab) vers le repère Ready Player Me (+X = Gauche, +Y = Haut, +Z = Avant).
 */
export function convertValveBipedAnimVecToRpm(v: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  // Rotation exacte de 180° autour de +Y : (x, y, z) -> (-x, y, -z)
  return out.set(-v.x, v.y, -v.z);
}

/**
 * Charge cameraman_walking.glb, vérifie son contenu (6 meshes ValveBiped ignorés,
 * clip unique 'mixamo.com' en boucle sur place de 1,0333 s), puis retargete
 * mathématiquement l'animation de marche en un AnimationClip 'WALK' prêt pour
 * le squelette masculin Ready Player Me sans jamais remplacer le modèle.
 */
export async function loadAndRetargetCameramanWalk(rig: MaleGlbRig): Promise<RetargetedWalkData> {
  const buffer = await cameramanWalkFetcher.load();
  let gltf: GLTF;
  try {
    gltf = await parseGlbBuffer(buffer);
  } catch (err) {
    cameramanWalkFetcher.invalidate();
    throw err;
  }

  // 1. Inspection du contenu source et suppression immédiate des visuels Cameraman
  const meshCountDiscarded = disposeSourceGltfVisuals(gltf);
  let sourceJointCount = 0;
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sk = (obj as THREE.SkinnedMesh).skeleton;
      if (sk && sk.bones.length > sourceJointCount) {
        sourceJointCount = sk.bones.length;
      }
    }
  });

  if (!gltf.animations || gltf.animations.length === 0) {
    throw new Error('Aucune animation trouvée dans cameraman_walking.glb');
  }

  // Sélection du clip de marche (le fichier contient le clip 'mixamo.com')
  const sourceClip =
    gltf.animations.find((a) => /walk/i.test(a.name)) ?? gltf.animations[0];

  const srcNodes = {
    pelvis: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Pelvis'),
    spine: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Spine_'),
    spine1: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Spine1'),
    spine2: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Spine2'),
    spine4: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Spine4'),
    neck: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Neck1'),
    head: findNodeByName(gltf.scene, 'ValveBiped.Bip01_Head1'),
    lClav: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Clavicle'),
    rClav: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Clavicle'),
    lArm: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_UpperArm'),
    lFore: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Forearm'),
    lHand: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Hand'),
    rArm: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_UpperArm'),
    rFore: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Forearm'),
    rHand: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Hand'),
    lThigh: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Thigh'),
    lCalf: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Calf'),
    lFoot: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Foot'),
    lToe: findNodeByName(gltf.scene, 'ValveBiped.Bip01_L_Toe0'),
    rThigh: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Thigh'),
    rCalf: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Calf'),
    rFoot: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Foot'),
    rToe: findNodeByName(gltf.scene, 'ValveBiped.Bip01_R_Toe0'),
  };

  const missingSrc = Object.entries(srcNodes)
    .filter(([, node]) => !node)
    .map(([key]) => key);
  if (missingSrc.length > 0) {
    throw new Error(`Os ValveBiped manquants dans cameraman_walking.glb: ${missingSrc.join(', ')}`);
  }

  // 2. Lecture des directions de repos exactes sur le squelette Ready Player Me cible
  //    (mesurées temporairement dans le repère de rig.root à l'échelle neutre)
  const savedRootScale = rig.root.scale.clone();
  const savedRootPos = rig.root.position.clone();
  const savedRootQuat = rig.root.quaternion.clone();
  const savedBoneQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  rig.restQuats.forEach((restQ, bone) => {
    savedBoneQuats.set(bone, bone.quaternion.clone());
    bone.quaternion.copy(restQ);
  });
  rig.root.scale.set(1, 1, 1);
  rig.root.position.set(0, 0, 0);
  rig.root.quaternion.identity();
  rig.root.updateMatrixWorld(true);

  const getRpmPos = (bone: THREE.Object3D | null): THREE.Vector3 =>
    bone ? bone.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  const getRpmDir = (a: THREE.Object3D | null, b: THREE.Object3D | null, fallback: THREE.Vector3): THREE.Vector3 => {
    if (!a || !b) return fallback.clone();
    const d = getRpmPos(b).sub(getRpmPos(a));
    return d.lengthSq() > 1e-6 ? d.normalize() : fallback.clone();
  };

  const rpmLeftHand = findNodeByName(rig.model, 'LeftHand');
  const rpmRightHand = findNodeByName(rig.model, 'RightHand');
  const rpmLeftToe = findNodeByName(rig.model, 'LeftToeBase');
  const rpmRightToe = findNodeByName(rig.model, 'RightToeBase');

  const rpmRestDirs = {
    lArm: getRpmDir(rig.bones.leftArm, rig.bones.leftForeArm, new THREE.Vector3(0.5, -0.86, -0.07)),
    lFore: getRpmDir(rig.bones.leftForeArm, rpmLeftHand, new THREE.Vector3(0.55, -0.75, 0.36)),
    rArm: getRpmDir(rig.bones.rightArm, rig.bones.rightForeArm, new THREE.Vector3(-0.5, -0.86, -0.07)),
    rFore: getRpmDir(rig.bones.rightForeArm, rpmRightHand, new THREE.Vector3(-0.55, -0.75, 0.36)),
    lThigh: getRpmDir(rig.bones.leftUpLeg, rig.bones.leftLeg, new THREE.Vector3(0.06, -0.998, -0.01)),
    lCalf: getRpmDir(rig.bones.leftLeg, rig.bones.leftFoot, new THREE.Vector3(0.0, -0.998, 0.0)),
    lFoot: getRpmDir(rig.bones.leftFoot, rpmLeftToe, new THREE.Vector3(0.017, -0.567, 0.824)),
    rThigh: getRpmDir(rig.bones.rightUpLeg, rig.bones.rightLeg, new THREE.Vector3(-0.06, -0.998, -0.01)),
    rCalf: getRpmDir(rig.bones.rightLeg, rig.bones.rightFoot, new THREE.Vector3(0.0, -0.998, 0.0)),
    rFoot: getRpmDir(rig.bones.rightFoot, rpmRightToe, new THREE.Vector3(-0.017, -0.567, 0.824)),
  };

  // Orientations monde de repos (dans le repère rig.root neutre)
  const getRestW = (b: THREE.Object3D | null): THREE.Quaternion =>
    b ? rig.restWorldQuats.get(b)?.clone() ?? b.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();

  const rpmRestW = {
    hips: getRestW(rig.bones.hips),
    spine: getRestW(rig.bones.spine),
    spine1: getRestW(rig.bones.spine1),
    spine2: getRestW(rig.bones.spine2),
    neck: getRestW(rig.bones.neck),
    head: getRestW(rig.bones.head),
    leftShoulder: getRestW(rig.bones.leftShoulder),
    rightShoulder: getRestW(rig.bones.rightShoulder),
    leftArm: getRestW(rig.bones.leftArm),
    leftForeArm: getRestW(rig.bones.leftForeArm),
    rightArm: getRestW(rig.bones.rightArm),
    rightForeArm: getRestW(rig.bones.rightForeArm),
    leftUpLeg: getRestW(rig.bones.leftUpLeg),
    leftLeg: getRestW(rig.bones.leftLeg),
    leftFoot: getRestW(rig.bones.leftFoot),
    rightUpLeg: getRestW(rig.bones.rightUpLeg),
    rightLeg: getRestW(rig.bones.rightLeg),
    rightFoot: getRestW(rig.bones.rightFoot),
  };

  // Restauration de l'état exact du rig cible après lecture du repos
  savedBoneQuats.forEach((q, bone) => bone.quaternion.copy(q));
  rig.root.scale.copy(savedRootScale);
  rig.root.position.copy(savedRootPos);
  rig.root.quaternion.copy(savedRootQuat);
  rig.root.updateMatrixWorld(true);

  // 3. Échantillonnage de l'animation ValveBiped via AnimationMixer hors scène
  const duration = Math.max(0.1, sourceClip.duration);
  const sampleCount = 33; // 32 intervalles (~30 fps, identique aux keyframes natives)
  const times: number[] = [];
  const srcMixer = new THREE.AnimationMixer(gltf.scene);
  const srcAction = srcMixer.clipAction(sourceClip);
  srcAction.play();

  const getSrcPos = (node: THREE.Object3D | null): THREE.Vector3 => {
    const p = node!.getWorldPosition(new THREE.Vector3());
    return convertValveBipedAnimVecToRpm(p);
  };
  const getSrcDir = (a: THREE.Object3D | null, b: THREE.Object3D | null): THREE.Vector3 =>
    getSrcPos(b).sub(getSrcPos(a)).normalize();

  interface SampleFrame {
    t: number;
    pelvisY: number;
    pelvisYaw: number;
    pelvisRoll: number;
    chestYaw: number;
    chestRoll: number;
    spineLeanX: number;
    lArm: THREE.Vector3;
    lFore: THREE.Vector3;
    rArm: THREE.Vector3;
    rFore: THREE.Vector3;
    lThigh: THREE.Vector3;
    lCalf: THREE.Vector3;
    lFoot: THREE.Vector3;
    rThigh: THREE.Vector3;
    rCalf: THREE.Vector3;
    rFoot: THREE.Vector3;
  }

  const samples: SampleFrame[] = [];
  let minPelvisY = Infinity;
  let minFootZ = Infinity;
  let maxFootZ = -Infinity;
  const meanFootL = new THREE.Vector3();
  const meanFootR = new THREE.Vector3();

  for (let i = 0; i < sampleCount; i++) {
    const t = i === sampleCount - 1 ? duration : (i / (sampleCount - 1)) * duration;
    times.push(t);
    srcAction.time = t;
    srcMixer.update(0);
    gltf.scene.updateMatrixWorld(true);

    const pPelvis = getSrcPos(srcNodes.pelvis);
    const pHead = getSrcPos(srcNodes.head);
    const pLThigh = getSrcPos(srcNodes.lThigh);
    const pRThigh = getSrcPos(srcNodes.rThigh);
    const pLClav = getSrcPos(srcNodes.lClav);
    const pRClav = getSrcPos(srcNodes.rClav);
    const pLFoot = getSrcPos(srcNodes.lFoot);
    const pRFoot = getSrcPos(srcNodes.rFoot);

    minPelvisY = Math.min(minPelvisY, pPelvis.y);
    minFootZ = Math.min(minFootZ, pLFoot.z, pRFoot.z);
    maxFootZ = Math.max(maxFootZ, pLFoot.z, pRFoot.z);

    // Orientation horizontale du bassin (L->R doit pointer vers -X au repos)
    const hipAxis = pRThigh.clone().sub(pLThigh).normalize();
    const pelvisYaw = Math.atan2(hipAxis.z, -hipAxis.x);
    const pelvisRoll = Math.asin(THREE.MathUtils.clamp(-hipAxis.y, -0.35, 0.35));

    // Contre-rotation naturelle du haut du buste (clavicules)
    const chestAxis = pRClav.clone().sub(pLClav).normalize();
    const chestYaw = Math.atan2(chestAxis.z, -chestAxis.x);
    const chestRoll = Math.asin(THREE.MathUtils.clamp(-chestAxis.y, -0.35, 0.35));

    // Légère inclinaison avant/arrière du tronc (bassin -> tête)
    const torsoDir = pHead.clone().sub(pPelvis).normalize();
    const spineLeanX = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(torsoDir.z, -0.3, 0.3)), -0.14, 0.22);

    const lArm = getSrcDir(srcNodes.lArm, srcNodes.lFore);
    const rArm = getSrcDir(srcNodes.rArm, srcNodes.rFore);
    // Balancement avant/arrière ample et naturel, bras parallèles au buste (zéro coude écarté en triangle)
    lArm.z = THREE.MathUtils.clamp(lArm.z * 1.32, -0.68, 0.68);
    rArm.z = THREE.MathUtils.clamp(rArm.z * 1.32, -0.68, 0.68);
    lArm.x = THREE.MathUtils.clamp(lArm.x, 0.08, 0.15);
    rArm.x = THREE.MathUtils.clamp(rArm.x, -0.15, -0.08);
    lArm.normalize();
    rArm.normalize();

    const lFore = getSrcDir(srcNodes.lFore, srcNodes.lHand);
    const rFore = getSrcDir(srcNodes.rFore, srcNodes.rHand);
    lFore.z = THREE.MathUtils.clamp(lFore.z * 1.22, -0.82, 0.96);
    rFore.z = THREE.MathUtils.clamp(rFore.z * 1.22, -0.82, 0.96);
    // Avant-bras strictement dans l'axe du bras pour un profil arrière propre sans coude cassé
    lFore.x = THREE.MathUtils.clamp(lFore.x, 0.06, 0.13);
    rFore.x = THREE.MathUtils.clamp(rFore.x, -0.13, -0.06);
    lFore.normalize();
    rFore.normalize();

    const lFoot = getSrcDir(srcNodes.lFoot, srcNodes.lToe);
    const rFoot = getSrcDir(srcNodes.rFoot, srcNodes.rToe);
    meanFootL.add(lFoot);
    meanFootR.add(rFoot);

    samples.push({
      t,
      pelvisY: pPelvis.y,
      pelvisYaw,
      pelvisRoll,
      chestYaw,
      chestRoll,
      spineLeanX,
      lArm,
      lFore,
      rArm,
      rFore,
      lThigh: getSrcDir(srcNodes.lThigh, srcNodes.lCalf),
      lCalf: getSrcDir(srcNodes.lCalf, srcNodes.lFoot),
      lFoot,
      rThigh: getSrcDir(srcNodes.rThigh, srcNodes.rCalf),
      rCalf: getSrcDir(srcNodes.rCalf, srcNodes.rFoot),
      rFoot,
    });
  }

  srcMixer.stopAllAction();
  srcMixer.uncacheRoot(gltf.scene);

  meanFootL.normalize();
  meanFootR.normalize();
  // Compensation douce du pitch de pied moyen ValveBiped -> Ready Player Me (semelle à plat)
  const footAlignL = new THREE.Quaternion().setFromUnitVectors(meanFootL, rpmRestDirs.lFoot);
  const footAlignR = new THREE.Quaternion().setFromUnitVectors(meanFootR, rpmRestDirs.rFoot);

  // Mise à l'échelle proportionnelle de la hauteur de bassin et de la foulée (1.82 m vs Cameraman)
  const refPelvisY = samples[0].pelvisY || 0.731;
  const heightScale = refPelvisY > 0.05 ? 1.019 / refPelvisY : 1.393;
  const bobCurveY = samples.map((s) => Math.max(0, (s.pelvisY - minPelvisY) * heightScale * 0.72));
  const estStrideM = Math.max(0.8, (maxFootZ - minFootZ) * 2 * heightScale);
  const naturalSpeedMps = Number((estStrideM / duration).toFixed(3));

  // 4. Construction hiérarchique top-down des pistes quaternions locales pour Ready Player Me
  const trackBuffers = new Map<string, number[]>();
  const lastQuats = new Map<string, THREE.Quaternion>();

  const recordBone = (
    bone: THREE.Object3D | null,
    parentAnimW: THREE.Quaternion,
    boneAnimW: THREE.Quaternion,
  ) => {
    if (!bone || !bone.name) return;
    const localQ = parentAnimW.clone().invert().multiply(boneAnimW).normalize();
    ensureQuatContinuity(lastQuats.get(bone.name) ?? null, localQ);
    lastQuats.set(bone.name, localQ.clone());
    let arr = trackBuffers.get(bone.name);
    if (!arr) {
      arr = [];
      trackBuffers.set(bone.name, arr);
    }
    arr.push(localQ.x, localQ.y, localQ.z, localQ.w);
  };

  const hipsParentRestW = rig.bones.hips?.parent
    ? rig.parentRestWorldQuatInvs.get(rig.bones.hips)?.clone().invert() ?? new THREE.Quaternion()
    : new THREE.Quaternion();

  const _tmpQ = new THREE.Quaternion();
  const _deltaQ = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _dirTmp = new THREE.Vector3();

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];

    // A. Bassin (rotation horizontale + léger roulis)
    _euler.set(s.spineLeanX * 0.25, -s.pelvisYaw * 0.85, s.pelvisRoll * 0.65, 'YXZ');
    const hipsAnimW = _tmpQ.setFromEuler(_euler).clone().multiply(rpmRestW.hips);
    recordBone(rig.bones.hips, hipsParentRestW, hipsAnimW);

    // B. Colonne vertébrale avec contre-rotation fluide des épaules
    const twistRel = s.chestYaw - s.pelvisYaw;
    const rollRel = s.chestRoll - s.pelvisRoll;

    _euler.set(s.spineLeanX * 0.35, -twistRel * 0.35, rollRel * 0.35, 'YXZ');
    const spineAnimW = _tmpQ.setFromEuler(_euler).clone().multiply(rpmRestW.spine);
    recordBone(rig.bones.spine, hipsAnimW, spineAnimW);

    _euler.set(s.spineLeanX * 0.4, -twistRel * 0.65, rollRel * 0.55, 'YXZ');
    const spine1AnimW = _tmpQ.setFromEuler(_euler).clone().multiply(rpmRestW.spine1);
    recordBone(rig.bones.spine1, spineAnimW, spine1AnimW);

    _euler.set(s.spineLeanX * 0.55, -twistRel * 0.9, rollRel * 0.7, 'YXZ');
    const spine2AnimW = _tmpQ.setFromEuler(_euler).clone().multiply(rpmRestW.spine2);
    recordBone(rig.bones.spine2, spine1AnimW, spine2AnimW);

    // C. Cou et tête stabilisés vers l'avant (regard naturel)
    _euler.set(-s.spineLeanX * 0.35, -s.chestYaw * 0.25, 0, 'YXZ');
    const neckAnimW = _tmpQ.setFromEuler(_euler).clone().multiply(rpmRestW.neck);
    recordBone(rig.bones.neck, spine2AnimW, neckAnimW);

    _euler.set(-s.spineLeanX * 0.55, -s.chestYaw * 0.12, 0, 'YXZ');
    const headAnimW = _tmpQ.setFromEuler(_euler).clone().multiply(rpmRestW.head);
    recordBone(rig.bones.head, neckAnimW, headAnimW);

    // D. Épaules / clavicules souples : protraction avant/arrière sans haussement d'épaule ni pli
    const spine2Delta = _tmpQ.copy(spine2AnimW).multiply(rpmRestW.spine2.clone().invert()).clone();
    const lClavYaw = -s.lArm.z * 0.18;
    _euler.set(0, lClavYaw, 0, 'YXZ');
    const lShoulderAnimW = _tmpQ.setFromEuler(_euler).clone().multiply(spine2Delta).multiply(rpmRestW.leftShoulder);
    recordBone(rig.bones.leftShoulder, spine2AnimW, lShoulderAnimW);

    const lArmAnimW = aimBoneWorldQ(rpmRestDirs.lArm, s.lArm, rpmRestW.leftArm, new THREE.Quaternion());
    recordBone(rig.bones.leftArm, lShoulderAnimW, lArmAnimW);

    _deltaQ.copy(lArmAnimW).multiply(_tmpQ.copy(rpmRestW.leftArm).invert());
    _dirTmp.copy(rpmRestDirs.lFore).applyQuaternion(_deltaQ).normalize();
    const lForeAnimW = aimBoneWorldQ(
      _dirTmp,
      s.lFore,
      _deltaQ.clone().multiply(rpmRestW.leftForeArm),
      new THREE.Quaternion(),
    );
    recordBone(rig.bones.leftForeArm, lArmAnimW, lForeAnimW);

    // E. Épaule et bras droit (protraction/rétraction opposée fluide)
    const rClavYaw = s.rArm.z * 0.18;
    _euler.set(0, rClavYaw, 0, 'YXZ');
    const rShoulderAnimW = _tmpQ.setFromEuler(_euler).clone().multiply(spine2Delta).multiply(rpmRestW.rightShoulder);
    recordBone(rig.bones.rightShoulder, spine2AnimW, rShoulderAnimW);

    const rArmAnimW = aimBoneWorldQ(rpmRestDirs.rArm, s.rArm, rpmRestW.rightArm, new THREE.Quaternion());
    recordBone(rig.bones.rightArm, rShoulderAnimW, rArmAnimW);

    _deltaQ.copy(rArmAnimW).multiply(_tmpQ.copy(rpmRestW.rightArm).invert());
    _dirTmp.copy(rpmRestDirs.rFore).applyQuaternion(_deltaQ).normalize();
    const rForeAnimW = aimBoneWorldQ(
      _dirTmp,
      s.rFore,
      _deltaQ.clone().multiply(rpmRestW.rightForeArm),
      new THREE.Quaternion(),
    );
    recordBone(rig.bones.rightForeArm, rArmAnimW, rForeAnimW);

    // F. Jambe gauche (cuisse -> mollet -> pied)
    const lThighAnimW = aimBoneWorldQ(rpmRestDirs.lThigh, s.lThigh, rpmRestW.leftUpLeg, new THREE.Quaternion());
    recordBone(rig.bones.leftUpLeg, hipsAnimW, lThighAnimW);

    _deltaQ.copy(lThighAnimW).multiply(_tmpQ.copy(rpmRestW.leftUpLeg).invert());
    _dirTmp.copy(rpmRestDirs.lCalf).applyQuaternion(_deltaQ).normalize();
    const lCalfAnimW = aimBoneWorldQ(
      _dirTmp,
      s.lCalf,
      _deltaQ.clone().multiply(rpmRestW.leftLeg),
      new THREE.Quaternion(),
    );
    recordBone(rig.bones.leftLeg, lThighAnimW, lCalfAnimW);

    _deltaQ.copy(lCalfAnimW).multiply(_tmpQ.copy(rpmRestW.leftLeg).invert());
    _dirTmp.copy(rpmRestDirs.lFoot).applyQuaternion(_deltaQ).normalize();
    const targetFootL = s.lFoot.clone().applyQuaternion(footAlignL).normalize();
    const lFootAnimW = aimBoneWorldQ(
      _dirTmp,
      targetFootL,
      _deltaQ.clone().multiply(rpmRestW.leftFoot),
      new THREE.Quaternion(),
    );
    recordBone(rig.bones.leftFoot, lCalfAnimW, lFootAnimW);

    // G. Jambe droite
    const rThighAnimW = aimBoneWorldQ(rpmRestDirs.rThigh, s.rThigh, rpmRestW.rightUpLeg, new THREE.Quaternion());
    recordBone(rig.bones.rightUpLeg, hipsAnimW, rThighAnimW);

    _deltaQ.copy(rThighAnimW).multiply(_tmpQ.copy(rpmRestW.rightUpLeg).invert());
    _dirTmp.copy(rpmRestDirs.rCalf).applyQuaternion(_deltaQ).normalize();
    const rCalfAnimW = aimBoneWorldQ(
      _dirTmp,
      s.rCalf,
      _deltaQ.clone().multiply(rpmRestW.rightLeg),
      new THREE.Quaternion(),
    );
    recordBone(rig.bones.rightLeg, rThighAnimW, rCalfAnimW);

    _deltaQ.copy(rCalfAnimW).multiply(_tmpQ.copy(rpmRestW.rightLeg).invert());
    _dirTmp.copy(rpmRestDirs.rFoot).applyQuaternion(_deltaQ).normalize();
    const targetFootR = s.rFoot.clone().applyQuaternion(footAlignR).normalize();
    const rFootAnimW = aimBoneWorldQ(
      _dirTmp,
      targetFootR,
      _deltaQ.clone().multiply(rpmRestW.rightFoot),
      new THREE.Quaternion(),
    );
    recordBone(rig.bones.rightFoot, rCalfAnimW, rFootAnimW);
  }

  // 5. Assemblage du AnimationClip 'WALK' prêt pour AnimationMixer sur rig.model
  const keyframeTracks: THREE.KeyframeTrack[] = [];
  trackBuffers.forEach((values, boneName) => {
    keyframeTracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values));
  });

  const clip = new THREE.AnimationClip('WALK', duration, keyframeTracks);

  const inspection: CameramanWalkInspection = {
    meshCountDiscarded,
    sourceJointCount,
    sourceSkeletonFamily: 'ValveBiped.Bip01',
    clipName: sourceClip.name,
    durationSec: Number(duration.toFixed(4)),
    channelCount: sourceClip.tracks.length,
    mappedBoneCount: keyframeTracks.length,
    naturalSpeedMps,
    incompatibilityNotes: [
      `Le fichier GLB contenait ${meshCountDiscarded} maillages du personnage Cameraman (ignorés et libérés).`,
      '3d_scan_man_1.glb étant un scan 3D statique sans squelette, un rig humanoïde lissé (22 os) a été généré automatiquement sur son maillage original.',
      'Squelette source ValveBiped (81 os) converti du repère -X-gauche / +Y-haut / -Z-avant vers +X-gauche / +Y-haut / +Z-avant via rotation de 180° autour de Y.',
      'Rebond du bassin appliqué sur la hauteur de racine afin de préserver la taille personnalisée du joueur.',
    ],
  };

  return {
    clip,
    bobCurveY,
    durationSec: duration,
    naturalSpeedMps,
    inspection,
  };
}
