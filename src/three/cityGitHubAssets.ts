import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  CITY_GITHUB_ASSETS,
  getCityAssetUrl,
  type CityAssetId,
  type CityGitHubAssetDef,
} from '../utils/cityGitHubManifest';
import { getGroundHeightAt, type WorldBoxCollider } from '../utils/openWorldData';
import {
  enqueueGlbParse,
  fetchGlbBufferCached,
  invalidateGlbBufferCache,
} from './glbLoaderUtils';
import {
  cullTinySubmeshes,
  sanitizeGlbMaterialForRealtime,
} from './glbSceneSanitizer';

export interface CityAssetsProgress {
  loadedModels: number;
  totalModels: number;
  loadedInstances: number;
  failedModels: string[];
}

export interface CityGitHubAssemblyHandle {
  group: THREE.Group;
  updateVisibility: (playerX: number, playerZ: number) => void;
  dispose: () => void;
}

export interface CityGitHubAssemblyCallbacks {
  onProgress?: (progress: CityAssetsProgress) => void;
  onAssetLoaded?: (def: CityGitHubAssetDef, colliders: WorldBoxCollider[]) => void;
  onReplaceProcedural?: (kind: 'palms' | 'poles') => void;
}

interface NormalizedTemplate {
  template: THREE.Group;
  rawSize: THREE.Vector3;
  scale: number;
  halfW: number;
  halfD: number;
  height: number;
  disposableGeos: Set<THREE.BufferGeometry>;
  disposableMats: Set<THREE.Material>;
  disposableTexs: Set<THREE.Texture>;
}

/**
 * Calcule la boîte englobante en ignorant les objets non-mesh (caméras, lumières, pivots vides)
 * puis normalise l'échelle réelle et ancre le bas-centre strictement à y = 0.
 */
export function normalizeGlbToGround(
  rawScene: THREE.Object3D,
  fitMode: 'height' | 'footprint',
  targetSize: number,
  rotX = 0,
): {
  wrapper: THREE.Group;
  rawSize: THREE.Vector3;
  scale: number;
  normalizedSize: THREE.Vector3;
} {
  if (rotX !== 0) {
    rawScene.rotation.x += rotX;
  }
  rawScene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let hasMesh = false;
  rawScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    const meshBox = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    if (!hasMesh) {
      box.copy(meshBox);
      hasMesh = true;
    } else {
      box.union(meshBox);
    }
  });

  if (!hasMesh) {
    box.setFromObject(rawScene);
  }

  const rawSize = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(rawSize);
  box.getCenter(center);

  const metric =
    fitMode === 'height'
      ? Math.max(0.001, rawSize.y)
      : Math.max(0.001, Math.max(rawSize.x, rawSize.z));
  const scale = targetSize / metric;

  const wrapper = new THREE.Group();
  rawScene.scale.multiplyScalar(scale);
  rawScene.position.set(
    rawScene.position.x - center.x * scale,
    rawScene.position.y - box.min.y * scale,
    rawScene.position.z - center.z * scale,
  );
  wrapper.add(rawScene);
  wrapper.updateMatrixWorld(true);

  const normalizedSize = rawSize.clone().multiplyScalar(scale);
  return { wrapper, rawSize, scale, normalizedSize };
}

function tuneMaterialsAndCollectResources(
  root: THREE.Object3D,
  maxAniso: number,
  castShadow: boolean,
  receiveShadow: boolean,
  disposableGeos: Set<THREE.BufferGeometry>,
  disposableMats: Set<THREE.Material>,
  disposableTexs: Set<THREE.Texture>,
  maxTextureSize = 1024,
) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = true;
    if (mesh.geometry) disposableGeos.add(mesh.geometry);

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      disposableMats.add(mat);
      sanitizeGlbMaterialForRealtime(mat, {
        maxAniso,
        maxTextureSize,
        simplifyPhysical: true,
        envMapIntensity: 0.85,
      });
      const std = mat as THREE.MeshStandardMaterial;
      const texSlots: Array<THREE.Texture | null | undefined> = [
        std.map,
        std.normalMap,
        std.roughnessMap,
        std.metalnessMap,
        std.emissiveMap,
        std.aoMap,
      ];
      for (const tex of texSlots) {
        if (!tex) continue;
        disposableTexs.add(tex);
      }
    }
  });
}

const templateCache = new Map<CityAssetId, NormalizedTemplate>();
const templatePromiseCache = new Map<CityAssetId, Promise<NormalizedTemplate>>();
let sharedCityLoader: GLTFLoader | null = null;
let activeCityPreloadPromise: Promise<void> | null = null;

// Ordre héro du plus léger au plus lourd pour afficher un maximum de bâtiments très vite
const HERO_PRIORITY_ORDER: readonly CityAssetId[] = [
  'tesla',
  'villa',
  'asian_city',
  'singapore',
  'atlanta_office',
  'house_exterior',
  'house_modern_01',
  'villa_luxury',
];

function getSharedCityLoader(): GLTFLoader {
  if (!sharedCityLoader) {
    sharedCityLoader = new GLTFLoader();
    sharedCityLoader.setCrossOrigin('anonymous');
  }
  return sharedCityLoader;
}

function getOrderedCityAssets(): CityGitHubAssetDef[] {
  const core = CITY_GITHUB_ASSETS.filter((a) => a.tier === 'core');
  const heroRank = new Map<CityAssetId, number>(
    HERO_PRIORITY_ORDER.map((id, i) => [id, i]),
  );
  const hero = CITY_GITHUB_ASSETS.filter((a) => a.tier === 'hero').sort(
    (a, b) => (heroRank.get(a.id) ?? 99) - (heroRank.get(b.id) ?? 99),
  );
  return [...core, ...hero];
}

function parseBufferToGroup(loader: GLTFLoader, buffer: ArrayBuffer): Promise<THREE.Group> {
  return new Promise<THREE.Group>((resolve, reject) => {
    loader.parse(
      buffer.slice(0),
      '',
      (gltf) => resolve(gltf.scene),
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
    );
  });
}

function loadAndBuildTemplateOnce(
  def: CityGitHubAssetDef,
  maxAniso: number,
  enableShadows: boolean,
): Promise<NormalizedTemplate> {
  const ready = templateCache.get(def.id);
  if (ready) {
    ready.template.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = Boolean(def.castShadow && enableShadows);
      mesh.receiveShadow = Boolean(def.receiveShadow && enableShadows);
    });
    return Promise.resolve(ready);
  }

  const pending = templatePromiseCache.get(def.id);
  if (pending) return pending;

  const url = getCityAssetUrl(def.relativePath);
  const loader = getSharedCityLoader();

  const p = (async () => {
    const buffer = await fetchGlbBufferCached(url, 45000);
    // Parsing strictement sérialisé avec pause entre modèles pour garder l'UI fluide à 60 FPS
    const rawScene = await enqueueGlbParse(async () => {
      try {
        return await parseBufferToGroup(loader, buffer);
      } catch (err) {
        invalidateGlbBufferCache(url);
        throw err;
      }
    }, 16);
    return buildAndCacheTemplate(rawScene, def, maxAniso, enableShadows);
  })().catch((err) => {
    templatePromiseCache.delete(def.id);
    throw err;
  });

  templatePromiseCache.set(def.id, p);
  return p;
}

/** Retourne vrai si le template GLB spécifié est déjà parsé, normalisé et prêt en mémoire. */
export function isCityTemplateReady(id: CityAssetId): boolean {
  return templateCache.has(id);
}

/** Retourne le nombre de templates de ville déjà parsés et prêts en mémoire. */
export function getReadyCityTemplateCount(): number {
  return templateCache.size;
}

/** Retourne vrai si l'ensemble des modèles GLB de la ville sont prêts en mémoire. */
export function areAllCityTemplatesReady(): boolean {
  return CITY_GITHUB_ASSETS.every((def) => templateCache.has(def.id));
}

/**
 * Télécharge, parse, normalise et optimise TOUS les modèles GLB de la ville dans
 * `templateCache` avant l'entrée dans le monde ouvert. Chaque fichier bénéficie
 * d'une nouvelle tentative rapide en cas d'échec réseau transitoire, et le compteur
 * avance toujours jusqu'à `total` pour ne jamais bloquer l'écran de chargement.
 */
export async function ensureAllCityTemplatesLoaded(
  maxAniso = 4,
  enableShadows = true,
  onProgress?: (info: {
    downloaded: number;
    parsed: number;
    total: number;
    failed: string[];
  }) => void,
): Promise<{ loaded: number; total: number; failed: string[] }> {
  const queue = getOrderedCityAssets();
  const total = queue.length;
  let downloaded = 0;
  let parsed = 0;
  const failed: string[] = [];

  const emit = () => {
    onProgress?.({
      downloaded,
      parsed,
      total,
      failed: [...failed],
    });
  };
  emit();

  // Étape 1 : téléchargements parallèles (cache binaire partagé)
  let dlIdx = 0;
  const dlWorkers = Array.from({ length: Math.min(6, total) }, async () => {
    while (dlIdx < queue.length) {
      const def = queue[dlIdx++];
      if (templateCache.has(def.id)) {
        downloaded += 1;
        emit();
        continue;
      }
      const url = getCityAssetUrl(def.relativePath);
      try {
        await fetchGlbBufferCached(url, 32000);
      } catch {
        invalidateGlbBufferCache(url);
        try {
          await fetchGlbBufferCached(url, 25000);
        } catch {
          // L'étape suivante marquera proprement l'asset en échec sans bloquer
        }
      } finally {
        downloaded += 1;
        emit();
      }
    }
  });
  await Promise.all(dlWorkers);

  // Étape 2 : parsing + normalisation + optimisation matériau/texture sérialisés
  for (const def of queue) {
    if (templateCache.has(def.id)) {
      parsed += 1;
      emit();
      continue;
    }
    try {
      await loadAndBuildTemplateOnce(def, maxAniso, enableShadows);
    } catch {
      // 1 nouvelle tentative rapide si le binaire était corrompu
      try {
        invalidateGlbBufferCache(getCityAssetUrl(def.relativePath));
        await loadAndBuildTemplateOnce(def, maxAniso, enableShadows);
      } catch {
        failed.push(def.id);
      }
    } finally {
      parsed += 1;
      emit();
    }
  }

  return { loaded: parsed - failed.length, total, failed };
}

/**
 * Précharge d'abord tous les fichiers binaires GLB de la ville en parallèle (zéro blocage
 * du thread principal), puis parse et normalise chaque modèle l'un après l'autre avec
 * respiration entre les frames. Idempotent.
 */
export function preloadGitHubCityAssets(
  concurrency = 6,
  onAssetSettled?: (loaded: number, total: number) => void,
): Promise<void> {
  if (activeCityPreloadPromise) return activeCityPreloadPromise;

  const queue = getOrderedCityAssets();
  const total = queue.length;
  let idx = 0;
  let settled = 0;

  // Phase 1 : téléchargement réseau pur en parallèle (aucun parsing 3D ici)
  const downloadWorkers = Array.from(
    { length: Math.min(Math.max(1, concurrency), total) },
    async () => {
      while (idx < queue.length) {
        const def = queue[idx++];
        const url = getCityAssetUrl(def.relativePath);
        try {
          await fetchGlbBufferCached(url, 45000);
        } catch {
          // Réessai transparent dans ensureAllCityTemplatesLoaded / assembleGitHubCityAssets
        } finally {
          settled += 1;
          onAssetSettled?.(settled, total);
        }
      }
    },
  );

  // Phase 2 : dès que les téléchargements finissent, pré-parsing sérialisé un par un
  activeCityPreloadPromise = Promise.all(downloadWorkers).then(async () => {
    for (const def of queue) {
      try {
        await loadAndBuildTemplateOnce(def, 4, true);
      } catch {
        // Ignoré ici : ensureAllCityTemplatesLoaded / assembleGitHubCityAssets gère l'état final
      }
    }
  });

  return activeCityPreloadPromise;
}

function buildAndCacheTemplate(
  rawScene: THREE.Group,
  def: CityGitHubAssetDef,
  maxAniso: number,
  enableShadows: boolean,
): NormalizedTemplate {
  const cached = templateCache.get(def.id);
  if (cached) {
    cached.template.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = Boolean(def.castShadow && enableShadows);
      mesh.receiveShadow = Boolean(def.receiveShadow && enableShadows);
    });
    return cached;
  }

  const { wrapper, rawSize, scale, normalizedSize } = normalizeGlbToGround(
    rawScene,
    def.fitMode,
    def.targetSize,
    def.rotX ?? 0,
  );

  const disposableGeos = new Set<THREE.BufferGeometry>();
  const disposableMats = new Set<THREE.Material>();
  const disposableTexs = new Set<THREE.Texture>();

  // Budget texture ajusté par catégorie pour limiter la bande passante GPU mobile/desktop
  const maxTexSize =
    def.id === 'bollard' ||
    def.id === 'bench' ||
    def.id === 'light_modern' ||
    def.id === 'light_double' ||
    def.id === 'billboard_low' ||
    def.id === 'billboard_jack' ||
    def.id === 'billboard_old' ||
    def.id === 'palm'
      ? 512
      : def.id === 'tesla' || def.id === 'singapore' || def.id === 'atlanta_office'
        ? 1024
        : 768;

  // Les petits props et villas denses ne projettent pas d'ombre dynamique (gain majeur sur le shadow pass)
  const shouldCastShadow = Boolean(
    enableShadows &&
      def.castShadow &&
      (def.id === 'singapore' ||
        def.id === 'chicago' ||
        def.id === 'atlanta_office' ||
        def.id === 'tesla'),
  );

  tuneMaterialsAndCollectResources(
    wrapper,
    maxAniso,
    shouldCastShadow,
    Boolean(def.receiveShadow && enableShadows),
    disposableGeos,
    disposableMats,
    disposableTexs,
    maxTexSize,
  );

  // Allège les micro-détails (< 8 cm) invisibles sur les bâtiments et villas multi-meshes
  if (
    def.id === 'villa_luxury' ||
    def.id === 'house_modern_01' ||
    def.id === 'house_exterior' ||
    def.id === 'house_modern' ||
    def.id === 'villa' ||
    def.id === 'chicago' ||
    def.id === 'atlanta_office'
  ) {
    cullTinySubmeshes(wrapper, 0.08);
  }

  // Vérifie une empreinte de sécurité bornée si un GLB avait des proportions inattendues
  const maxHalfExtent = def.reserveHalfW ?? Math.min(18, normalizedSize.x * 0.5);
  const maxHalfDepth = def.reserveHalfD ?? Math.min(18, normalizedSize.z * 0.5);

  const built: NormalizedTemplate = {
    template: wrapper,
    rawSize,
    scale,
    halfW: maxHalfExtent,
    halfD: maxHalfDepth,
    height: normalizedSize.y,
    disposableGeos,
    disposableMats,
    disposableTexs,
  };
  templateCache.set(def.id, built);
  return built;
}

/**
 * Charge et assemble progressivement tous les modèles GLB sélectionnés du dépôt
 * dorcocremasgusto-bit/VICE-CITY-MODEL en réutilisant chaque géométrie/matériau
 * 2 à 28 fois dans la ville (sans re-télécharger le même fichier).
 */
export function assembleGitHubCityAssets(
  maxAniso: number,
  enableShadows: boolean,
  callbacks: CityGitHubAssemblyCallbacks = {},
): CityGitHubAssemblyHandle {
  const group = new THREE.Group();
  group.name = 'github_vice_city_assets';

  let disposed = false;
  const queue = getOrderedCityAssets();
  const totalModels = queue.length;
  let loadedModels = 0;
  let loadedInstances = 0;
  const failedModels: string[] = [];

  const emitProgress = () => {
    callbacks.onProgress?.({
      loadedModels,
      totalModels,
      loadedInstances,
      failedModels: [...failedModels],
    });
  };

  const getCullRadiusSq = (id: CityAssetId): number => {
    if (id === 'bollard' || id === 'bench') return 90 * 90;
    if (id === 'light_modern' || id === 'light_double') return 145 * 145;
    if (
      id === 'billboard_low' ||
      id === 'billboard_jack' ||
      id === 'billboard_old' ||
      id === 'tesla' ||
      id === 'palm'
    ) {
      return 190 * 190;
    }
    if (
      id === 'house_modern' ||
      id === 'house_modern_01' ||
      id === 'house_exterior' ||
      id === 'villa' ||
      id === 'villa_luxury'
    ) {
      return 240 * 240;
    }
    // Gratte-ciel, parcs et skyline toujours visibles
    return Infinity;
  };

  interface CullableEntry {
    obj: THREE.Object3D;
    x: number;
    z: number;
    maxDistSq: number;
  }
  const cullableEntries: CullableEntry[] = [];
  let lastCullX = Number.NaN;
  let lastCullZ = Number.NaN;

  const applyVisibility = (px: number, pz: number, force = false) => {
    if (!force && Number.isFinite(lastCullX)) {
      const dx = px - lastCullX;
      const dz = pz - lastCullZ;
      if (dx * dx + dz * dz < 16) return; // recalcule seulement après 4m de déplacement
    }
    lastCullX = px;
    lastCullZ = pz;
    for (let i = 0; i < cullableEntries.length; i++) {
      const entry = cullableEntries[i];
      if (!Number.isFinite(entry.maxDistSq)) continue;
      const dx = entry.x - px;
      const dz = entry.z - pz;
      entry.obj.visible = dx * dx + dz * dz <= entry.maxDistSq;
    }
  };

  const attachTemplate = (def: CityGitHubAssetDef, tpl: NormalizedTemplate) => {
    const assetColliders: WorldBoxCollider[] = [];
    const bucket = new THREE.Group();
    bucket.name = `city_asset_${def.id}`;
    bucket.matrixAutoUpdate = false;
    bucket.updateMatrix();

    const castShadow = Boolean(
      enableShadows &&
        def.castShadow &&
        (def.id === 'singapore' ||
          def.id === 'chicago' ||
          def.id === 'atlanta_office' ||
          def.id === 'tesla'),
    );
    const receiveShadow = Boolean(def.receiveShadow && enableShadows);
    const maxDistSq = getCullRadiusSq(def.id);

    for (let i = 0; i < def.placements.length; i++) {
      const p = def.placements[i];
      const inst = tpl.template.clone(true);
      const s = p.scaleMul ?? 1;
      const baseY = (p.groundY ?? getGroundHeightAt(p.x, p.z)) + (def.yOffset ?? 0);
      inst.position.set(p.x, baseY, p.z);
      inst.rotation.y = p.yaw;
      if (s !== 1) inst.scale.setScalar(s);
      inst.name = `${def.id}_${i}`;
      inst.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = castShadow;
          mesh.receiveShadow = receiveShadow;
          mesh.frustumCulled = true;
        }
        // Fige les matrices locales statiques pour supprimer les milliers de calculs par frame
        obj.matrixAutoUpdate = false;
        obj.updateMatrix();
      });
      bucket.add(inst);

      if (Number.isFinite(maxDistSq)) {
        cullableEntries.push({ obj: inst, x: p.x, z: p.z, maxDistSq });
      }

      if (def.addCollider && def.reserveHalfW && def.reserveHalfD) {
        assetColliders.push({
          minX: p.x - def.reserveHalfW * s,
          maxX: p.x + def.reserveHalfW * s,
          minZ: p.z - def.reserveHalfD * s,
          maxZ: p.z + def.reserveHalfD * s,
          maxY: (def.colliderMaxY ?? tpl.height) * s,
        });
      }
    }

    group.add(bucket);
    if (Number.isFinite(lastCullX)) {
      applyVisibility(lastCullX, lastCullZ, true);
    }
    if (def.replacesProcedural) {
      callbacks.onReplaceProcedural?.(def.replacesProcedural);
    }
    loadedModels += 1;
    loadedInstances += def.placements.length;
    callbacks.onAssetLoaded?.(def, assetColliders);
  };

  // Montage SYNCHRONE immédiat pour tous les modèles déjà préparés en mémoire
  const pendingQueue: CityGitHubAssetDef[] = [];
  for (const def of queue) {
    const cached = templateCache.get(def.id);
    if (cached) {
      attachTemplate(def, cached);
    } else {
      pendingQueue.push(def);
    }
  }
  emitProgress();

  // File asynchrone uniquement si un modèle n'était pas encore en cache
  if (pendingQueue.length > 0) {
    const mountAsset = async (def: CityGitHubAssetDef) => {
      try {
        const tpl = await loadAndBuildTemplateOnce(def, maxAniso, enableShadows);
        if (disposed) return;
        attachTemplate(def, tpl);
        emitProgress();
      } catch {
        if (disposed) return;
        failedModels.push(def.id);
        loadedModels += 1;
        emitProgress();
      }
    };

    const concurrency = maxAniso >= 4 ? 6 : 4;
    let idx = 0;
    const workers = Array.from(
      { length: Math.min(concurrency, pendingQueue.length) },
      async () => {
        while (!disposed && idx < pendingQueue.length) {
          const def = pendingQueue[idx++];
          await mountAsset(def);
        }
      },
    );
    void Promise.all(workers);
  }

  return {
    group,
    updateVisibility: (playerX: number, playerZ: number) => {
      applyVisibility(playerX, playerZ, false);
    },
    dispose: () => {
      disposed = true;
      cullableEntries.length = 0;
      group.clear();
    },
  };
}
