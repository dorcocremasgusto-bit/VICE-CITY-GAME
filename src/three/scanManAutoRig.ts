import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  DEFAULT_MALE_ANATOMY_LANDMARKS,
  type MaleAnatomyLandmarks,
} from './maleAnatomySkeleton';

export interface ScanManAutoRigBones {
  hips: THREE.Bone;
  spine: THREE.Bone;
  spine1: THREE.Bone;
  spine2: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  leftShoulder: THREE.Bone;
  rightShoulder: THREE.Bone;
  leftArm: THREE.Bone;
  rightArm: THREE.Bone;
  leftForeArm: THREE.Bone;
  rightForeArm: THREE.Bone;
  leftHand: THREE.Bone;
  rightHand: THREE.Bone;
  leftUpLeg: THREE.Bone;
  rightUpLeg: THREE.Bone;
  leftLeg: THREE.Bone;
  rightLeg: THREE.Bone;
  leftFoot: THREE.Bone;
  rightFoot: THREE.Bone;
  leftToeBase: THREE.Bone;
  rightToeBase: THREE.Bone;
}

export interface ScanManAutoRigResult {
  model: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  bones: ScanManAutoRigBones;
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
  vertexCount: number;
  triangleCount: number;
  jointCount: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Fusionne les maillages statiques du scan 3D en une seule BufferGeometry indexée
 * en conservant strictement POSITION, NORMAL, TEXCOORD_0 et TANGENT ainsi que les matrices monde.
 */
function mergeScanMeshesNormalized(
  gltf: GLTF,
  targetHeightMeters: number,
): {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  vertexCount: number;
  triangleCount: number;
} {
  gltf.scene.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshes.push(obj as THREE.Mesh);
    }
  });
  if (meshes.length === 0) {
    throw new Error('Aucun maillage trouvé dans 3d_scan_man_1.glb');
  }

  let primaryMat: THREE.MeshStandardMaterial | null = null;
  let totalVerts = 0;
  let totalIndices = 0;
  let allHaveNormal = true;
  let allHaveUv = true;
  let allHaveTangent = true;

  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g.getAttribute('position');
    if (!pos) continue;
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
    if (!g.getAttribute('normal')) allHaveNormal = false;
    if (!g.getAttribute('uv')) allHaveUv = false;
    if (!g.getAttribute('tangent')) allHaveTangent = false;
    if (!primaryMat) {
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (mat) primaryMat = mat as THREE.MeshStandardMaterial;
    }
  }

  if (!primaryMat || totalVerts === 0) {
    throw new Error('Géométrie ou matériau manquant dans 3d_scan_man_1.glb');
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = allHaveNormal ? new Float32Array(totalVerts * 3) : null;
  const uvs = allHaveUv ? new Float32Array(totalVerts * 2) : null;
  const tangents = allHaveTangent ? new Float32Array(totalVerts * 4) : null;
  const indices = new Uint32Array(totalIndices);

  const _p = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _normalMat = new THREE.Matrix3();

  let vOffset = 0;
  let iOffset = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const norm = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const tan = g.getAttribute('tangent') as THREE.BufferAttribute | undefined;
    const mw = mesh.matrixWorld;
    _normalMat.getNormalMatrix(mw);

    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(mw);
      const o3 = (vOffset + i) * 3;
      positions[o3] = _p.x;
      positions[o3 + 1] = _p.y;
      positions[o3 + 2] = _p.z;

      if (_p.x < minX) minX = _p.x;
      if (_p.x > maxX) maxX = _p.x;
      if (_p.y < minY) minY = _p.y;
      if (_p.y > maxY) maxY = _p.y;
      if (_p.z < minZ) minZ = _p.z;
      if (_p.z > maxZ) maxZ = _p.z;

      if (normals && norm) {
        _n.fromBufferAttribute(norm, i).applyMatrix3(_normalMat).normalize();
        normals[o3] = _n.x;
        normals[o3 + 1] = _n.y;
        normals[o3 + 2] = _n.z;
      }
      if (uvs && uv) {
        const o2 = (vOffset + i) * 2;
        uvs[o2] = uv.getX(i);
        uvs[o2 + 1] = uv.getY(i);
      }
      if (tangents && tan) {
        const o4 = (vOffset + i) * 4;
        _n.set(tan.getX(i), tan.getY(i), tan.getZ(i)).applyMatrix3(_normalMat).normalize();
        tangents[o4] = _n.x;
        tangents[o4 + 1] = _n.y;
        tangents[o4 + 2] = _n.z;
        tangents[o4 + 3] = tan.getW(i);
      }
    }

    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i++) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
    g.dispose();
  }

  // Normalisation uniforme : pieds exactement à y = 0, centré X/Z, hauteur = 1.82 m
  const rawHeight = Math.max(0.01, maxY - minY);
  const scale = targetHeightMeters / rawHeight;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  for (let i = 0; i < totalVerts; i++) {
    const o3 = i * 3;
    positions[o3] = (positions[o3] - cx) * scale;
    positions[o3 + 1] = (positions[o3 + 1] - minY) * scale;
    positions[o3 + 2] = (positions[o3 + 2] - cz) * scale;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (normals) {
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  } else {
    geometry.computeVertexNormals();
  }
  if (uvs) geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (tangents) geometry.setAttribute('tangent', new THREE.BufferAttribute(tangents, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    material: primaryMat,
    vertexCount: totalVerts,
    triangleCount: Math.floor(totalIndices / 3),
  };
}

/**
 * Mesure la ligne médiane (x, z) d'une jambe dans une tranche verticale donnée.
 */
function measureLegCenter(
  positions: Float32Array,
  vertexCount: number,
  yMin: number,
  yMax: number,
  isLeft: boolean,
  fallbackX: number,
  fallbackZ: number,
): { x: number; z: number } {
  let sx = 0;
  let sz = 0;
  let n = 0;
  const step = vertexCount > 40000 ? 6 : 2;
  for (let i = 0; i < vertexCount; i += step) {
    const o3 = i * 3;
    const x = positions[o3];
    const y = positions[o3 + 1];
    const z = positions[o3 + 2];
    if (y < yMin || y > yMax) continue;
    if (isLeft ? x > 0.015 : x < -0.015) {
      sx += x;
      sz += z;
      n++;
    }
  }
  if (n < 10) return { x: fallbackX, z: fallbackZ };
  return { x: sx / n, z: sz / n };
}

/**
 * Échantillonne la texture albedo du scan sur un petit canvas hors écran (512×512)
 * afin de distinguer exactement la peau (bras, mains, doigts), le tee-shirt blanc
 * et le jean bleu sans jamais déchirer un vêtement ni couper un avant-bras.
 */
function extractAlbedoBuffer(
  map: THREE.Texture | null | undefined,
  size = 512,
): { data: Uint8ClampedArray; size: number; flipY: boolean } | null {
  if (!map || !map.image || typeof document === 'undefined') return null;
  try {
    const img = map.image as CanvasImageSource & { width?: number; height?: number };
    if (!img.width || !img.height) return null;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    return { data, size, flipY: Boolean(map.flipY) };
  } catch {
    return null;
  }
}

/**
 * Fallback géométrique (utilisé uniquement en test unitaire sans DOM / texture albedo).
 */
function classifyArmVertexFallback(x: number, yn: number, z: number): 0 | 1 | 2 {
  if (yn < 0.408 || yn > 0.78) return 0;
  if (yn >= 0.515 ? x > 0.175 : x > 0.184 && z > -0.02) return 1;
  if (yn >= 0.555 ? x < -0.192 : x < -0.196 && z > 0.025) return 2;
  return 0;
}

/**
 * Segmente proprement les deux bras et mains (1 = gauche +X, 2 = droit -X)
 * par croissance de région (BFS) sur le maillage soudé guidée par la couleur albedo :
 *  - Étape 1 : protège intégralement le tee-shirt blanc (dont les manches) et le jean bleu
 *    depuis l'axe du torse/jambes (le cadran blanc de la montre reste isolé sur le poignet).
 *  - Étape 2 : propage les bras gauche et droit sur toute la peau, montre, bracelets et tatouages.
 */
function segmentArmsColorGuided(
  positions: Float32Array,
  uvs: Float32Array | null,
  indices: Uint32Array | Uint16Array | null,
  vertexCount: number,
  H: number,
  albedo: { data: Uint8ClampedArray; size: number; flipY: boolean } | null,
): Uint8Array {
  const armClass = new Uint8Array(vertexCount);
  if (!albedo || !uvs || !indices || indices.length < 3) {
    for (let i = 0; i < vertexCount; i++) {
      const o3 = i * 3;
      armClass[i] = classifyArmVertexFallback(positions[o3], positions[o3 + 1] / H, positions[o3 + 2]);
    }
    return armClass;
  }

  const { data, size, flipY } = albedo;
  const maxPx = size - 1;
  // 0 = autre (montre, tatouage, ombre), 1 = tee-shirt blanc, 2 = jean bleu, 3 = peau
  const matCls = new Uint8Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    const yn = positions[i * 3 + 1] / H;
    if (yn < 0.36 || yn > 0.78) continue;
    const u = ((uvs[i * 2] % 1) + 1) % 1;
    const v = ((uvs[i * 2 + 1] % 1) + 1) % 1;
    const px = Math.min(maxPx, Math.floor(u * size));
    const py = Math.min(maxPx, Math.floor((flipY ? 1 - v : v) * size));
    const o = (py * size + px) * 4;
    const r = data[o] / 255;
    const g = data[o + 1] / 255;
    const b = data[o + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum > 0.44 && g >= r - 0.025 && r - b < 0.085) matCls[i] = 1;
    else if (b >= r - 0.008 && lum < 0.46) matCls[i] = 2;
    else if (r - b >= 0.06 && r >= g - 0.01 && r > 0.14) matCls[i] = 3;
  }

  // Soudure spatiale (2 mm) pour traverser les coutures UV entre les 3 primitives du scan
  const weldMap = new Map<number, number>();
  const weldOf = new Int32Array(vertexCount).fill(-1);
  let weldCount = 0;
  const INV_CELL = 500; // 2 mm
  for (let i = 0; i < vertexCount; i++) {
    const yn = positions[i * 3 + 1] / H;
    if (yn < 0.36 || yn > 0.78) continue;
    const kx = Math.round(positions[i * 3] * INV_CELL) + 500;
    const ky = Math.round(positions[i * 3 + 1] * INV_CELL) + 500;
    const kz = Math.round(positions[i * 3 + 2] * INV_CELL) + 500;
    const key = kx + ky * 1024 + kz * 1048576;
    let w = weldMap.get(key);
    if (w === undefined) {
      w = weldCount++;
      weldMap.set(key, w);
    }
    weldOf[i] = w;
  }

  const weldShirt = new Uint8Array(weldCount);
  const weldJeans = new Uint8Array(weldCount);
  const weldSkin = new Uint8Array(weldCount);
  const weldX = new Float32Array(weldCount);
  const weldYn = new Float32Array(weldCount);
  const weldN = new Int32Array(weldCount);
  for (let i = 0; i < vertexCount; i++) {
    const w = weldOf[i];
    if (w < 0) continue;
    if (matCls[i] === 1) weldShirt[w]++;
    else if (matCls[i] === 2) weldJeans[w]++;
    else if (matCls[i] === 3) weldSkin[w]++;
    weldX[w] += positions[i * 3];
    weldYn[w] += positions[i * 3 + 1] / H;
    weldN[w]++;
  }
  for (let w = 0; w < weldCount; w++) {
    if (weldN[w] > 0) {
      weldX[w] /= weldN[w];
      weldYn[w] /= weldN[w];
    }
  }

  // Adjacence CSR compacte sur les sommets soudés
  const deg = new Int32Array(weldCount);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = weldOf[indices[t]];
    const b = weldOf[indices[t + 1]];
    const c = weldOf[indices[t + 2]];
    if (a < 0 || b < 0 || c < 0) continue;
    if (a !== b) { deg[a]++; deg[b]++; }
    if (b !== c) { deg[b]++; deg[c]++; }
    if (c !== a) { deg[c]++; deg[a]++; }
  }
  const head = new Int32Array(weldCount + 1);
  for (let w = 0; w < weldCount; w++) head[w + 1] = head[w] + deg[w];
  const nbrs = new Int32Array(head[weldCount]);
  const cur = new Int32Array(head);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = weldOf[indices[t]];
    const b = weldOf[indices[t + 1]];
    const c = weldOf[indices[t + 2]];
    if (a < 0 || b < 0 || c < 0) continue;
    if (a !== b) { nbrs[cur[a]++] = b; nbrs[cur[b]++] = a; }
    if (b !== c) { nbrs[cur[b]++] = c; nbrs[cur[c]++] = b; }
    if (c !== a) { nbrs[cur[c]++] = a; nbrs[cur[a]++] = c; }
  }

  // Étape 1 : BFS des vêtements connectés au torse / aux jambes (protège 100 % tee-shirt + jean)
  const isCloth = new Uint8Array(weldCount);
  const queue = new Int32Array(weldCount);
  let qh = 0;
  let qt = 0;
  for (let w = 0; w < weldCount; w++) {
    if (!(weldShirt[w] > 0 || weldJeans[w] > 0)) continue;
    if (Math.abs(weldX[w]) < 0.13 || (weldYn[w] < 0.405 && Math.abs(weldX[w]) < 0.22)) {
      isCloth[w] = weldShirt[w] >= weldJeans[w] ? 1 : 2;
      queue[qt++] = w;
    }
  }
  while (qh < qt) {
    const u = queue[qh++];
    const start = head[u];
    const end = head[u + 1];
    for (let e = start; e < end; e++) {
      const v = nbrs[e];
      if (isCloth[v]) continue;
      if (weldSkin[v] > weldShirt[v] && weldSkin[v] > weldJeans[v]) continue;
      if (weldShirt[v] > 0 || weldJeans[v] > 0) {
        isCloth[v] = weldShirt[v] >= weldJeans[v] ? 1 : 2;
        queue[qt++] = v;
      }
    }
  }

  // Étape 2 : BFS des bras/mains gauche (+X) et droit (-X) hors vêtements
  const armOfWeld = new Uint8Array(weldCount);
  qh = 0;
  qt = 0;
  for (let w = 0; w < weldCount; w++) {
    if (isCloth[w] || weldYn[w] < 0.40 || weldYn[w] > 0.74) continue;
    if (weldSkin[w] > 0 && weldX[w] > 0.175) {
      armOfWeld[w] = 1;
      queue[qt++] = w;
    } else if (weldSkin[w] > 0 && weldX[w] < -0.175) {
      armOfWeld[w] = 2;
      queue[qt++] = w;
    }
  }
  while (qh < qt) {
    const u = queue[qh++];
    const side = armOfWeld[u];
    const start = head[u];
    const end = head[u + 1];
    for (let e = start; e < end; e++) {
      const v = nbrs[e];
      if (armOfWeld[v] || isCloth[v] || weldYn[v] < 0.40 || weldYn[v] > 0.74) continue;
      if (side === 1 && weldX[v] < 0.12) continue;
      if (side === 2 && weldX[v] > -0.12) continue;
      armOfWeld[v] = side;
      queue[qt++] = v;
    }
  }

  for (let i = 0; i < vertexCount; i++) {
    const w = weldOf[i];
    if (w >= 0) armClass[i] = armOfWeld[w];
  }
  return armClass;
}

/**
 * Mesure le centroïde réel (x, y, z) d'une tranche d'un bras séparé afin de placer
 * précisément les pivots d'épaule, de coude et de poignet sur le scan.
 */
function measureArmClassCenter(
  positions: Float32Array,
  armClass: Uint8Array,
  vertexCount: number,
  targetClass: 1 | 2,
  yMin: number,
  yMax: number,
  fallback: [number, number, number],
): [number, number, number] {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let n = 0;
  const step = vertexCount > 40000 ? 3 : 1;
  for (let i = 0; i < vertexCount; i += step) {
    if (armClass[i] !== targetClass) continue;
    const o3 = i * 3;
    const y = positions[o3 + 1];
    if (y < yMin || y > yMax) continue;
    sx += positions[o3];
    sy += y;
    sz += positions[o3 + 2];
    n++;
  }
  if (n < 10) return fallback;
  return [sx / n, sy / n, sz / n];
}

/**
 * Construit automatiquement un squelette humanoïde complet (22 os standards compatibles
 * Ready Player Me / cameramanWalkRetarget) et des poids de skinning lissés directement
 * sur le maillage original de 3d_scan_man_1.glb sans aucune altération visuelle.
 */
export function buildAutoRiggedScanMan(
  gltf: GLTF,
  targetHeightMeters: number,
  maxAnisotropy: number,
  enableShadows: boolean,
  anatomy: MaleAnatomyLandmarks = DEFAULT_MALE_ANATOMY_LANDMARKS,
): ScanManAutoRigResult {
  const { geometry, material, vertexCount, triangleCount } = mergeScanMeshesNormalized(
    gltf,
    targetHeightMeters,
  );
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const positions = posAttr.array as Float32Array;
  const uvAttr = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const uvs = uvAttr ? (uvAttr.array as Float32Array) : null;
  const H = targetHeightMeters;

  // Amélioration de netteté des textures originales sans altérer aucune couleur
  const textures = new Set<THREE.Texture>();
  const mats = new Set<THREE.Material>([material]);
  [
    material.map,
    material.normalMap,
    material.roughnessMap,
    material.metalnessMap,
    material.aoMap,
    material.emissiveMap,
  ].forEach((tex) => {
    if (!tex) return;
    if (tex === material.map || tex === material.normalMap) {
      tex.anisotropy = maxAnisotropy;
    }
    textures.add(tex);
  });
  if (typeof material.envMapIntensity === 'number') {
    material.envMapIntensity = 0.72;
  }
  // Évite tout trou transparent à l'intérieur des paumes/poches une fois les mains détachées
  material.side = THREE.DoubleSide;

  // 1. Segmentation couleur-guidée des deux bras/mains (zéro déchirure sur tee-shirt/jean)
  const rawIndexAttr = geometry.getIndex();
  const rawIndices = rawIndexAttr ? (rawIndexAttr.array as Uint32Array | Uint16Array) : null;
  const albedo = extractAlbedoBuffer(material.map, 512);
  const armClass = segmentArmsColorGuided(positions, uvs, rawIndices, vertexCount, H, albedo);

  // Filtrage chirurgical des seuls triangles-ponts (main/poignet <-> jean/ourlet) sous yn <= 0.665.
  // Les manches du tee-shirt et le haut des bras restent 100 % connectés au-dessus.
  let finalTriangleCount = triangleCount;
  if (rawIndices && rawIndices.length >= 3) {
    const kept = new Uint32Array(rawIndices.length);
    let keptCount = 0;
    const cutLimitY = 0.665 * H;
    for (let t = 0; t + 2 < rawIndices.length; t += 3) {
      const a = rawIndices[t];
      const b = rawIndices[t + 1];
      const c = rawIndices[t + 2];
      const ca = armClass[a];
      const cb = armClass[b];
      const cc = armClass[c];
      if (ca !== cb || cb !== cc) {
        const avgY = (positions[a * 3 + 1] + positions[b * 3 + 1] + positions[c * 3 + 1]) / 3;
        if (avgY <= cutLimitY) continue;
      }
      kept[keptCount++] = a;
      kept[keptCount++] = b;
      kept[keptCount++] = c;
    }
    if (keptCount < rawIndices.length) {
      geometry.setIndex(new THREE.BufferAttribute(kept.slice(0, keptCount), 1));
      finalTriangleCount = Math.floor(keptCount / 3);
      geometry.computeBoundingSphere();
    }
  }

  // 2. Mesures anatomiques réelles directement sur le scan normalisé (+X = gauche, +Y = haut, +Z = avant)
  const lHip = measureLegCenter(positions, vertexCount, 0.43 * H, 0.47 * H, true, 0.11, 0.02);
  const rHip = measureLegCenter(positions, vertexCount, 0.43 * H, 0.47 * H, false, -0.11, 0.0);
  const lKnee = measureLegCenter(positions, vertexCount, 0.23 * H, 0.28 * H, true, 0.11, 0.01);
  const rKnee = measureLegCenter(positions, vertexCount, 0.23 * H, 0.28 * H, false, -0.14, -0.04);
  const lAnkle = measureLegCenter(positions, vertexCount, 0.06 * H, 0.10 * H, true, 0.12, -0.03);
  const rAnkle = measureLegCenter(positions, vertexCount, 0.06 * H, 0.10 * H, false, -0.16, -0.07);

  const pLArmMeasured = measureArmClassCenter(
    positions, armClass, vertexCount, 1, 0.69 * H, 0.74 * H, [0.225, 0.71 * H, -0.056],
  );
  const pLForeMeasured = measureArmClassCenter(
    positions, armClass, vertexCount, 1, 0.58 * H, 0.64 * H, [0.242, 0.61 * H, -0.028],
  );
  const pLHandMeasured = measureArmClassCenter(
    positions, armClass, vertexCount, 1, 0.44 * H, 0.51 * H, [0.22, 0.47 * H, 0.05],
  );

  const pRArmMeasured = measureArmClassCenter(
    positions, armClass, vertexCount, 2, 0.69 * H, 0.74 * H, [-0.202, 0.71 * H, -0.011],
  );
  const pRForeMeasured = measureArmClassCenter(
    positions, armClass, vertexCount, 2, 0.58 * H, 0.64 * H, [-0.243, 0.61 * H, 0.012],
  );
  const pRHandMeasured = measureArmClassCenter(
    positions, armClass, vertexCount, 2, 0.44 * H, 0.51 * H, [-0.209, 0.47 * H, 0.084],
  );

  // 2. Création de la hiérarchie osseuse en repère monde Y-up / +Z-avant
  const makeBone = (
    name: string,
    parent: THREE.Object3D | null,
    worldPos: [number, number, number],
    parentWorldPos: [number, number, number] | null,
  ): THREE.Bone => {
    const b = new THREE.Bone();
    b.name = name;
    if (parentWorldPos) {
      b.position.set(
        worldPos[0] - parentWorldPos[0],
        worldPos[1] - parentWorldPos[1],
        worldPos[2] - parentWorldPos[2],
      );
    } else {
      b.position.set(worldPos[0], worldPos[1], worldPos[2]);
    }
    if (parent) parent.add(b);
    return b;
  };

  // Alignement de la colonne vertébrale avec la courbure anatomique relative du squelette ZBrush
  // (bornée dans l'épaisseur du torse de 3d_scan_man_1.glb pour que chaque os reste strictement dedans)
  const relCurveZ = (zSkel: number): number =>
    THREE.MathUtils.clamp((zSkel - anatomy.hipsZ) * 0.72, -0.04, 0.045);

  const pHips: [number, number, number] = [0, anatomy.hipsY * H, -0.01];
  const pSpine: [number, number, number] = [0, anatomy.spineY * H, -0.01 + relCurveZ(anatomy.spineZ)];
  const pSpine1: [number, number, number] = [0, anatomy.spine1Y * H, -0.01 + relCurveZ(anatomy.spine1Z)];
  const pSpine2: [number, number, number] = [0, anatomy.spine2Y * H, -0.01 + relCurveZ(anatomy.spine2Z)];
  const pNeck: [number, number, number] = [0, anatomy.neckY * H, 0.005 + relCurveZ(anatomy.neckZ) * 0.5];
  const pHead: [number, number, number] = [0, anatomy.skullY * H, 0.025 + relCurveZ(anatomy.skullZ) * 0.25];

  const shoulderY = THREE.MathUtils.clamp(anatomy.shoulderY, 0.77, 0.8) * H;
  const armSocketY = 0.772 * H;
  const elbowY = THREE.MathUtils.clamp(anatomy.elbowY, 0.59, 0.64) * H;
  const wristY = THREE.MathUtils.clamp(anatomy.wristY, 0.485, 0.52) * H;

  const pLShoulder: [number, number, number] = [0.085, shoulderY, -0.025];
  const pLArm: [number, number, number] = [
    THREE.MathUtils.clamp(pLArmMeasured[0], 0.195, 0.225),
    armSocketY,
    pLArmMeasured[2],
  ];
  const pLForeArm: [number, number, number] = [pLForeMeasured[0], elbowY, pLForeMeasured[2]];
  const pLHand: [number, number, number] = [pLHandMeasured[0], wristY, pLHandMeasured[2]];

  const pRShoulder: [number, number, number] = [-0.085, shoulderY, -0.025];
  const pRArm: [number, number, number] = [
    THREE.MathUtils.clamp(pRArmMeasured[0], -0.225, -0.195),
    armSocketY,
    pRArmMeasured[2],
  ];
  const pRForeArm: [number, number, number] = [pRForeMeasured[0], elbowY, pRForeMeasured[2]];
  const pRHand: [number, number, number] = [pRHandMeasured[0], wristY, pRHandMeasured[2]];

  const hipJointY = anatomy.hipJointY * H;
  const kneeJointY = anatomy.kneeY * H;
  const ankleJointY = anatomy.ankleY * H;
  const toeJointY = Math.max(0.014, anatomy.toeY) * H;
  const toeOffZ = THREE.MathUtils.clamp(anatomy.toeForwardZ + 0.025, 0.11, 0.145);

  const pLUpLeg: [number, number, number] = [THREE.MathUtils.clamp(lHip.x, 0.08, 0.14), hipJointY, lHip.z];
  const pLLeg: [number, number, number] = [THREE.MathUtils.clamp(lKnee.x, 0.08, 0.15), kneeJointY, lKnee.z];
  const pLFoot: [number, number, number] = [THREE.MathUtils.clamp(lAnkle.x, 0.08, 0.16), ankleJointY, lAnkle.z];
  const pLToe: [number, number, number] = [pLFoot[0], toeJointY, pLFoot[2] + toeOffZ];

  const pRUpLeg: [number, number, number] = [THREE.MathUtils.clamp(rHip.x, -0.14, -0.08), hipJointY, rHip.z];
  const pRLeg: [number, number, number] = [THREE.MathUtils.clamp(rKnee.x, -0.16, -0.08), kneeJointY, rKnee.z];
  const pRFoot: [number, number, number] = [THREE.MathUtils.clamp(rAnkle.x, -0.18, -0.09), ankleJointY, rAnkle.z];
  const pRToe: [number, number, number] = [pRFoot[0], toeJointY, pRFoot[2] + toeOffZ];

  const hips = makeBone('Hips', null, pHips, null);
  const spine = makeBone('Spine', hips, pSpine, pHips);
  const spine1 = makeBone('Spine1', spine, pSpine1, pSpine);
  const spine2 = makeBone('Spine2', spine1, pSpine2, pSpine1);
  const neck = makeBone('Neck', spine2, pNeck, pSpine2);
  const head = makeBone('Head', neck, pHead, pNeck);

  const leftShoulder = makeBone('LeftShoulder', spine2, pLShoulder, pSpine2);
  const leftArm = makeBone('LeftArm', leftShoulder, pLArm, pLShoulder);
  const leftForeArm = makeBone('LeftForeArm', leftArm, pLForeArm, pLArm);
  const leftHand = makeBone('LeftHand', leftForeArm, pLHand, pLForeArm);

  const rightShoulder = makeBone('RightShoulder', spine2, pRShoulder, pSpine2);
  const rightArm = makeBone('RightArm', rightShoulder, pRArm, pRShoulder);
  const rightForeArm = makeBone('RightForeArm', rightArm, pRForeArm, pRArm);
  const rightHand = makeBone('RightHand', rightForeArm, pRHand, pRForeArm);

  const leftUpLeg = makeBone('LeftUpLeg', hips, pLUpLeg, pHips);
  const leftLeg = makeBone('LeftLeg', leftUpLeg, pLLeg, pLUpLeg);
  const leftFoot = makeBone('LeftFoot', leftLeg, pLFoot, pLLeg);
  const leftToeBase = makeBone('LeftToeBase', leftFoot, pLToe, pLFoot);

  const rightUpLeg = makeBone('RightUpLeg', hips, pRUpLeg, pHips);
  const rightLeg = makeBone('RightLeg', rightUpLeg, pRLeg, pRUpLeg);
  const rightFoot = makeBone('RightFoot', rightLeg, pRFoot, pRLeg);
  const rightToeBase = makeBone('RightToeBase', rightFoot, pRToe, pRFoot);

  const boneList: THREE.Bone[] = [
    hips, // 0
    spine, // 1
    spine1, // 2
    spine2, // 3
    neck, // 4
    head, // 5
    leftShoulder, // 6
    leftArm, // 7
    leftForeArm, // 8
    leftHand, // 9
    rightShoulder, // 10
    rightArm, // 11
    rightForeArm, // 12
    rightHand, // 13
    leftUpLeg, // 14
    leftLeg, // 15
    leftFoot, // 16
    leftToeBase, // 17
    rightUpLeg, // 18
    rightLeg, // 19
    rightFoot, // 20
    rightToeBase, // 21
  ];

  // 3. Calcul des poids de skinning lissés par sommet (4 influences max, somme exacte = 1)
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);
  const legSplitX = (pLUpLeg[0] + pRUpLeg[0]) * 0.5;

  for (let i = 0; i < vertexCount; i++) {
    const o3 = i * 3;
    const x = positions[o3];
    const y = positions[o3 + 1];
    const z = positions[o3 + 2];
    const yn = y / H;

    // Accumulateur léger (4 slots principaux)
    let i0 = 0;
    let w0 = 0;
    let i1 = 0;
    let w1 = 0;
    let i2 = 0;
    let w2 = 0;
    let i3 = 0;
    let w3 = 0;

    const addWeight = (boneIdx: number, w: number) => {
      if (w <= 1e-4) return;
      if (w > w0) {
        i3 = i2; w3 = w2;
        i2 = i1; w2 = w1;
        i1 = i0; w1 = w0;
        i0 = boneIdx; w0 = w;
      } else if (w > w1) {
        i3 = i2; w3 = w2;
        i2 = i1; w2 = w1;
        i1 = boneIdx; w1 = w;
      } else if (w > w2) {
        i3 = i2; w3 = w2;
        i2 = boneIdx; w2 = w;
      } else if (w > w3) {
        i3 = boneIdx; w3 = w;
      }
    };

    const cls = armClass[i];
    const elbowNorm = elbowY / H;
    const wristNorm = wristY / H;
    const hipNorm = anatomy.hipJointY;
    const kneeNorm = anatomy.kneeY;
    const ankleNorm = anatomy.ankleY;

    if (cls === 1 || cls === 2) {
      // 100 % chaîne bras/main sous la manche : transition douce tout en haut du deltoïde
      const shoulderBlend = smoothstep(0.71, 0.79, yn);
      const armW = 1 - shoulderBlend;
      const elbowBlend = smoothstep(elbowNorm - 0.036, elbowNorm + 0.036, yn);
      const wristBlend = smoothstep(wristNorm - 0.018, wristNorm + 0.024, yn);

      if (cls === 1) {
        addWeight(7, armW * elbowBlend);
        addWeight(8, armW * (1 - elbowBlend) * wristBlend);
        addWeight(9, armW * (1 - wristBlend));
        if (shoulderBlend > 1e-3) {
          addWeight(6, shoulderBlend * 0.75);
          addWeight(3, shoulderBlend * 0.25);
        }
      } else {
        addWeight(11, armW * elbowBlend);
        addWeight(12, armW * (1 - elbowBlend) * wristBlend);
        addWeight(13, armW * (1 - wristBlend));
        if (shoulderBlend > 1e-3) {
          addWeight(10, shoulderBlend * 0.75);
          addWeight(3, shoulderBlend * 0.25);
        }
      }
    } else {
      // Poids de la chaîne jambes alignés sur les vraies articulations anatomiques (hanche, genou, cheville)
      const legZone = 1 - smoothstep(hipNorm - 0.055, hipNorm + 0.035, yn);
      if (legZone > 1e-3) {
        const leftFrac = yn < kneeNorm + 0.07 ? (x >= legSplitX ? 1 : 0) : smoothstep(-0.045, 0.045, x - legSplitX);
        const rightFrac = 1 - leftFrac;

        const kneeBlend = smoothstep(kneeNorm - 0.042, kneeNorm + 0.042, yn); // 0 = mollet, 1 = cuisse
        const ankleBlend = smoothstep(ankleNorm - 0.018, ankleNorm + 0.026, yn); // 0 = pied, 1 = mollet

        const lToeAmt = (1 - smoothstep(0.03, 0.06, yn)) * smoothstep(pLFoot[2] + 0.045, pLFoot[2] + 0.09, z);
        const rToeAmt = (1 - smoothstep(0.03, 0.06, yn)) * smoothstep(pRFoot[2] + 0.045, pRFoot[2] + 0.09, z);

        if (leftFrac > 1e-3) {
          const wUp = kneeBlend * leftFrac * legZone;
          const wLow = (1 - kneeBlend) * ankleBlend * leftFrac * legZone;
          const wFoot = (1 - ankleBlend) * (1 - lToeAmt) * leftFrac * legZone;
          const wToe = (1 - ankleBlend) * lToeAmt * leftFrac * legZone;
          addWeight(14, wUp);
          addWeight(15, wLow);
          addWeight(16, wFoot);
          addWeight(17, wToe);
        }
        if (rightFrac > 1e-3) {
          const wUp = kneeBlend * rightFrac * legZone;
          const wLow = (1 - kneeBlend) * ankleBlend * rightFrac * legZone;
          const wFoot = (1 - ankleBlend) * (1 - rToeAmt) * rightFrac * legZone;
          const wToe = (1 - ankleBlend) * rToeAmt * rightFrac * legZone;
          addWeight(18, wUp);
          addWeight(19, wLow);
          addWeight(20, wFoot);
          addWeight(21, wToe);
        }
      }

      // Poids du rachis / cou / crâne + suivi continu du bord inférieur de manche sur le bras
      // pour que le tissu blanc sous la manche bouge AVEC le biceps (zéro rabat triangulaire).
      const upperZone = 1 - legZone;
      if (upperZone > 1e-3) {
        const absX = Math.abs(x);
        let sleeveZone = 0;
        if (yn >= 0.655 && yn <= 0.84 && absX > 0.145) {
          const botFade = smoothstep(0.655, 0.68, yn);
          const topFade = 1 - smoothstep(0.798, 0.84, yn);
          const highT = smoothstep(0.725, 0.79, yn);
          // Sous yn = 0.73 : la paroi thoracique (<=0.158) reste fixe, le dessous de manche (>=0.198) suit le bras à 100 %
          const innerEdge = 0.158 * (1 - highT) + 0.145 * highT;
          const outerEdge = 0.198 * (1 - highT) + 0.215 * highT;
          const latFade = smoothstep(innerEdge, outerEdge, absX);
          sleeveZone = upperZone * botFade * topFade * latFade;
        }

        const torsoZone = Math.max(0, upperZone - sleeveZone);
        if (sleeveZone > 1e-3) {
          const armShare =
            (1 - smoothstep(0.725, 0.79, yn)) * smoothstep(0.165, 0.205, absX);
          const shoulderShare = 1 - armShare;
          if (x >= 0) {
            addWeight(7, sleeveZone * armShare);
            addWeight(6, sleeveZone * shoulderShare);
          } else {
            addWeight(11, sleeveZone * armShare);
            addWeight(10, sleeveZone * shoulderShare);
          }
        }

        if (torsoZone > 1e-3) {
          const s0 = anatomy.hipsY + 0.01;
          const s1 = (anatomy.spineY + anatomy.spine1Y) * 0.5;
          const s2 = (anatomy.spine1Y + anatomy.spine2Y) * 0.5;
          const sn = (anatomy.spine2Y + anatomy.neckY) * 0.5 + 0.025;
          const sh = (anatomy.neckY + anatomy.skullY) * 0.5 - 0.005;

          const tHips = 1 - smoothstep(s0 - 0.02, s0 + 0.045, yn);
          const tSpine = smoothstep(s0 - 0.02, s0 + 0.045, yn) * (1 - smoothstep(s1 - 0.035, s1 + 0.035, yn));
          const tSpine1 = smoothstep(s1 - 0.035, s1 + 0.035, yn) * (1 - smoothstep(s2 - 0.03, s2 + 0.03, yn));
          const tSpine2 = smoothstep(s2 - 0.03, s2 + 0.03, yn) * (1 - smoothstep(sn - 0.025, sn + 0.025, yn));
          const tNeck = smoothstep(sn - 0.025, sn + 0.025, yn) * (1 - smoothstep(sh - 0.018, sh + 0.022, yn));
          const tHead = smoothstep(sh - 0.018, sh + 0.022, yn);

          addWeight(0, torsoZone * tHips);
          addWeight(1, torsoZone * tSpine);
          addWeight(2, torsoZone * tSpine1);
          addWeight(3, torsoZone * tSpine2);
          addWeight(4, torsoZone * tNeck);
          addWeight(5, torsoZone * tHead);
        }
      }
    }

    const sum = w0 + w1 + w2 + w3;
    const o4 = i * 4;
    if (sum > 1e-6) {
      const inv = 1 / sum;
      skinIndices[o4] = i0;
      skinIndices[o4 + 1] = i1;
      skinIndices[o4 + 2] = i2;
      skinIndices[o4 + 3] = i3;
      skinWeights[o4] = w0 * inv;
      skinWeights[o4 + 1] = w1 * inv;
      skinWeights[o4 + 2] = w2 * inv;
      skinWeights[o4 + 3] = w3 * inv;
    } else {
      skinIndices[o4] = 0;
      skinWeights[o4] = 1;
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  // 4. Assemblage du SkinnedMesh et liaison du squelette dans le repère exact du modèle
  const model = new THREE.Group();
  model.name = 'official_scan_man_model';

  const skinnedMesh = new THREE.SkinnedMesh(geometry, material);
  skinnedMesh.name = 'official_scan_man_mesh';
  skinnedMesh.castShadow = enableShadows;
  skinnedMesh.receiveShadow = enableShadows;
  skinnedMesh.frustumCulled = false;

  model.add(skinnedMesh);
  model.add(hips);
  model.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);
  skinnedMesh.bind(skeleton);

  return {
    model,
    skinnedMesh,
    bones: {
      hips,
      spine,
      spine1,
      spine2,
      neck,
      head,
      leftShoulder,
      rightShoulder,
      leftArm,
      rightArm,
      leftForeArm,
      rightForeArm,
      leftHand,
      rightHand,
      leftUpLeg,
      rightUpLeg,
      leftLeg,
      rightLeg,
      leftFoot,
      rightFoot,
      leftToeBase,
      rightToeBase,
    },
    geometries: new Set([geometry]),
    materials: mats,
    textures,
    vertexCount,
    triangleCount: finalTriangleCount,
    jointCount: boneList.length,
  };
}
