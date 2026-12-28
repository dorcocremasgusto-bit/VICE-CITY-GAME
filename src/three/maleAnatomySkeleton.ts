import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createCachedGlbFetcher } from './glbLoaderUtils';

export const MALE_ANATOMY_SKELETON_GLB_URL =
  'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/male_human_skeleton_-_zbrush_-_anatomy_study.glb';

export type MaleSkeletonSource = 'male_human_skeleton_glb' | 'anatomical-fallback';

/**
 * Repères anatomiques normalisés (hauteur = 1.0 = H, repère +X gauche, +Y haut, +Z avant)
 * extraits directement de male_human_skeleton_-_zbrush_-_anatomy_study.glb.
 */
export interface MaleAnatomyLandmarks {
  hipsY: number;
  hipsZ: number;
  spineY: number;
  spineZ: number;
  spine1Y: number;
  spine1Z: number;
  spine2Y: number;
  spine2Z: number;
  neckY: number;
  neckZ: number;
  skullY: number;
  skullZ: number;
  shoulderY: number;
  shoulderHalfX: number;
  elbowY: number;
  wristY: number;
  hipJointY: number;
  hipJointHalfX: number;
  kneeY: number;
  kneeHalfX: number;
  ankleY: number;
  ankleHalfX: number;
  toeY: number;
  toeForwardZ: number;
}

/**
 * Valeurs anatomiques mesurées directement sur male_human_skeleton_-_zbrush_-_anatomy_study.glb
 * (utilisées comme repli hors ligne ou en test unitaire sans réseau).
 */
export const DEFAULT_MALE_ANATOMY_LANDMARKS: MaleAnatomyLandmarks = {
  hipsY: 0.512,
  hipsZ: -0.051,
  spineY: 0.585,
  spineZ: -0.069,
  spine1Y: 0.666,
  spine1Z: -0.067,
  spine2Y: 0.754,
  spine2Z: -0.053,
  neckY: 0.839,
  neckZ: -0.081,
  skullY: 0.913,
  skullZ: 0.0,
  shoulderY: 0.807,
  shoulderHalfX: 0.162,
  elbowY: 0.636,
  wristY: 0.5,
  hipJointY: 0.486,
  hipJointHalfX: 0.093,
  kneeY: 0.282,
  kneeHalfX: 0.083,
  ankleY: 0.066,
  ankleHalfX: 0.075,
  toeY: 0.008,
  toeForwardZ: 0.099,
};

const skeletonGlbFetcher = createCachedGlbFetcher(
  [MALE_ANATOMY_SKELETON_GLB_URL],
  'squelette anatomique masculin',
  25000,
);

/**
 * Lance immédiatement le téléchargement et la mise en cache binaire du squelette anatomique
 * masculin sans bloquer le thread de rendu.
 */
export function preloadMaleAnatomyBuffer(): Promise<ArrayBuffer> {
  return skeletonGlbFetcher.load();
}

function parseSkeletonGlb(buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(buffer.slice(0), '', resolve, reject);
  });
}

function disposeSkeletonVisuals(gltf: GLTF): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      const list = Array.isArray(m.material) ? m.material : [m.material];
      list.forEach((mat) => {
        if (mat) mats.add(mat);
      });
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

/**
 * Extrait les hauteurs, largeurs articulaires et la courbure naturelle du rachis
 * directement depuis le maillage 3D de male_human_skeleton_-_zbrush_-_anatomy_study.glb,
 * en appliquant la transformation monde complète (Sketchfab Z-up -> Y-up).
 */
export function extractAnatomyLandmarksFromGltf(
  gltf: GLTF,
  targetHeightMeters: number,
): MaleAnatomyLandmarks {
  gltf.scene.updateMatrixWorld(true);

  const rawPoints: number[] = [];
  const _v = new THREE.Vector3();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  gltf.scene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const pos = mesh.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    const mw = mesh.matrixWorld;
    // Échantillonnage régulier haute fidélité sur les 54 688 sommets du squelette ZBrush
    const step = pos.count > 20000 ? 2 : 1;
    for (let i = 0; i < pos.count; i += step) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(mw);
      rawPoints.push(_v.x, _v.y, _v.z);
      if (_v.x < minX) minX = _v.x;
      if (_v.x > maxX) maxX = _v.x;
      if (_v.y < minY) minY = _v.y;
      if (_v.y > maxY) maxY = _v.y;
      if (_v.z < minZ) minZ = _v.z;
      if (_v.z > maxZ) maxZ = _v.z;
    }
  });

  if (rawPoints.length < 30 || maxY - minY < 1e-4) {
    return { ...DEFAULT_MALE_ANATOMY_LANDMARKS };
  }

  const rawHeight = maxY - minY;
  const scale = targetHeightMeters / rawHeight;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const count = rawPoints.length / 3;
  const pts = new Float32Array(rawPoints.length);
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    pts[o] = (rawPoints[o] - cx) * scale;
    pts[o + 1] = (rawPoints[o + 1] - minY) * scale;
    pts[o + 2] = (rawPoints[o + 2] - cz) * scale;
  }

  // Détection automatique du sens avant (+Z) via la pointe des pieds (y < 0.03 * H)
  let toeSumZ = 0;
  let toeN = 0;
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    if (pts[o + 1] / targetHeightMeters < 0.03) {
      toeSumZ += pts[o + 2];
      toeN++;
    }
  }
  const zFlip = toeN > 10 && toeSumZ / toeN < 0 ? -1 : 1;
  if (zFlip < 0) {
    for (let i = 0; i < count; i++) {
      pts[i * 3 + 2] = -pts[i * 3 + 2];
    }
  }

  const measure = (
    pred: (x: number, yn: number, z: number) => boolean,
    fallbackY: number,
    fallbackX: number,
    fallbackZ: number,
  ): { x: number; y: number; z: number } => {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      const x = pts[o];
      const yn = pts[o + 1] / targetHeightMeters;
      const z = pts[o + 2];
      if (!pred(x, yn, z)) continue;
      sx += x;
      sy += yn;
      sz += z;
      n++;
    }
    if (n < 12) return { x: fallbackX, y: fallbackY, z: fallbackZ };
    return { x: sx / n, y: sy / n, z: sz / n };
  };

  const d = DEFAULT_MALE_ANATOMY_LANDMARKS;
  const skull = measure((_x, yn) => yn > 0.88 && yn < 0.98, d.skullY, 0, d.skullZ);
  const neck = measure((x, yn) => yn > 0.82 && yn < 0.86 && Math.abs(x) < 0.05, d.neckY, 0, d.neckZ);
  const spine2 = measure((x, yn) => yn > 0.73 && yn < 0.78 && Math.abs(x) < 0.05, d.spine2Y, 0, d.spine2Z);
  const spine1 = measure((x, yn) => yn > 0.64 && yn < 0.69 && Math.abs(x) < 0.05, d.spine1Y, 0, d.spine1Z);
  const spine = measure((x, yn) => yn > 0.56 && yn < 0.61 && Math.abs(x) < 0.05, d.spineY, 0, d.spineZ);
  const hips = measure((x, yn) => yn > 0.48 && yn < 0.54 && Math.abs(x) < 0.14, d.hipsY, 0, d.hipsZ);

  const lShoulder = measure((x, yn) => yn > 0.78 && yn < 0.83 && x > 0.13, d.shoulderY, d.shoulderHalfX, -0.06);
  const lElbow = measure((x, yn) => yn > 0.61 && yn < 0.66 && x > 0.18, d.elbowY, 0.27, -0.06);
  const lWrist = measure((x, yn) => yn > 0.48 && yn < 0.53 && x > 0.22, d.wristY, 0.36, -0.06);

  const lHip = measure((x, yn) => yn > 0.46 && yn < 0.50 && x > 0.05 && x < 0.14, d.hipJointY, d.hipJointHalfX, d.hipsZ);
  const lKnee = measure((x, yn) => yn > 0.26 && yn < 0.30 && x > 0.02 && x < 0.16, d.kneeY, d.kneeHalfX, d.hipsZ);
  const lAnkle = measure((x, yn) => yn > 0.05 && yn < 0.09 && x > 0.02 && x < 0.16, d.ankleY, d.ankleHalfX, d.hipsZ);
  const lToe = measure((x, yn, z) => yn < 0.03 && x > 0.02 && z > 0.04, d.toeY, d.ankleHalfX, d.toeForwardZ);

  return {
    hipsY: THREE.MathUtils.clamp(hips.y, 0.47, 0.54),
    hipsZ: hips.z,
    spineY: THREE.MathUtils.clamp(spine.y, 0.55, 0.62),
    spineZ: spine.z,
    spine1Y: THREE.MathUtils.clamp(spine1.y, 0.63, 0.70),
    spine1Z: spine1.z,
    spine2Y: THREE.MathUtils.clamp(spine2.y, 0.72, 0.79),
    spine2Z: spine2.z,
    neckY: THREE.MathUtils.clamp(neck.y, 0.80, 0.86),
    neckZ: neck.z,
    skullY: THREE.MathUtils.clamp(skull.y, 0.88, 0.94),
    skullZ: skull.z,
    shoulderY: THREE.MathUtils.clamp(lShoulder.y, 0.76, 0.82),
    shoulderHalfX: THREE.MathUtils.clamp(Math.abs(lShoulder.x), 0.14, 0.20),
    elbowY: THREE.MathUtils.clamp(lElbow.y, 0.59, 0.67),
    wristY: THREE.MathUtils.clamp(lWrist.y, 0.46, 0.54),
    hipJointY: THREE.MathUtils.clamp(lHip.y, 0.45, 0.51),
    hipJointHalfX: THREE.MathUtils.clamp(Math.abs(lHip.x), 0.08, 0.13),
    kneeY: THREE.MathUtils.clamp(lKnee.y, 0.24, 0.31),
    kneeHalfX: THREE.MathUtils.clamp(Math.abs(lKnee.x), 0.07, 0.13),
    ankleY: THREE.MathUtils.clamp(lAnkle.y, 0.05, 0.09),
    ankleHalfX: THREE.MathUtils.clamp(Math.abs(lAnkle.x), 0.06, 0.12),
    toeY: THREE.MathUtils.clamp(lToe.y, 0.005, 0.03),
    toeForwardZ: THREE.MathUtils.clamp(lToe.z, 0.08, 0.15),
  };
}

/**
 * Charge male_human_skeleton_-_zbrush_-_anatomy_study.glb, extrait sa structure
 * osseuse anatomique réelle (hauteurs, largeurs, courbure rachidienne), puis libère
 * immédiatement son maillage afin qu'aucun os ne s'affiche séparément de l'avatar.
 */
export async function loadMaleAnatomyLandmarks(
  targetHeightMeters: number,
): Promise<{ landmarks: MaleAnatomyLandmarks; source: MaleSkeletonSource }> {
  try {
    const buffer = await skeletonGlbFetcher.load();
    let gltf: GLTF;
    try {
      gltf = await parseSkeletonGlb(buffer);
    } catch (err) {
      skeletonGlbFetcher.invalidate();
      throw err;
    }
    const landmarks = extractAnatomyLandmarksFromGltf(gltf, targetHeightMeters);
    disposeSkeletonVisuals(gltf);
    return { landmarks, source: 'male_human_skeleton_glb' };
  } catch {
    return {
      landmarks: { ...DEFAULT_MALE_ANATOMY_LANDMARKS },
      source: 'anatomical-fallback',
    };
  }
}
