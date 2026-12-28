import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  HEIGHT_LIMITS,
  resolveBodyBuild,
  resolveFemaleSkinTint,
  type CharacterProfile,
} from '../utils/characterConfig';
import { createCachedGlbFetcher, resolvePublicModelUrl } from './glbLoaderUtils';
import { computeHumanGaitPose } from './humanGait';
import {
  createSkinToneRecolorController,
  type SkinToneRecolorController,
} from './skinToneRecolor';

export const OFFICIAL_FEMALE_GLB_URL =
  'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODELS/main/realistic-woman.glb';

const femaleGlbFetcher = createCachedGlbFetcher(
  [resolvePublicModelUrl('realistic-woman.glb'), OFFICIAL_FEMALE_GLB_URL],
  'modèle féminin 3D',
  30000,
);

/**
 * Lance immédiatement le téléchargement et la mise en cache binaire du modèle féminin
 * (local en priorité puis miroir GitHub) sans nécessiter de contexte WebGL.
 */
export function preloadFemaleAvatarBuffer(): Promise<ArrayBuffer> {
  return femaleGlbFetcher.load();
}

function parseFemaleGlb(buffer: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(buffer.slice(0), '', resolve, reject);
  });
}

interface MeshMorphBackup {
  geometry: THREE.BufferGeometry;
  origPositions: Float32Array;
  basePositions: Float32Array; // after build morphing, before gait animation
  minY: number;
  heightY: number;
  centerX: number;
  centerZ: number;
}

interface MaterialBackup {
  material: THREE.MeshStandardMaterial;
  origRoughness: number;
}

export interface FemaleGlbRig {
  root: THREE.Group;
  model: THREE.Object3D;
  baseHeightCm: number;
  meshBackups: MeshMorphBackup[];
  materialBackups: MaterialBackup[];
  skinRecolor: SkinToneRecolorController | null;
  lastBuildId: string;
  lastSkinToneId: string;
  lastAge: number;
  dispose: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Charge le modèle GLB officiel féminin via GLTFLoader en conservant intégralement
 * ses matériaux, textures PBR originales, visage, cheveux, vêtements, chaussures et proportions.
 */
export async function loadOfficialFemaleGlbRig(
  maxAnisotropy: number,
  enableShadows: boolean,
  onProgress?: (fraction: number | null) => void,
): Promise<FemaleGlbRig> {
  const buffer = await femaleGlbFetcher.load(onProgress);
  let gltf: GLTF;
  try {
    gltf = await parseFemaleGlb(buffer);
  } catch (err) {
    femaleGlbFetcher.invalidate();
    throw err;
  }
  const model = gltf.scene;

  const root = new THREE.Group();
  root.name = 'official_female_glb_root';

  const seenMats = new Set<THREE.MeshStandardMaterial>();
  const geometries = new Set<THREE.BufferGeometry>();
  const textures = new Set<THREE.Texture>();
  const meshBackups: MeshMorphBackup[] = [];
  const materialBackups: MaterialBackup[] = [];
  let primaryMat: THREE.MeshStandardMaterial | null = null;
  let primaryGeo: THREE.BufferGeometry | null = null;

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = enableShadows;
    // Empêche la disparition du maillage déformé lors des rotations/zooms/déplacements
    mesh.frustumCulled = false;

    const geo = mesh.geometry;
    geometries.add(geo);
    if (!primaryGeo && geo) primaryGeo = geo;

    const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
    if (posAttr) {
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (bb) {
        const minY = bb.min.y;
        const heightY = Math.max(0.001, bb.max.y - bb.min.y);
        const centerX = (bb.min.x + bb.max.x) * 0.5;
        const centerZ = (bb.min.z + bb.max.z) * 0.5;
        meshBackups.push({
          geometry: geo,
          origPositions: new Float32Array(posAttr.array),
          basePositions: new Float32Array(posAttr.array),
          minY,
          heightY,
          centerX,
          centerZ,
        });
      }
    }

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((raw) => {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat || seenMats.has(mat)) return;
      seenMats.add(mat);
      if (!primaryMat && mat.map) primaryMat = mat;

      if (mat.map) {
        mat.map.anisotropy = maxAnisotropy;
        textures.add(mat.map);
      }
      if (mat.normalMap) {
        mat.normalMap.anisotropy = maxAnisotropy;
        textures.add(mat.normalMap);
      }
      if (mat.roughnessMap) textures.add(mat.roughnessMap);
      if (mat.metalnessMap) textures.add(mat.metalnessMap);
      if (mat.aoMap) textures.add(mat.aoMap);

      // Équilibre doux de l'éclairage ambiant pour éviter la surexposition du visage clair
      // tout en préservant intégralement les textures PBR originales.
      if (typeof mat.envMapIntensity === 'number') {
        mat.envMapIntensity = 0.24;
      }

      materialBackups.push({
        material: mat,
        origRoughness: typeof mat.roughness === 'number' ? mat.roughness : 1,
      });
    });
  });

  // Normalisation douce : centrage X/Z, pieds parfaitement à y = 0, hauteur de base 1.70 m
  root.add(model);
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());

  const targetMeters = HEIGHT_LIMITS.female.default / 100; // 1.70 m
  const normScale = rawSize.y > 0.01 ? targetMeters / rawSize.y : 1;

  model.scale.multiplyScalar(normScale);
  model.position.set(
    -rawCenter.x * normScale,
    -rawBox.min.y * normScale,
    -rawCenter.z * normScale,
  );
  root.updateMatrixWorld(true);

  const skinRecolor = createSkinToneRecolorController(primaryMat, primaryGeo, 'female');

  return {
    root,
    model,
    baseHeightCm: HEIGHT_LIMITS.female.default,
    meshBackups,
    materialBackups,
    skinRecolor,
    lastBuildId: 'athletic',
    lastSkinToneId: 'original',
    lastAge: 26,
    dispose: () => {
      skinRecolor?.dispose();
      geometries.forEach((g) => g.dispose());
      seenMats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Applique uniquement les options de personnalisation réellement compatibles avec ce GLB
 * sans jamais altérer sa texture unique ni modifier son visage, ses cheveux ou ses vêtements :
 * - Morphologie par enveloppe anatomique douce (tête, visage, cheveux et chaussures intacts ; Originale = géométrie exacte)
 * - Hauteur globale uniforme (pieds ancrés à y = 0)
 * - Âge (très légère matité globale selon l'âge)
 */
export function applyFemaleGlbProfile(rig: FemaleGlbRig, profile: CharacterProfile): void {
  // 0. Teinte de peau sélective sur le visage, le cou et les mains (protège cheveux, pull, pantalon et bottes)
  if (rig.lastSkinToneId !== profile.skinToneId) {
    rig.skinRecolor?.applySkinTone(resolveFemaleSkinTint(profile.skinToneId));
    rig.lastSkinToneId = profile.skinToneId;
  }

  // 1. Morphologie par enveloppe anatomique douce
  if (rig.lastBuildId !== profile.buildId) {
    const isOriginal = profile.buildId === 'athletic';
    const buildOpt = resolveBodyBuild(profile.buildId);
    const scaleX = isOriginal ? 1 : 1 + (buildOpt.chestScale - 1) * 0.62;
    const scaleZ = isOriginal ? 1 : 1 + (buildOpt.waistScale - 1) * 0.58;
    const hipBoost = isOriginal ? 1 : 1 + (buildOpt.hipScale - 1) * 0.55;

    rig.meshBackups.forEach((b) => {
      const posAttr = b.geometry.attributes.position as THREE.BufferAttribute | undefined;
      if (!posAttr) return;
      const dst = posAttr.array as Float32Array;
      const src = b.origPositions;

      if (isOriginal) {
        dst.set(src);
      } else {
        for (let i = 0; i < src.length; i += 3) {
          const x = src[i];
          const y = src[i + 1];
          const z = src[i + 2];
          const t = (y - b.minY) / b.heightY; // 0 = sol, 1 = sommet de la tête

          // Poids nul sur les chaussures (t < 0.08) et sur le cou/visage/cheveux (t > 0.78)
          const lower = smoothstep(0.08, 0.24, t);
          const upper = 1 - smoothstep(0.68, 0.80, t);
          const bodyWeight = lower * upper;

          // Légère accentuation naturelle au niveau des hanches/taille
          const hipZone = smoothstep(0.35, 0.52, t) * (1 - smoothstep(0.56, 0.72, t));
          const sx = 1 + (scaleX - 1) * bodyWeight + (hipBoost - 1) * hipZone * 0.45;
          const sz = 1 + (scaleZ - 1) * bodyWeight + (hipBoost - 1) * hipZone * 0.35;

          dst[i] = b.centerX + (x - b.centerX) * sx;
          dst[i + 1] = y;
          dst[i + 2] = b.centerZ + (z - b.centerZ) * sz;
        }
      }

      b.basePositions.set(dst);
      posAttr.needsUpdate = true;
    });

    rig.lastBuildId = profile.buildId;
  }

  // 2. Hauteur uniforme globale (pieds toujours ancrés à y = 0)
  const heightRatio = profile.heightCm / rig.baseHeightCm;
  rig.root.scale.setScalar(heightRatio);
  rig.root.position.y = 0;

  // 3. Très subtile variation de finition selon l'âge
  if (rig.lastAge !== profile.age) {
    const ageFactor = Math.max(0, Math.min(1, (profile.age - 18) / (65 - 18)));
    rig.materialBackups.forEach(({ material, origRoughness }) => {
      material.roughness = Math.min(1, origRoughness * (0.94 + ageFactor * 0.12));
    });
    rig.lastAge = profile.age;
  }
}

/**
 * Mouvement de présentation très subtil et stable (pieds fermement ancrés au centre du podium).
 */
export function updateFemaleGlbAnimation(rig: FemaleGlbRig, elapsedSec: number): void {
  rig.root.rotation.y = Math.sin(elapsedSec * 0.55) * 0.032;
}

/**
 * Cycle de marche / sprint humain fluide pour le modèle féminin officiel à maillage unique :
 * articule hanches, genoux, chevilles, balancement opposé des bras et inclinaison du buste
 * par déformation locale douce sur la géométrie (0 modification de texture).
 */
export function updateFemaleGaitAnimation(
  rig: FemaleGlbRig,
  cyclePhase: number,
  elapsedSec: number,
  moveBlend: number,
  sprintBlend: number,
): void {
  const pose = computeHumanGaitPose(cyclePhase, elapsedSec, moveBlend, sprintBlend, rig.lastAge);

  if (moveBlend < 0.005) {
    rig.meshBackups.forEach((b) => {
      const posAttr = b.geometry.attributes.position as THREE.BufferAttribute | undefined;
      if (!posAttr) return;
      (posAttr.array as Float32Array).set(b.basePositions);
      posAttr.needsUpdate = true;
    });
    rig.root.position.y = 0;
    rig.root.rotation.set(0, Math.sin(elapsedSec * 0.55) * 0.025, 0);
    return;
  }

  for (let m = 0; m < rig.meshBackups.length; m++) {
    const b = rig.meshBackups[m];
    const posAttr = b.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr) continue;
    const dst = posAttr.array as Float32Array;
    const src = b.basePositions;
    const h = b.heightY;
    const hipY = b.minY + h * 0.49;
    const kneeY = b.minY + h * 0.25;
    const waistY = b.minY + h * 0.56;
    const shoulderY = b.minY + h * 0.76;

    for (let i = 0; i < src.length; i += 3) {
      let x = src[i];
      let y = src[i + 1];
      let z = src[i + 2];
      const t = (y - b.minY) / h;

      // 1. Jambes (gauche / droite) : pivot hanche + flexion genou naturelle
      if (t < 0.5) {
        const legWeight = 1 - smoothstep(0.42, 0.5, t);
        const isLeft = x < b.centerX;
        const hipAngle = isLeft ? pose.leftHipX * 0.85 : pose.rightHipX * 0.85;
        const kneeAngle = isLeft ? pose.leftKneeX * 0.7 : pose.rightKneeX * 0.7;

        const dyH = y - hipY;
        const dzH = z - b.centerZ;
        const cH = Math.cos(hipAngle * legWeight);
        const sH = Math.sin(hipAngle * legWeight);
        const ny = hipY + dyH * cH - dzH * sH;
        const nz = b.centerZ + dyH * sH + dzH * cH;
        y = ny;
        z = nz;

        if (t < 0.27) {
          const kneeW = 1 - smoothstep(0.2, 0.27, t);
          const dyK = y - kneeY;
          const dzK = z - b.centerZ;
          const cK = Math.cos(kneeAngle * kneeW);
          const sK = Math.sin(kneeAngle * kneeW);
          y = kneeY + dyK * cK - dzK * sK;
          z = b.centerZ + dyK * sK + dzK * cK;
        }
      } else {
        // 2. Buste : légère inclinaison sprint + contre-rotation des épaules
        const torsoW = smoothstep(0.5, 0.64, t);
        const dxC = x - b.centerX;
        const dzC = z - b.centerZ;
        const dyW = y - waistY;
        z += dyW * Math.sin(pose.torsoLeanX * torsoW * 0.8);

        // Balancement opposé discret des bras (zones latérales loin de l'axe central)
        const armDist = Math.abs(dxC) / (h * 0.14);
        if (armDist > 0.72 && t > 0.44 && t < 0.79) {
          const armW = smoothstep(0.72, 1.05, armDist) * (1 - smoothstep(0.7, 0.79, t));
          const isLeft = dxC < 0;
          const armAng = (isLeft ? pose.leftShoulderX : pose.rightShoulderX) * 0.62 * armW;
          const dyS = y - shoulderY;
          z += dyS * Math.sin(-armAng);
        }

        // Légère torsion organique des épaules opposée au bassin
        const twist = pose.torsoTwistY * torsoW * 0.65;
        const cT = Math.cos(twist);
        const sT = Math.sin(twist);
        x = b.centerX + dxC * cT - dzC * sT;
        z = b.centerZ + dxC * sT + dzC * cT;
      }

      dst[i] = x;
      dst[i + 1] = y;
      dst[i + 2] = z;
    }

    posAttr.needsUpdate = true;
  }

  rig.root.position.y = Math.max(0, pose.hipBobY + 0.02 * moveBlend);
  rig.root.rotation.set(0, pose.hipTwistY * 0.25, pose.hipSwayX * 0.8);
}
