import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  HEIGHT_LIMITS,
  resolveBodyBuild,
  resolveMaleHairTint,
  resolveMaleSkinTint,
  type CharacterProfile,
} from '../utils/characterConfig';
import { computeHumanGaitPose } from './humanGait';
import { createCachedGlbFetcher, resolvePublicModelUrl } from './glbLoaderUtils';
import {
  DEFAULT_MALE_ANATOMY_LANDMARKS,
  loadMaleAnatomyLandmarks,
  type MaleAnatomyLandmarks,
  type MaleSkeletonSource,
} from './maleAnatomySkeleton';
import { buildAutoRiggedScanMan } from './scanManAutoRig';
import {
  createSkinToneRecolorController,
  type SkinToneRecolorController,
} from './skinToneRecolor';

export const OFFICIAL_MALE_GLB_URL =
  'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/3d_scan_man_1.glb';

const maleGlbFetcher = createCachedGlbFetcher(
  [resolvePublicModelUrl('3d_scan_man_1.glb'), OFFICIAL_MALE_GLB_URL],
  'modèle masculin 3D',
  45000,
);

/**
 * Lance immédiatement le téléchargement et la mise en cache binaire du modèle masculin
 * (local en priorité puis miroir GitHub) sans nécessiter de contexte WebGL.
 */
export function preloadMaleAvatarBuffer(): Promise<ArrayBuffer> {
  return maleGlbFetcher.load();
}

function loadAnatomyWithTimeout(targetMeters: number, timeoutMs = 6000) {
  return Promise.race([
    loadMaleAnatomyLandmarks(targetMeters),
    new Promise<{ landmarks: MaleAnatomyLandmarks; source: MaleSkeletonSource }>((resolve) =>
      globalThis.setTimeout(
        () =>
          resolve({
            landmarks: { ...DEFAULT_MALE_ANATOMY_LANDMARKS },
            source: 'anatomical-fallback',
          }),
        timeoutMs,
      ),
    ),
  ]);
}

function parseGlb(buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    // Cloner le buffer pour que chaque appel à parse possède son propre ArrayBuffer intact
    loader.parse(buffer.slice(0), '', resolve, reject);
  });
}

interface OriginalMaterialState {
  color: THREE.Color;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
}

export interface MaleGlbRig {
  root: THREE.Group;
  model: THREE.Object3D;
  baseHeightCm: number;
  bones: {
    hips: THREE.Object3D | null;
    spine: THREE.Object3D | null;
    spine1: THREE.Object3D | null;
    spine2: THREE.Object3D | null;
    neck: THREE.Object3D | null;
    head: THREE.Object3D | null;
    leftShoulder: THREE.Object3D | null;
    rightShoulder: THREE.Object3D | null;
    leftArm: THREE.Object3D | null;
    rightArm: THREE.Object3D | null;
    leftForeArm: THREE.Object3D | null;
    rightForeArm: THREE.Object3D | null;
    leftUpLeg: THREE.Object3D | null;
    rightUpLeg: THREE.Object3D | null;
    leftLeg: THREE.Object3D | null;
    rightLeg: THREE.Object3D | null;
    leftFoot: THREE.Object3D | null;
    rightFoot: THREE.Object3D | null;
    leftEye: THREE.Object3D | null;
    rightEye: THREE.Object3D | null;
  };
  restQuats: Map<THREE.Object3D, THREE.Quaternion>;
  restWorldQuats: Map<THREE.Object3D, THREE.Quaternion>;
  parentRestWorldQuatInvs: Map<THREE.Object3D, THREE.Quaternion>;
  restScales: Map<THREE.Object3D, THREE.Vector3>;
  leftArmRelaxWorldQ: THREE.Quaternion;
  rightArmRelaxWorldQ: THREE.Quaternion;
  skinMaterials: THREE.MeshStandardMaterial[];
  hairMaterials: THREE.MeshStandardMaterial[];
  skinRecolor: SkinToneRecolorController | null;
  originalMatStates: Map<THREE.MeshStandardMaterial, OriginalMaterialState>;
  armRelaxAngleRad: number;
  skeletonSource: MaleSkeletonSource;
  anatomy: MaleAnatomyLandmarks;
  dispose: () => void;
}

const _colorTemp = new THREE.Color();
const _silverColor = new THREE.Color('#c8ced8');
const _eulerTemp = new THREE.Euler();
const _quatDelta = new THREE.Quaternion();
const _quatComposed = new THREE.Quaternion();
const _quatTmp2 = new THREE.Quaternion();
const _vecScale = new THREE.Vector3();
const _axisX = new THREE.Vector3(1, 0, 0);

function findBone(root: THREE.Object3D, prefix: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found) return;
    if (obj.name === prefix || obj.name.startsWith(`${prefix}_`)) {
      found = obj;
    }
  });
  return found;
}

/**
 * Charge le nouveau modèle GLB officiel masculin (3d_scan_man_1.glb) via GLTFLoader.
 * Ce scan 3D statique (0 os, 0 animation) est automatiquement équipé d’un squelette
 * humanoïde complet (22 os) avec poids de skinning lissés tout en conservant
 * intégralement ses matériaux, textures, vêtements et proportions originales.
 */
export async function loadOfficialMaleGlbRig(
  maxAnisotropy: number,
  enableShadows: boolean,
  onProgress?: (fraction: number | null) => void,
): Promise<MaleGlbRig> {
  const targetMeters = HEIGHT_LIMITS.male.default / 100; // 1.82 m
  const [buffer, skeletonData] = await Promise.all([
    maleGlbFetcher.load(onProgress),
    loadAnatomyWithTimeout(targetMeters, 6000),
  ]);
  let gltf: GLTF;
  try {
    gltf = await parseGlb(buffer);
  } catch (err) {
    maleGlbFetcher.invalidate();
    throw err;
  }

  const autoRig = buildAutoRiggedScanMan(
    gltf,
    targetMeters,
    maxAnisotropy,
    enableShadows,
    skeletonData.landmarks,
  );
  const model = autoRig.model;
  // Empêche le disparition du SkinnedMesh lors des rotations/zooms/changements d'échelle
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.frustumCulled = false;
    }
  });

  const root = new THREE.Group();
  root.name = 'official_male_glb_root';
  root.add(model);
  root.updateMatrixWorld(true);

  const skinMaterials: THREE.MeshStandardMaterial[] = [];
  const hairMaterials: THREE.MeshStandardMaterial[] = [];
  const originalMatStates = new Map<THREE.MeshStandardMaterial, OriginalMaterialState>();
  let primaryMat: THREE.MeshStandardMaterial | null = null;
  autoRig.materials.forEach((raw) => {
    const mat = raw as THREE.MeshStandardMaterial;
    if (!primaryMat && mat.map) primaryMat = mat;
    originalMatStates.set(mat, {
      color: mat.color ? mat.color.clone() : new THREE.Color('#ffffff'),
      roughness: typeof mat.roughness === 'number' ? mat.roughness : 0.7,
      metalness: typeof mat.metalness === 'number' ? mat.metalness : 0,
      envMapIntensity: typeof mat.envMapIntensity === 'number' ? mat.envMapIntensity : 0.72,
    });
  });
  const skinRecolor = createSkinToneRecolorController(
    primaryMat,
    autoRig.skinnedMesh.geometry ?? null,
    'male',
  );

  const bones = {
    hips: autoRig.bones.hips as THREE.Object3D | null,
    spine: autoRig.bones.spine as THREE.Object3D | null,
    spine1: autoRig.bones.spine1 as THREE.Object3D | null,
    spine2: autoRig.bones.spine2 as THREE.Object3D | null,
    neck: autoRig.bones.neck as THREE.Object3D | null,
    head: autoRig.bones.head as THREE.Object3D | null,
    leftShoulder: autoRig.bones.leftShoulder as THREE.Object3D | null,
    rightShoulder: autoRig.bones.rightShoulder as THREE.Object3D | null,
    leftArm: autoRig.bones.leftArm as THREE.Object3D | null,
    rightArm: autoRig.bones.rightArm as THREE.Object3D | null,
    leftForeArm: autoRig.bones.leftForeArm as THREE.Object3D | null,
    rightForeArm: autoRig.bones.rightForeArm as THREE.Object3D | null,
    leftUpLeg: autoRig.bones.leftUpLeg as THREE.Object3D | null,
    rightUpLeg: autoRig.bones.rightUpLeg as THREE.Object3D | null,
    leftLeg: autoRig.bones.leftLeg as THREE.Object3D | null,
    rightLeg: autoRig.bones.rightLeg as THREE.Object3D | null,
    leftFoot: autoRig.bones.leftFoot as THREE.Object3D | null,
    rightFoot: autoRig.bones.rightFoot as THREE.Object3D | null,
    leftEye: findBone(model, 'LeftEye'),
    rightEye: findBone(model, 'RightEye'),
  };

  // Sauvegarde des rotations locales + repères monde (dans le repère du root) pour zéro dérive
  const restQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const restWorldQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  const parentRestWorldQuatInvs = new Map<THREE.Object3D, THREE.Quaternion>();
  const restScales = new Map<THREE.Object3D, THREE.Vector3>();
  Object.values(bones).forEach((b) => {
    if (!b) return;
    restQuats.set(b, b.quaternion.clone());
    const wq = b.getWorldQuaternion(new THREE.Quaternion());
    restWorldQuats.set(b, wq);
    const pwq = b.parent
      ? b.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
      : new THREE.Quaternion();
    parentRestWorldQuatInvs.set(b, pwq);
    restScales.set(b, b.scale.clone());
  });

  // Sur 3d_scan_man_1.glb, les bras pendent déjà naturellement le long du corps :
  // pas de rotation forcée vers l’intérieur afin de préserver la silhouette d’origine.
  const leftArmRelaxWorldQ = new THREE.Quaternion();
  const rightArmRelaxWorldQ = new THREE.Quaternion();
  const armRelaxAngleRad = 0;

  return {
    root,
    model,
    baseHeightCm: HEIGHT_LIMITS.male.default,
    bones,
    restQuats,
    restWorldQuats,
    parentRestWorldQuatInvs,
    restScales,
    leftArmRelaxWorldQ,
    rightArmRelaxWorldQ,
    skinMaterials,
    hairMaterials,
    skinRecolor,
    originalMatStates,
    armRelaxAngleRad,
    skeletonSource: skeletonData.source,
    anatomy: skeletonData.landmarks,
    dispose: () => {
      skinRecolor?.dispose();
      autoRig.geometries.forEach((g) => g.dispose());
      autoRig.materials.forEach((m) => m.dispose());
      autoRig.textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Applique uniquement les options de personnalisation réellement compatibles avec le GLB :
 * - Teinte de peau multiplicative (original = #ffffff => 100% texture d'origine intacte)
 * - Teinte de cheveux multiplicative (original = #ffffff => 100% texture d'origine intacte)
 * - Taille globale uniforme (pieds ancrés à y = 0, proportions d'origine respectées)
 * - Morphologie subtile via les os du torse/épaules/hanches avec compensation cou/tête
 * - Âge (légère rugosité peau, subtile nuance poivre et sel > 46 ans, posture subtile > 44 ans)
 */
export function applyMaleGlbProfile(rig: MaleGlbRig, profile: CharacterProfile): void {
  const skinOpt = resolveMaleSkinTint(profile.skinToneId);
  const hairOpt = resolveMaleHairTint(profile.hairColorId);
  const buildOpt = resolveBodyBuild(profile.buildId);
  const ageFactor = Math.max(0, Math.min(1, (profile.age - 18) / (65 - 18)));

  // 1. Teinte de peau sélective sur la texture d'origine (protège vêtements, barbe et cheveux)
  rig.skinRecolor?.applySkinTone(skinOpt);
  rig.skinMaterials.forEach((mat) => {
    const orig = rig.originalMatStates.get(mat);
    if (!orig) return;
    _colorTemp.copy(orig.color).multiply(new THREE.Color(skinOpt.tintHex));
    if (profile.age > 40) {
      const m = Math.min(0.06, ((profile.age - 40) / 25) * 0.06);
      _colorTemp.lerp(new THREE.Color('#b89b88'), m);
    }
    mat.color.copy(_colorTemp);
    mat.roughness = Math.min(0.95, orig.roughness + ageFactor * 0.14);
  });

  // 2. Teinte de cheveux multiplicative (gain HDR calibré hors "Originale") + poivre et sel subtil après 46 ans
  const silverBlend = profile.age > 46 ? Math.min(0.32, ((profile.age - 46) / 19) * 0.32) : 0;
  const hairGain = hairOpt.gain ?? 1.0;
  rig.hairMaterials.forEach((mat) => {
    const orig = rig.originalMatStates.get(mat);
    if (!orig) return;
    _colorTemp.copy(orig.color).multiply(new THREE.Color(hairOpt.tintHex));
    if (hairGain !== 1.0) {
      _colorTemp.multiplyScalar(hairGain);
    }
    if (silverBlend > 0) {
      _colorTemp.lerp(_silverColor, silverBlend);
      // Léger relèvement pour rendre la nuance poivre et sel perceptible sur cheveux sombres
      if (hairOpt.id === 'original' || hairOpt.id === 'noir') {
        _colorTemp.multiplyScalar(1 + silverBlend * 2.1);
      }
    }
    mat.color.copy(_colorTemp);
  });

  // 3. Morphologie subtile (buildId 'athletic' = Originale => échelles 1.0 intactes)
  const isOriginalBuild = profile.buildId === 'athletic';
  const torsoX = isOriginalBuild ? 1 : 1 + (buildOpt.chestScale - 1) * 0.42;
  const torsoZ = isOriginalBuild ? 1 : 1 + (buildOpt.waistScale - 1) * 0.45;
  const hipX = isOriginalBuild ? 1 : 1 + (buildOpt.hipScale - 1) * 0.38;
  const hipZ = isOriginalBuild ? 1 : 1 + (buildOpt.hipScale - 1) * 0.42;
  const limbScale = isOriginalBuild ? 1 : 1 + (buildOpt.limbScale - 1) * 0.25;

  const setScaled = (bone: THREE.Object3D | null, sx: number, sy: number, sz: number) => {
    if (!bone) return;
    const rest = rig.restScales.get(bone);
    if (!rest) return;
    _vecScale.set(rest.x * sx, rest.y * sy, rest.z * sz);
    bone.scale.copy(_vecScale);
  };

  setScaled(rig.bones.hips, hipX, 1, hipZ);
  setScaled(rig.bones.spine, torsoX / hipX, 1, torsoZ / hipZ);
  setScaled(rig.bones.spine2, 1 + (torsoX - 1) * 0.25, 1, 1);

  // Compensation stricte du cou et de la tête pour ne jamais les déformer
  const invX = 1 / (hipX * (torsoX / hipX) * (1 + (torsoX - 1) * 0.25));
  const invZ = 1 / (hipZ * (torsoZ / hipZ));
  setScaled(rig.bones.neck, invX, 1, invZ);
  setScaled(rig.bones.head, 1, 1, 1);

  // Légère adaptation des cuisses et bras
  setScaled(rig.bones.leftUpLeg, limbScale / hipX, 1, limbScale / hipZ);
  setScaled(rig.bones.rightUpLeg, limbScale / hipX, 1, limbScale / hipZ);

  // 4. Taille uniforme globale (conserve 100% les proportions originales, pieds ancrés à y = 0)
  const heightRatio = profile.heightCm / rig.baseHeightCm;
  rig.root.scale.setScalar(heightRatio);
  rig.root.position.y = 0;
}

/**
 * Applique une rotation exprimée dans le repère du personnage (+Z avant, +Y haut, +X côté)
 * afin d'être strictement indépendant des axes locaux de chaque os du GLB.
 */
function applyRootBoneOffset(
  rig: MaleGlbRig,
  bone: THREE.Object3D | null,
  rx: number,
  ry: number,
  rz: number,
  preWorldQ?: THREE.Quaternion,
) {
  if (!bone) return;
  const restW = rig.restWorldQuats.get(bone);
  const parentWInv = rig.parentRestWorldQuatInvs.get(bone);
  if (!restW || !parentWInv) return;

  _eulerTemp.set(rx, ry, rz, 'YXZ');
  _quatDelta.setFromEuler(_eulerTemp);

  if (preWorldQ) {
    // Applique d'abord la détente anatomique du bras, puis le balancement de marche
    _quatComposed.copy(_quatDelta).multiply(preWorldQ).multiply(restW);
  } else {
    _quatComposed.copy(_quatDelta).multiply(restW);
  }

  bone.quaternion.copy(parentWInv).multiply(_quatComposed);
}

/**
 * Applique une rotation de charnière (coude / genou) autour de l'axe X du personnage,
 * après prise en compte de la détente de l'os parent.
 */
function applyHingeBoneOffset(
  rig: MaleGlbRig,
  bone: THREE.Object3D | null,
  rx: number,
  parentRelaxQ?: THREE.Quaternion,
) {
  if (!bone) return;
  const restW = rig.restWorldQuats.get(bone);
  const parentWInv = rig.parentRestWorldQuatInvs.get(bone);
  if (!restW || !parentWInv) return;

  _quatDelta.setFromAxisAngle(_axisX, rx);
  if (parentRelaxQ) {
    // Le repère local enfant est hérité de parentRelaxQ : on compense sa rotation propre
    _quatTmp2.copy(parentRelaxQ).invert();
    _quatComposed.copy(_quatTmp2).multiply(_quatDelta).multiply(parentRelaxQ).multiply(restW);
  } else {
    _quatComposed.copy(_quatDelta).multiply(restW);
  }
  bone.quaternion.copy(parentWInv).multiply(_quatComposed);
}

/**
 * Animation d'attente subtile et fluide sur le squelette Ready Player Me réel
 * (respiration, léger balancement de tête, bras naturellement relâchés le long du corps).
 */
export function updateMaleGlbAnimation(
  rig: MaleGlbRig,
  elapsedSec: number,
  age: number,
): void {
  const breath = Math.sin(elapsedSec * 1.55);
  const sway = Math.sin(elapsedSec * 0.68);
  const agePosture = Math.max(0, (age - 44) / 21) * 0.045;

  applyRootBoneOffset(rig, rig.bones.hips, 0, 0, 0);
  applyRootBoneOffset(rig, rig.bones.spine, agePosture + breath * 0.01, 0, 0);
  applyRootBoneOffset(rig, rig.bones.spine1, breath * 0.012, 0, 0);
  applyRootBoneOffset(rig, rig.bones.spine2, breath * 0.008, sway * 0.014, 0);
  applyRootBoneOffset(rig, rig.bones.neck, 0, 0, 0);
  applyRootBoneOffset(
    rig,
    rig.bones.head,
    -agePosture * 0.6 + Math.sin(elapsedSec * 0.85) * 0.016,
    sway * 0.05,
    0,
  );
  applyRootBoneOffset(rig, rig.bones.leftShoulder, 0, 0, breath * 0.006);
  applyRootBoneOffset(rig, rig.bones.rightShoulder, 0, 0, -breath * 0.006);

  // Jambes au repos
  applyRootBoneOffset(rig, rig.bones.leftUpLeg, 0, 0, 0);
  applyRootBoneOffset(rig, rig.bones.rightUpLeg, 0, 0, 0);
  applyHingeBoneOffset(rig, rig.bones.leftLeg, 0);
  applyHingeBoneOffset(rig, rig.bones.rightLeg, 0);
  applyHingeBoneOffset(rig, rig.bones.leftFoot, 0);
  applyHingeBoneOffset(rig, rig.bones.rightFoot, 0);

  // Bras naturellement relâchés et légèrement écartés du jean + légère flexion de coude
  applyRootBoneOffset(
    rig,
    rig.bones.leftArm,
    breath * 0.01,
    0,
    0.055,
    rig.leftArmRelaxWorldQ,
  );
  applyRootBoneOffset(
    rig,
    rig.bones.rightArm,
    breath * 0.01,
    0,
    -0.055,
    rig.rightArmRelaxWorldQ,
  );
  applyHingeBoneOffset(rig, rig.bones.leftForeArm, -0.18, rig.leftArmRelaxWorldQ);
  applyHingeBoneOffset(rig, rig.bones.rightForeArm, -0.18, rig.rightArmRelaxWorldQ);
  rig.root.position.y = 0;
}

/**
 * Cycle de marche / sprint humain articulé complet (bassin, buste, tête,
 * épaules, coudes, hanches, genoux et chevilles) dans le repère exact du personnage.
 */
export function updateMaleGaitAnimation(
  rig: MaleGlbRig,
  cyclePhase: number,
  elapsedSec: number,
  moveBlend: number,
  sprintBlend: number,
  age: number,
): void {
  const pose = computeHumanGaitPose(cyclePhase, elapsedSec, moveBlend, sprintBlend, age);

  // Bassin : rotation légère et déhanché subtil
  applyRootBoneOffset(rig, rig.bones.hips, 0, pose.hipTwistY, pose.hipSwayX * 1.1);

  // Colonne vertébrale répartie sur 3 os pour un buste organique (+Z = penche en avant)
  applyRootBoneOffset(rig, rig.bones.spine, pose.torsoLeanX * 0.45, pose.torsoTwistY * 0.35, 0);
  applyRootBoneOffset(rig, rig.bones.spine1, pose.torsoLeanX * 0.32, pose.torsoTwistY * 0.35, 0);
  applyRootBoneOffset(rig, rig.bones.spine2, pose.torsoLeanX * 0.23, pose.torsoTwistY * 0.3, 0);
  applyRootBoneOffset(rig, rig.bones.neck, 0, 0, 0);

  // Tête stabilisée regardant droit devant
  applyRootBoneOffset(rig, rig.bones.head, pose.headPitchX, pose.headCounterYawY, 0);
  // Épaules / clavicules souples en rotation avant/arrière (zéro haussement en triangle)
  applyRootBoneOffset(
    rig,
    rig.bones.leftShoulder,
    0,
    -pose.leftShoulderX * 0.18,
    0,
  );
  applyRootBoneOffset(
    rig,
    rig.bones.rightShoulder,
    0,
    pose.rightShoulderX * 0.18,
    0,
  );

  // Jambes : règle main droite autour de +X du modèle (- = avant +Z, + = arrière -Z)
  applyRootBoneOffset(rig, rig.bones.leftUpLeg, pose.leftHipX, 0, 0);
  applyRootBoneOffset(rig, rig.bones.rightUpLeg, pose.rightHipX, 0, 0);
  applyHingeBoneOffset(rig, rig.bones.leftLeg, pose.leftKneeX);
  applyHingeBoneOffset(rig, rig.bones.rightLeg, pose.rightKneeX);
  applyHingeBoneOffset(rig, rig.bones.leftFoot, -pose.leftAnkleX * 0.7);
  applyHingeBoneOffset(rig, rig.bones.rightFoot, -pose.rightAnkleX * 0.7);

  // Bras : dégagement latéral discret et naturel + balancement ample avant/arrière opposé aux jambes
  const armClearance = (0.06 + 0.04 * sprintBlend) * moveBlend;
  applyRootBoneOffset(
    rig,
    rig.bones.leftArm,
    -pose.leftShoulderX,
    0,
    armClearance,
    rig.leftArmRelaxWorldQ,
  );
  applyRootBoneOffset(
    rig,
    rig.bones.rightArm,
    -pose.rightShoulderX,
    0,
    -armClearance,
    rig.rightArmRelaxWorldQ,
  );
  applyHingeBoneOffset(rig, rig.bones.leftForeArm, -pose.leftElbowX * 0.85, rig.leftArmRelaxWorldQ);
  applyHingeBoneOffset(rig, rig.bones.rightForeArm, -pose.rightElbowX * 0.85, rig.rightArmRelaxWorldQ);

  // Oscillation verticale naturelle du centre de gravité
  rig.root.position.y = Math.max(0, pose.hipBobY + 0.015 * moveBlend);
}

const _blendQuats = new Map<THREE.Object3D, THREE.Quaternion>();

/**
 * Mélange fluide entre la posture IDLE, le clip WALK retargeté depuis cameraman_walking.glb
 * (piloté par AnimationMixer) et la posture SPRINT sans aucun à-coup ni téléportation osseuse.
 */
export function updateMaleGlbWithWalkClip(
  rig: MaleGlbRig,
  mixer: THREE.AnimationMixer,
  walkAction: THREE.AnimationAction,
  dt: number,
  walkTimeScale: number,
  walkBobY: number,
  cyclePhase: number,
  elapsedSec: number,
  moveBlend: number,
  sprintBlend: number,
  age: number,
): void {
  const m = Math.max(0, Math.min(1, moveBlend));
  const s = Math.max(0, Math.min(1, sprintBlend)) * m;

  // 1. Calculer la posture procédurale de base (IDLE lorsque m = 0, SPRINT lorsque s > 0)
  if (s > 0.005) {
    updateMaleGaitAnimation(rig, cyclePhase, elapsedSec, m, s / Math.max(0.001, m), age);
  } else {
    updateMaleGlbAnimation(rig, elapsedSec, age);
  }
  const baseY = rig.root.position.y;

  // Poids du clip de marche officiel : 100 % pendant la marche, fondu vers 0 à l'arrêt et au sprint
  const walkWeight = Math.max(0, Math.min(1, m * (1 - s)));
  if (walkWeight <= 0.005) {
    walkAction.timeScale = 0;
    return;
  }

  // Sauvegarde des quaternions de base (IDLE / SPRINT) pour SLERP propre
  Object.values(rig.bones).forEach((b) => {
    if (!b) return;
    let buf = _blendQuats.get(b);
    if (!buf) {
      buf = new THREE.Quaternion();
      _blendQuats.set(b, buf);
    }
    buf.copy(b.quaternion);
  });

  // 2. Avancer AnimationMixer uniquement sur le clip cameraman_walking.glb
  walkAction.timeScale = walkTimeScale;
  walkAction.setEffectiveWeight(1);
  mixer.update(dt);

  // 3. Interpoler chaque articulation entre IDLE/SPRINT et le clip WALK retargeté
  if (walkWeight < 0.995) {
    Object.values(rig.bones).forEach((b) => {
      if (!b) return;
      const baseQ = _blendQuats.get(b);
      if (baseQ) {
        // Copier la cible WALK avant slerpQuaternions car Three.js fait `this.copy(qa).slerp(qb, t)`
        _quatTmp2.copy(b.quaternion);
        b.quaternion.slerpQuaternions(baseQ, _quatTmp2, walkWeight);
      }
    });
  }

  rig.root.position.y = baseY * (1 - walkWeight) + walkBobY * walkWeight;
}

export interface MaleBodyActionState {
  /** 0..1 : accroupissement fluide avec genoux fléchis et pieds à plat */
  crouchBlend: number;
  /** 0..1 : phase aérienne du saut */
  airBlend: number;
  /** Vitesse verticale en m/s (+ montée, - descente) */
  verticalVel: number;
  /** 0..1 : amorti souple à l'atterrissage */
  landImpact: number;
  /** -1..+1 : inclinaison latérale lors des virages / changements de direction */
  turnLean: number;
}

function applyAdditiveWorldOffset(
  rig: MaleGlbRig,
  bone: THREE.Object3D | null,
  rx: number,
  ry: number,
  rz: number,
): void {
  if (!bone) return;
  if (Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4 && Math.abs(rz) < 1e-4) return;
  const restW = rig.restWorldQuats.get(bone);
  const parentWInv = rig.parentRestWorldQuatInvs.get(bone);
  if (!restW || !parentWInv) return;

  // Récupérer la rotation actuelle relative au repos monde, puis y superposer le delta anatomique
  _eulerTemp.set(rx, ry, rz, 'YXZ');
  _quatDelta.setFromEuler(_eulerTemp);
  _quatTmp2.copy(parentWInv).invert().multiply(bone.quaternion);
  _quatComposed.copy(_quatDelta).multiply(_quatTmp2);
  bone.quaternion.copy(parentWInv).multiply(_quatComposed);
}

/**
 * Superpose proprement les postures dynamiques demandées (accroupissement, saut,
 * descente/atterrissage, inclinaison en virage) sur l'état IDLE / WALK / SPRINT courant
 * tout en préservant l'écartement naturel des mains hors des hanches et des cuisses.
 */
export function applyMaleBodyActionPose(
  rig: MaleGlbRig,
  actions: MaleBodyActionState,
): void {
  const crouch = Math.max(0, Math.min(1, actions.crouchBlend));
  const air = Math.max(0, Math.min(1, actions.airBlend));
  const land = Math.max(0, Math.min(1, actions.landImpact));
  const lean = Math.max(-1, Math.min(1, actions.turnLean));

  // 1. Inclinaison organique lors des virages / changements de direction
  if (Math.abs(lean) > 0.005) {
    applyAdditiveWorldOffset(rig, rig.bones.hips, 0, lean * 0.06, -lean * 0.09);
    applyAdditiveWorldOffset(rig, rig.bones.spine1, 0, lean * 0.08, -lean * 0.08);
    applyAdditiveWorldOffset(rig, rig.bones.head, 0, lean * 0.16, lean * 0.06);
  }

  // Longueurs réelles de cuisse et tibia extraites de male_human_skeleton_-_zbrush_-_anatomy_study.glb
  const scaledHeightM = (rig.baseHeightCm / 100) * Math.max(0.5, rig.root.scale.y || 1);
  const thighLen = Math.max(
    0.25,
    (rig.anatomy.hipJointY - rig.anatomy.kneeY) * scaledHeightM,
  );
  const shinLen = Math.max(
    0.25,
    (rig.anatomy.kneeY - rig.anatomy.ankleY) * scaledHeightM,
  );

  // 2. Posture accroupie (pieds strictement à plat sur l'asphalte, zéro enfoncement)
  if (crouch > 0.005) {
    const pelvisPitch = 0.16 * crouch;
    const thighWorld = 0.76 * crouch;
    const shinWorld = 0.76 * crouch;

    applyAdditiveWorldOffset(rig, rig.bones.hips, pelvisPitch, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.spine, 0.12 * crouch, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.spine1, 0.11 * crouch, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.spine2, 0.07 * crouch, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.head, -0.46 * crouch, 0, 0);

    // Compensation exacte du bassin sur la cuisse -> genou -> cheville pour semelles à plat
    const upLegDelta = -(pelvisPitch + thighWorld);
    const kneeDelta = thighWorld + shinWorld;
    const footDelta = -shinWorld;
    applyAdditiveWorldOffset(rig, rig.bones.leftUpLeg, upLegDelta, 0, 0.07 * crouch);
    applyAdditiveWorldOffset(rig, rig.bones.rightUpLeg, upLegDelta, 0, -0.07 * crouch);
    applyAdditiveWorldOffset(rig, rig.bones.leftLeg, kneeDelta, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.rightLeg, kneeDelta, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.leftFoot, footDelta, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.rightFoot, footDelta, 0, 0);

    // Bras détachés et naturellement fléchis devant pour l'équilibre hors des cuisses
    applyAdditiveWorldOffset(rig, rig.bones.leftArm, -0.56 * crouch, 0, 0.18 * crouch);
    applyAdditiveWorldOffset(rig, rig.bones.rightArm, -0.56 * crouch, 0, -0.18 * crouch);
    applyAdditiveWorldOffset(rig, rig.bones.leftForeArm, -0.58 * crouch, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.rightForeArm, -0.58 * crouch, 0, 0);

    // Abaissement vertical exact calculé par trigonométrie (marge de sécurité 0.88 pour ne jamais traverser la route)
    const crouchDrop =
      (thighLen * (1 - Math.cos(thighWorld)) + shinLen * (1 - Math.cos(shinWorld))) * 0.88;
    rig.root.position.y -= crouchDrop;
  }

  // 3. Saut (impulsion asymétrique -> descente équilibrée prête à l'atterrissage)
  if (air > 0.005) {
    const rise = THREE.MathUtils.clamp((actions.verticalVel + 2.5) / 8.0, 0, 1);
    const fall = 1 - rise;

    applyAdditiveWorldOffset(
      rig,
      rig.bones.spine,
      (-0.08 * rise + 0.14 * fall) * air,
      0,
      0,
    );
    applyAdditiveWorldOffset(
      rig,
      rig.bones.head,
      (0.06 * rise - 0.1 * fall) * air,
      0,
      0,
    );

    // Jambe avant groupée à la montée, deux jambes fléchies prêtes à amortir à la descente
    applyAdditiveWorldOffset(
      rig,
      rig.bones.leftUpLeg,
      (-0.56 * rise - 0.34 * fall) * air,
      0,
      0.06 * air,
    );
    applyAdditiveWorldOffset(
      rig,
      rig.bones.leftLeg,
      (0.92 * rise + 0.62 * fall) * air,
      0,
      0,
    );
    applyAdditiveWorldOffset(
      rig,
      rig.bones.leftFoot,
      (0.24 * rise - 0.18 * fall) * air,
      0,
      0,
    );

    applyAdditiveWorldOffset(
      rig,
      rig.bones.rightUpLeg,
      (0.22 * rise - 0.28 * fall) * air,
      0,
      -0.06 * air,
    );
    applyAdditiveWorldOffset(
      rig,
      rig.bones.rightLeg,
      (0.52 * rise + 0.56 * fall) * air,
      0,
      0,
    );
    applyAdditiveWorldOffset(
      rig,
      rig.bones.rightFoot,
      (0.32 * rise - 0.18 * fall) * air,
      0,
      0,
    );

    // Bras dynamiques ouverts sur les côtés pour l'équilibre en l'air
    const armOut = (0.28 * rise + 0.42 * fall) * air;
    applyAdditiveWorldOffset(
      rig,
      rig.bones.leftArm,
      (-0.68 * rise - 0.36 * fall) * air,
      0,
      armOut,
    );
    applyAdditiveWorldOffset(
      rig,
      rig.bones.rightArm,
      (-0.46 * rise - 0.36 * fall) * air,
      0,
      -armOut,
    );
    applyAdditiveWorldOffset(rig, rig.bones.leftForeArm, -0.68 * air, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.rightForeArm, -0.68 * air, 0, 0);
  }

  // 4. Amorti souple à l'atterrissage (abaissement exact selon longueurs osseuses)
  if (land > 0.005) {
    const landAngle = 0.44 * land;
    applyAdditiveWorldOffset(rig, rig.bones.spine, 0.16 * land, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.head, -0.16 * land, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.leftUpLeg, -landAngle, 0, 0.04 * land);
    applyAdditiveWorldOffset(rig, rig.bones.rightUpLeg, -landAngle, 0, -0.04 * land);
    applyAdditiveWorldOffset(rig, rig.bones.leftLeg, landAngle * 2, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.rightLeg, landAngle * 2, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.leftFoot, -landAngle, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.rightFoot, -landAngle, 0, 0);
    applyAdditiveWorldOffset(rig, rig.bones.leftArm, -0.22 * land, 0, 0.18 * land);
    applyAdditiveWorldOffset(rig, rig.bones.rightArm, -0.22 * land, 0, -0.18 * land);
    const landDrop =
      (thighLen * (1 - Math.cos(landAngle)) + shinLen * (1 - Math.cos(landAngle))) * 0.88;
    rig.root.position.y -= landDrop;
  }
}
