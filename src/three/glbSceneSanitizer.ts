import * as THREE from 'three';

const resizedTextures = new WeakSet<THREE.Texture>();
const sanitizedMaterials = new WeakSet<THREE.Material>();

export interface SanitizeMaterialOptions {
  maxAniso?: number;
  maxTextureSize?: number;
  simplifyPhysical?: boolean;
  envMapIntensity?: number;
}

function getSourceDimensions(data: unknown): { w: number; h: number } | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as {
    naturalWidth?: number;
    naturalHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    width?: number;
    height?: number;
  };
  const w = d.naturalWidth || d.videoWidth || d.width || 0;
  const h = d.naturalHeight || d.videoHeight || d.height || 0;
  if (w > 0 && h > 0) return { w, h };
  return null;
}

function downscaleTextureIfOversized(tex: THREE.Texture, maxDim: number): void {
  if (maxDim <= 0 || resizedTextures.has(tex)) return;
  if (typeof document === 'undefined') return;
  const srcData = (tex.source as { data?: unknown } | undefined)?.data ?? tex.image;
  const dims = getSourceDimensions(srcData);
  if (!dims) return;
  if (dims.w <= maxDim && dims.h <= maxDim) {
    resizedTextures.add(tex);
    return;
  }

  try {
    const scale = maxDim / Math.max(dims.w, dims.h);
    const targetW = Math.max(1, Math.round(dims.w * scale));
    const targetH = Math.max(1, Math.round(dims.h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(srcData as CanvasImageSource, 0, 0, targetW, targetH);

    if (tex.source) {
      tex.source.data = canvas;
    } else {
      tex.image = canvas;
    }
    tex.needsUpdate = true;
    resizedTextures.add(tex);
  } catch {
    // Certains environnements sans support CanvasImageSource gardent la texture d'origine
    resizedTextures.add(tex);
  }
}

/**
 * Optimise et sécurise les matériaux GLB pour le rendu temps réel :
 * 1) Remplace `transmission > 0` (KHR_materials_transmission, qui force Three.js à
 *    re-rendre toute la ville une 2e fois par frame) par un verre transparent PBR rapide.
 * 2) Réduit les textures gigantesques (4K -> max 1024px) pour diviser la VRAM par 16.
 * 3) Allège les lobes physiques coûteux (clearcoat/sheen/iridescence) sur les clones.
 */
export function sanitizeGlbMaterialForRealtime(
  mat: THREE.Material,
  options: SanitizeMaterialOptions = {},
): void {
  const maxAniso = Math.min(Math.max(1, options.maxAniso ?? 4), 4);
  const maxTextureSize = options.maxTextureSize ?? 1024;
  const simplifyPhysical = options.simplifyPhysical ?? true;
  const envMapIntensity = options.envMapIntensity ?? 0.85;

  const std = mat as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  const texSlots: Array<THREE.Texture | null | undefined> = [
    std.map,
    std.normalMap,
    std.roughnessMap,
    std.metalnessMap,
    std.emissiveMap,
    std.aoMap,
    std.alphaMap,
  ];
  for (const tex of texSlots) {
    if (!tex || !tex.isTexture) continue;
    tex.anisotropy = Math.min(tex.anisotropy || maxAniso, maxAniso);
    if (maxTextureSize > 0) {
      downscaleTextureIfOversized(tex, maxTextureSize);
    }
  }

  if (sanitizedMaterials.has(mat)) return;
  sanitizedMaterials.add(mat);

  if ('envMapIntensity' in std && typeof std.envMapIntensity === 'number') {
    std.envMapIntensity = envMapIntensity;
  }

  let modified = false;

  // Élimine la seconde passe complète de rendu GPU causée par KHR_materials_transmission
  if (typeof std.transmission === 'number' && std.transmission > 0) {
    std.transmission = 0;
    if ('thickness' in std) std.thickness = 0;
    if ('attenuationDistance' in std) std.attenuationDistance = Infinity;
    std.transparent = true;
    std.opacity = Math.min(std.opacity < 1 ? std.opacity : 0.42, 0.48);
    std.roughness = Math.min(std.roughness ?? 0.14, 0.14);
    std.metalness = Math.max(std.metalness ?? 0.22, 0.22);
    std.depthWrite = false;
    modified = true;
  }

  if (simplifyPhysical) {
    if (typeof std.clearcoat === 'number' && std.clearcoat > 0) {
      std.clearcoat = 0;
      modified = true;
    }
    if (typeof std.sheen === 'number' && std.sheen > 0) {
      std.sheen = 0;
      modified = true;
    }
    if (typeof std.iridescence === 'number' && std.iridescence > 0) {
      std.iridescence = 0;
      modified = true;
    }
  }

  // Sécurise les feuillages et panneaux fins sans affecter les façades opaques
  if (std.alphaMap || (std.transparent && std.alphaTest > 0)) {
    std.side = THREE.DoubleSide;
    modified = true;
  }

  if (modified) {
    mat.needsUpdate = true;
  }
}

/**
 * Masque les micro-pièces invisibles (vis, boulons, boutons) à l'échelle du monde
 * normalisé pour réduire fortement le nombre d'appels de rendu sur les GLB denses.
 */
export function cullTinySubmeshes(
  root: THREE.Object3D,
  minWorldDim: number,
  isProtected?: (obj: THREE.Object3D) => boolean,
): number {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let hidden = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (isProtected?.(mesh)) return;
    mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    box.getSize(size);
    if (Math.max(size.x, size.y, size.z) < minWorldDim) {
      mesh.visible = false;
      hidden += 1;
    }
  });

  return hidden;
}
