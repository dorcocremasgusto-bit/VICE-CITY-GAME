import * as THREE from 'three';
import type { CharacterGender, MaleTintOption } from '../utils/characterConfig';

export interface SkinToneRecolorController {
  applySkinTone: (option: MaleTintOption) => void;
  dispose: () => void;
}

interface SkinTonePreset {
  /** Facteur de luminosité appliqué uniquement à la peau (1.0 = original) */
  lumScale: number;
  /** Décalage gamma (>1 éclaircit les tons moyens, <1 assombrit richement) */
  gamma: number;
  /** Couleur cible de teinte naturelle en espace sRGB (0..255) */
  targetRgb: [number, number, number];
  /** Force du mélange vers targetRgb tout en conservant l'ombrage d'origine */
  chromaBlend: number;
}

const SKIN_PRESETS: Record<string, SkinTonePreset> = {
  light: { lumScale: 1.10, gamma: 0.80, targetRgb: [246, 218, 198], chromaBlend: 0.52 },
  golden: { lumScale: 0.90, gamma: 1.05, targetRgb: [212, 152, 98], chromaBlend: 0.72 },
  olive: { lumScale: 0.80, gamma: 1.15, targetRgb: [182, 128, 86], chromaBlend: 0.78 },
  tan: { lumScale: 0.66, gamma: 1.28, targetRgb: [152, 98, 62], chromaBlend: 0.84 },
  deep: { lumScale: 0.48, gamma: 1.40, targetRgb: [108, 62, 36], chromaBlend: 0.88 },
  ebony: { lumScale: 0.34, gamma: 1.48, targetRgb: [72, 41, 24], chromaBlend: 0.92 },
};

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Rastérise avec exactitude (coordonnées barycentriques) une carte UV des zones
 * anatomiques de peau (visage/cou, bras/mains, chevilles) tout en marquant
 * explicitement les texels de vêtements/chaussures comme protégés (255).
 * Évite tout débordement de boîte englobante entre îlots UV voisins (ex. pantalon crème).
 */
function buildGeometrySkinZoneMask(
  geometry: THREE.BufferGeometry | null,
  gender: CharacterGender,
  gridSize: number,
): Uint8Array | null {
  if (!geometry) return null;
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const uvAttr = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!posAttr || !uvAttr || posAttr.count === 0) return null;

  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  if (!bb) return null;
  const minY = bb.min.y;
  const H = Math.max(0.001, bb.max.y - bb.min.y);
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;

  // 0 = vide, 1 = tête/cou, 2 = bras/mains/chevilles, 255 = protégé (vêtements/chaussures)
  const raw = new Uint8Array(gridSize * gridSize);
  const idx = geometry.index;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(posAttr.count / 3);
  const maxG = gridSize - 1;

  const classifyVertex = (x: number, yn: number, z: number): number => {
    const absX = Math.abs(x - cx) / H;
    const zn = (z - cz) / H;
    if (gender === 'male') {
      // Visage / cou / oreilles
      if (yn >= 0.805) return 1;
      // Bras / avant-bras / mains (y compris face interne sous la manche)
      if (yn >= 0.385 && yn <= 0.765 && absX >= 0.098) return 2;
      // Chevilles nues entre le bas du jean et les baskets
      if (yn >= 0.05 && yn <= 0.13) return 2;
      return 0;
    } else {
      // Visage et cou (realistic-woman.glb) séparés géométriquement des cheveux roux :
      // visage mesuré à zn = +0.029..+0.066, cheveux à zn = -0.040..+0.024.
      // Front supérieur : plus étroit pour éviter les mèches sur les tempes.
      if (yn >= 0.922 && yn <= 0.962 && absX <= 0.034 && zn >= 0.024) return 1;
      // Visage principal (yeux, joues, nez, bouche, menton).
      if (yn >= 0.845 && yn < 0.922 && absX <= 0.041 && zn >= 0.018) return 1;
      // Cou et haut du décolleté devant les cheveux
      if (yn >= 0.790 && yn < 0.845 && absX <= 0.040 && zn >= -0.002) return 1;
      // Mains et poignets hors pantalon crème et pull marine
      if (yn >= 0.405 && yn <= 0.575 && absX >= 0.114) return 2;
      return 0;
    }
  };

  const rasterizeTri = (
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    u2: number,
    v2: number,
    label: number,
  ) => {
    const x0 = u0 * maxG;
    const y0 = v0 * maxG;
    const x1 = u1 * maxG;
    const y1 = v1 * maxG;
    const x2 = u2 * maxG;
    const y2 = v2 * maxG;

    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 0.5));
    const maxX = Math.min(maxG, Math.ceil(Math.max(x0, x1, x2) + 0.5));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 0.5));
    const maxY = Math.min(maxG, Math.ceil(Math.max(y0, y1, y2) + 0.5));

    const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(denom) < 1e-6) {
      // Triangle dégénéré (ligne UV) : marquer les 3 sommets
      const pts: [number, number][] = [
        [Math.round(x0), Math.round(y0)],
        [Math.round(x1), Math.round(y1)],
        [Math.round(x2), Math.round(y2)],
      ];
      for (const [px, py] of pts) {
        if (px >= 0 && px <= maxG && py >= 0 && py <= maxG) {
          const idxCell = py * gridSize + px;
          if (label === 255) raw[idxCell] = 255;
          else if (raw[idxCell] === 0) raw[idxCell] = label;
        }
      }
      return;
    }

    const invDenom = 1 / denom;
    // Petite marge barycentrique pour éviter les fissures sous-pixels entre triangles de peau
    const eps = label === 255 ? -0.02 : -0.06;

    for (let gy = minY; gy <= maxY; gy++) {
      const row = gy * gridSize;
      for (let gx = minX; gx <= maxX; gx++) {
        const w0 = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) * invDenom;
        const w1 = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) * invDenom;
        const w2 = 1 - w0 - w1;
        if (w0 < eps || w1 < eps || w2 < eps) continue;
        const cell = row + gx;
        if (label === 255) {
          // Les vêtements/pantalons ont priorité absolue sur la peau voisine
          raw[cell] = 255;
        } else if (raw[cell] !== 255) {
          if (raw[cell] === 0 || label === 1) {
            raw[cell] = label;
          }
        }
      }
    }
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    const u0 = ((uvAttr.getX(i0) % 1) + 1) % 1;
    const v0 = ((uvAttr.getY(i0) % 1) + 1) % 1;
    const u1 = ((uvAttr.getX(i1) % 1) + 1) % 1;
    const v1 = ((uvAttr.getY(i1) % 1) + 1) % 1;
    const u2 = ((uvAttr.getX(i2) % 1) + 1) % 1;
    const v2 = ((uvAttr.getY(i2) % 1) + 1) % 1;

    // Éviter les triangles traversant une couture UV (wrap-around)
    if (
      Math.max(Math.abs(u0 - u1), Math.abs(u1 - u2), Math.abs(u2 - u0)) > 0.35 ||
      Math.max(Math.abs(v0 - v1), Math.abs(v1 - v2), Math.abs(v2 - v0)) > 0.35
    ) {
      continue;
    }

    const z0 = classifyVertex(
      posAttr.getX(i0),
      (posAttr.getY(i0) - minY) / H,
      posAttr.getZ(i0),
    );
    const z1 = classifyVertex(
      posAttr.getX(i1),
      (posAttr.getY(i1) - minY) / H,
      posAttr.getZ(i1),
    );
    const z2 = classifyVertex(
      posAttr.getX(i2),
      (posAttr.getY(i2) - minY) / H,
      posAttr.getZ(i2),
    );

    const skinCount = (z0 !== 0 ? 1 : 0) + (z1 !== 0 ? 1 : 0) + (z2 !== 0 ? 1 : 0);
    const minRequired = gender === 'male' ? 1 : 2;
    if (skinCount >= minRequired) {
      const zone = z0 === 1 || z1 === 1 || z2 === 1 ? 1 : 2;
      rasterizeTri(u0, v0, u1, v1, u2, v2, zone);
    } else {
      // Protéger strictement les vêtements/pantalons et cheveux adjacents
      rasterizeTri(u0, v0, u1, v1, u2, v2, 255);
    }
  }

  // Dilatation prudente d'1 pixel UNIQUEMENT vers des texels vides (jamais sur 255)
  const out = new Uint8Array(raw);
  for (let gy = 1; gy < maxG; gy++) {
    for (let gx = 1; gx < maxG; gx++) {
      const p = gy * gridSize + gx;
      if (out[p] !== 0) continue;
      const neighbors = [raw[p - 1], raw[p + 1], raw[p - gridSize], raw[p + gridSize]];
      for (const n of neighbors) {
        if (n === 1 || n === 2) {
          out[p] = n;
          break;
        }
      }
    }
  }

  // Convertir les cellules protégées (255) en 0 pour la lecture finale
  for (let i = 0; i < out.length; i++) {
    if (out[i] === 255) out[i] = 0;
  }
  return out;
}

/**
 * Estime la probabilité (0..1) qu'un pixel RGB appartienne à la peau naturelle
 * du personnage tout en excluant strictement les vêtements, les cheveux/barbe et le fond.
 */
function computeSkinPixelWeight(
  r: number,
  g: number,
  b: number,
  zone: number,
  gender: CharacterGender,
): number {
  if (zone !== 1 && zone !== 2) return 0;

  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const maxC = Math.max(rf, gf, bf);
  const minC = Math.min(rf, gf, bf);
  const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
  const lum = 0.299 * rf + 0.587 * gf + 0.114 * bf;

  // Exclure cheveux foncés / barbe / pupilles / ombres noires profondes
  if (lum < 0.16) return 0;

  if (gender === 'male') {
    // Exclure t-shirt blanc (très faible saturation + lumineux) et jean bleu (B >= R)
    if (bf >= rf + 0.005) return 0;
    if (sat < 0.11 && lum > 0.55) return 0;
    // Peau masculine : YCbCr tolérant aux reflets et ombres de bras/cou
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    if (cb < 74 || cb > 132 || cr < 128 || cr > 178) return 0;
    const edgeCb = Math.min(1, Math.min(cb - 74, 132 - cb) / 9);
    const edgeCr = Math.min(1, Math.min(cr - 128, 178 - cr) / 9);
    const lumFade = Math.min(1, (lum - 0.16) / 0.10);
    return Math.min(edgeCb, edgeCr, lumFade);
  }

  // Femme (realistic-woman.glb) : les cheveux et le pantalon crème sont déjà
  // exclus géométriquement en 3D (zn + absX + protectedMask).
  // L'albédo brut du visage étant pêche chaud (sat 0.27..0.51, rg 0.16..0.23, lum 0.45..0.79),
  // on n'exclut plus que les zones très sombres (sourcils/pupilles/racines) et le col bleu.
  const redMinusBlue = rf - bf;

  if (zone === 1) {
    if (lum < 0.30) return 0;
    if (bf - rf > 0.04) return 0;
    // Protéger légèrement le blanc pur des yeux (très faible saturation + très lumineux)
    const eyeWhiteFade = sat < 0.05 && lum > 0.85 ? 0.2 : 1;
    const lumFade = Math.min(1, (lum - 0.30) / 0.10);
    return eyeWhiteFade * lumFade;
  }

  // Zone mains / poignets féminins (pantalon déjà exclu par le masque protégé)
  if (lum < 0.30) return 0;
  if (bf - rf > 0.05) return 0;
  if (redMinusBlue < -0.02 && lum < 0.55) return 0;
  return Math.min(1, (lum - 0.30) / 0.10);
}

/**
 * Crée un contrôleur de changement de couleur de peau sélectif pour un avatar GLB
 * à texture unique (masculin 3d_scan_man_1.glb ou féminin realistic-woman.glb).
 * Restaure 100 % la texture d'origine lorsque option.id === 'original'.
 */
export function createSkinToneRecolorController(
  material: THREE.MeshStandardMaterial | null,
  geometry: THREE.BufferGeometry | null,
  gender: CharacterGender,
): SkinToneRecolorController | null {
  if (!material || !material.map || typeof document === 'undefined') return null;

  const originalMap = material.map;
  const srcImg = originalMap.image as (CanvasImageSource & { width?: number; height?: number }) | null;
  if (!srcImg || !srcImg.width || !srcImg.height) return null;

  const maxSide = 1024;
  const scale = Math.min(1, maxSide / Math.max(srcImg.width, srcImg.height));
  const width = Math.max(64, Math.round(srcImg.width * scale));
  const height = Math.max(64, Math.round(srcImg.height * scale));

  let origPixels: Uint8ClampedArray | null = null;
  let skinMask: Uint8Array | null = null;
  let workCanvas: HTMLCanvasElement | null = null;
  let workCtx: CanvasRenderingContext2D | null = null;
  let workImgData: ImageData | null = null;
  let workTexture: THREE.CanvasTexture | null = null;
  let currentId = 'original';

  const ensureCache = (): boolean => {
    if (origPixels && skinMask && workCtx && workImgData && workTexture) return true;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return false;
      ctx.drawImage(srcImg, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const src = imageData.data;
      origPixels = new Uint8ClampedArray(src);

      const gridSize = 256;
      const zoneGrid = buildGeometrySkinZoneMask(geometry, gender, gridSize);
      const mask = new Uint8Array(width * height);
      const flipY = Boolean(originalMap.flipY);

      for (let y = 0; y < height; y++) {
        const vNorm = flipY ? 1 - y / (height - 1) : y / (height - 1);
        const gy = Math.min(gridSize - 1, Math.max(0, Math.round(vNorm * (gridSize - 1))));
        const gridRow = gy * gridSize;
        const rowOffset = y * width;
        for (let x = 0; x < width; x++) {
          const gx = Math.min(
            gridSize - 1,
            Math.max(0, Math.round((x / (width - 1)) * (gridSize - 1))),
          );
          const zone = zoneGrid ? zoneGrid[gridRow + gx] : 1;
          if (zone === 0) continue;
          const o = (rowOffset + x) * 4;
          const w = computeSkinPixelWeight(src[o], src[o + 1], src[o + 2], zone, gender);
          if (w > 0.02) {
            mask[rowOffset + x] = Math.round(Math.min(1, w) * 255);
          }
        }
      }

      skinMask = mask;
      workCanvas = canvas;
      workCtx = ctx;
      workImgData = imageData;

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = originalMap.colorSpace || THREE.SRGBColorSpace;
      tex.flipY = originalMap.flipY;
      tex.wrapS = originalMap.wrapS;
      tex.wrapT = originalMap.wrapT;
      tex.anisotropy = originalMap.anisotropy;
      tex.needsUpdate = true;
      workTexture = tex;
      return true;
    } catch {
      return false;
    }
  };

  return {
    applySkinTone: (option: MaleTintOption) => {
      if (option.id === currentId) return;
      currentId = option.id;

      if (option.id === 'original') {
        material.map = originalMap;
        material.needsUpdate = true;
        return;
      }

      const preset = SKIN_PRESETS[option.id];
      if (!preset) {
        material.map = originalMap;
        material.needsUpdate = true;
        return;
      }

      if (!ensureCache() || !origPixels || !skinMask || !workCtx || !workImgData || !workTexture) {
        return;
      }

      const dst = workImgData.data;
      const src = origPixels;
      const mask = skinMask;
      const [tr, tg, tb] = preset.targetRgb;
      const { lumScale, gamma, chromaBlend } = preset;
      const invTargetLum = 1 / Math.max(0.08, (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255);

      for (let i = 0; i < mask.length; i++) {
        const mw = mask[i];
        const o = i * 4;
        if (mw === 0) {
          dst[o] = src[o];
          dst[o + 1] = src[o + 1];
          dst[o + 2] = src[o + 2];
          dst[o + 3] = src[o + 3];
          continue;
        }

        const w = mw / 255;
        const sr = src[o];
        const sg = src[o + 1];
        const sb = src[o + 2];

        // Conserver les détails fins (pores, ombres, tatouages) avec une teinte chaude naturelle
        const srcLum = (0.299 * sr + 0.587 * sg + 0.114 * sb) / 255;
        // Normalisation douce par rapport au ton moyen de peau (~0.72 femme, ~0.62 homme)
        const baseRefLum = gender === 'female' ? 0.72 : 0.62;
        const relShade = Math.max(0.28, Math.min(1.28, Math.pow(Math.max(0.02, srcLum / baseRefLum), 0.92)));
        const shapedLum = Math.pow(Math.max(0.02, Math.min(1, srcLum)), gamma) * lumScale;

        const baseR = Math.pow(sr / 255, gamma) * 255 * lumScale;
        const baseG = Math.pow(sg / 255, gamma) * 255 * lumScale;
        const baseB = Math.pow(sb / 255, gamma) * 255 * lumScale;

        // Teinte cible chaude modulée par l'ombrage relatif (évite l'effet gris/cendré sur peaux foncées)
        const targetShade = relShade * 0.78 + Math.min(1.25, Math.max(0.24, shapedLum * invTargetLum)) * 0.22;
        const tintR = tr * targetShade;
        const tintG = tg * targetShade;
        const tintB = tb * targetShade;

        const outR = baseR * (1 - chromaBlend) + tintR * chromaBlend;
        const outG = baseG * (1 - chromaBlend) + tintG * chromaBlend;
        const outB = baseB * (1 - chromaBlend) + tintB * chromaBlend;

        dst[o] = clamp255(sr + (outR - sr) * w);
        dst[o + 1] = clamp255(sg + (outG - sg) * w);
        dst[o + 2] = clamp255(sb + (outB - sb) * w);
        dst[o + 3] = src[o + 3];
      }

      workCtx.putImageData(workImgData, 0, 0);
      workTexture.needsUpdate = true;
      material.map = workTexture;
      material.needsUpdate = true;
    },
    dispose: () => {
      if (workTexture) {
        if (material.map === workTexture) {
          material.map = originalMap;
        }
        workTexture.dispose();
        workTexture = null;
      }
      workCanvas = null;
      workCtx = null;
      workImgData = null;
      origPixels = null;
      skinMask = null;
    },
  };
}
