import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VICE_CITY_MODEL_REPO_BASE } from '../utils/cityGitHubManifest';
import {
  enqueueGlbParse,
  fetchGlbBufferCached,
  invalidateGlbBufferCache,
} from './glbLoaderUtils';
import {
  cullTinySubmeshes,
  sanitizeGlbMaterialForRealtime,
} from './glbSceneSanitizer';

export type VehicleGlbId = 'tesla' | 'truck' | 'lotus' | 'mclaren' | 'moto';
export type VehicleCategory = 'car' | 'motorcycle' | 'truck';

export interface VehicleGlbSpec {
  id: VehicleGlbId;
  category: VehicleCategory;
  label: string;
  relativePath: string;
  /** Longueur horizontale cible en mètres (le plus grand axe X/Z est mis à cette taille). */
  targetLength: number;
  /** Rotation Y appliquée avant normalisation pour aligner l'avant du véhicule sur -Z. */
  rotY: number;
  /** Rayon approximatif des roues (en mètres) pour synchroniser la rotation avec la vitesse. */
  wheelRadius: number;
  /** Décalage vertical optionnel après mise à la terre (en mètres). */
  yOffset?: number;
  /** Priorité de téléchargement (1 = plus léger et affiché en premier). */
  priority: number;
}

export function getVehicleGlbUrl(relativePath: string): string {
  return `${VICE_CITY_MODEL_REPO_BASE}${relativePath}`;
}

export const VEHICLE_GLB_SPECS: readonly VehicleGlbSpec[] = [
  {
    id: 'tesla',
    category: 'car',
    label: 'Tesla Model S Plaid',
    relativePath: '04_Vehicles/Cars/tesla_model_s_plaid_2023.glb',
    targetLength: 4.95,
    rotY: Math.PI / 2,
    wheelRadius: 0.36,
    priority: 1,
  },
  {
    id: 'truck',
    category: 'truck',
    label: 'Camion Rouge',
    relativePath: '04_Vehicles/Trucks/red_truck_3d_model_-_game_ready.glb',
    targetLength: 6.2,
    rotY: 0,
    wheelRadius: 0.48,
    priority: 2,
  },
  {
    id: 'lotus',
    category: 'car',
    label: 'Lotus Evora S',
    relativePath: '04_Vehicles/Cars/ac_-_lotus_evora_s.glb',
    targetLength: 4.45,
    rotY: Math.PI,
    wheelRadius: 0.33,
    priority: 3,
  },
  {
    id: 'mclaren',
    category: 'car',
    label: 'McLaren P1',
    relativePath: '04_Vehicles/Cars/ac_-_mclaren_p1_free.glb',
    targetLength: 4.65,
    rotY: Math.PI,
    wheelRadius: 0.35,
    priority: 4,
  },
  {
    id: 'moto',
    category: 'motorcycle',
    label: 'Moto Custom X-Ten',
    relativePath: '04_Vehicles/Motorcycles/arif_x_ten_motorcycle__custom_3d_model.glb',
    targetLength: 2.25,
    rotY: Math.PI,
    wheelRadius: 0.32,
    priority: 5,
  },
];

export const DRIVABLE_VEHICLE_MODEL_MAP: Record<string, VehicleGlbId> = {
  'car-plaza': 'mclaren',
  'car-port': 'truck',
  'car-plaisirs': 'lotus',
};

const VEHICLE_SPEC_BY_ID = new Map<VehicleGlbId, VehicleGlbSpec>(
  VEHICLE_GLB_SPECS.map((spec) => [spec.id, spec]),
);

const WHEEL_NAME_RE = /^(WHEEL_(LF|RF|LR|RR)|FrontWheel_0|RearWheel_13)$/i;

export interface VehicleGlbTarget {
  id: string;
  modelId: VehicleGlbId;
  group: THREE.Group;
  blockVisuals: THREE.Object3D[];
  isHero: boolean;
  onMounted: (wheelNodes: THREE.Object3D[], wheelRadius: number) => void;
}

export interface VehicleGlbProgress {
  loadedModels: number;
  totalModels: number;
  replacedInstances: number;
  failedModels: string[];
}

export interface VehicleGlbReplacementHandle {
  dispose: () => void;
}

interface CachedVehicleTemplate {
  spec: VehicleGlbSpec;
  template: THREE.Group;
  centeredWheelNames: string[];
}

const templateVehicleCache = new Map<VehicleGlbId, CachedVehicleTemplate>();
const templateVehiclePromiseCache = new Map<VehicleGlbId, Promise<CachedVehicleTemplate>>();
let activeVehiclePreloadPromise: Promise<void> | null = null;

/**
 * Normalise un modèle GLB de véhicule : oriente le nez vers -Z via rotY,
 * met à l'échelle la longueur horizontale maximale à targetLength,
 * centre X/Z à 0 et pose le bas de la géométrie strictement à y = 0.
 */
export function normalizeVehicleGlb(
  rawScene: THREE.Object3D,
  targetLength: number,
  rotY = 0,
  yOffset = 0,
): {
  wrapper: THREE.Group;
  scale: number;
  normalizedSize: THREE.Vector3;
} {
  const oriented = new THREE.Group();
  rawScene.rotation.y += rotY;
  oriented.add(rawScene);
  oriented.updateMatrixWorld(true);

  const box = new THREE.Box3();
  let hasMesh = false;
  oriented.traverse((obj) => {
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
    box.setFromObject(oriented);
  }

  const rawSize = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(rawSize);
  box.getCenter(center);

  const horizLength = Math.max(0.001, Math.max(rawSize.x, rawSize.z));
  const scale = targetLength / horizLength;

  const wrapper = new THREE.Group();
  oriented.scale.setScalar(scale);
  oriented.position.set(
    -center.x * scale,
    -box.min.y * scale + yOffset,
    -center.z * scale,
  );
  wrapper.add(oriented);
  wrapper.updateMatrixWorld(true);

  return {
    wrapper,
    scale,
    normalizedSize: rawSize.clone().multiplyScalar(scale),
  };
}

/**
 * Identifie une seule fois par template les nœuds de roues dont le pivot local
 * est bien centré sur le moyeu (évite les roues qui tournent en moulinet).
 */
function findCenteredWheelNames(root: THREE.Object3D): string[] {
  root.updateMatrixWorld(true);
  const found = new Set<string>();
  const invRoot = new THREE.Matrix4();
  const relMat = new THREE.Matrix4();
  const meshBox = new THREE.Box3();
  const combined = new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();

  root.traverse((obj) => {
    if (!obj.name || !WHEEL_NAME_RE.test(obj.name) || found.has(obj.name)) return;
    invRoot.copy(obj.matrixWorld).invert();
    let hasMesh = false;
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      m.geometry.computeBoundingBox();
      if (!m.geometry.boundingBox) return;
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      meshBox.copy(m.geometry.boundingBox).applyMatrix4(relMat);
      if (!hasMesh) {
        combined.copy(meshBox);
        hasMesh = true;
      } else {
        combined.union(meshBox);
      }
    });
    if (!hasMesh) return;
    combined.getCenter(center);
    combined.getSize(size);
    const radius = Math.max(size.y, size.z) * 0.5;
    if (radius > 0.14 && Math.hypot(center.y, center.z) < 0.08) {
      found.add(obj.name);
    }
  });

  return [...found];
}

function tuneVehicleMaterials(root: THREE.Object3D, maxAniso: number): void {
  const visitedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || visitedMats.has(mat)) continue;
      visitedMats.add(mat);
      sanitizeGlbMaterialForRealtime(mat, {
        maxAniso,
        maxTextureSize: 768,
        simplifyPhysical: true,
        envMapIntensity: 0.85,
      });
    }
  });
}

/**
 * Masque les micro-pièces (< 8 cm : vis, boulons, boutons intérieurs) sur les clones
 * de trafic non-héroïques afin de réduire drastiquement les appels de rendu.
 */
function cullMicroDetailsForTraffic(clone: THREE.Object3D, wheelNameSet: Set<string>): void {
  clone.updateMatrixWorld(true);
  const meshBox = new THREE.Box3();
  const size = new THREE.Vector3();

  const isUnderWheel = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.name && wheelNameSet.has(cur.name)) return true;
      cur = cur.parent;
    }
    return false;
  };

  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (isUnderWheel(mesh)) return;
    mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox) return;
    meshBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    meshBox.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim < 0.15) {
      mesh.visible = false;
    }
  });
}

function parseVehicleBuffer(buffer: ArrayBuffer): Promise<THREE.Group> {
  return new Promise<THREE.Group>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer.slice(0),
      '',
      (gltf) => resolve(gltf.scene),
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
    );
  });
}

/** Retourne le nombre de modèles de véhicules déjà parsés et prêts en mémoire. */
export function getReadyVehicleTemplateCount(): number {
  return templateVehicleCache.size;
}

/** Retourne vrai si tous les véhicules GLB sont déjà parsés et prêts en mémoire. */
export function areAllVehicleTemplatesReady(): boolean {
  return VEHICLE_GLB_SPECS.every((spec) => templateVehicleCache.has(spec.id));
}

/**
 * Télécharge, parse, normalise et optimise TOUS les modèles GLB de véhicules dans
 * `templateVehicleCache` avant l'entrée dans la ville. Inclut une nouvelle tentative
 * rapide par fichier et garantit une fin propre sans bloquer à 99 %.
 */
export async function ensureAllVehicleTemplatesLoaded(
  maxAniso = 4,
  onProgress?: (info: {
    downloaded: number;
    parsed: number;
    total: number;
    failed: string[];
  }) => void,
): Promise<{ loaded: number; total: number; failed: string[] }> {
  const queue = [...VEHICLE_GLB_SPECS].sort((a, b) => a.priority - b.priority);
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

  // Phase 1 : téléchargements parallèles (cache URL partagé avec la ville)
  let dlIdx = 0;
  const workers = Array.from({ length: Math.min(3, total) }, async () => {
    while (dlIdx < queue.length) {
      const spec = queue[dlIdx++];
      if (templateVehicleCache.has(spec.id)) {
        downloaded += 1;
        emit();
        continue;
      }
      const url = getVehicleGlbUrl(spec.relativePath);
      try {
        await fetchGlbBufferCached(url, 32000);
      } catch {
        invalidateGlbBufferCache(url);
        try {
          await fetchGlbBufferCached(url, 25000);
        } catch {
          // Géré en phase 2
        }
      } finally {
        downloaded += 1;
        emit();
      }
    }
  });
  await Promise.all(workers);

  // Phase 2 : parsing + normalisation + optimisation sérialisés
  for (const spec of queue) {
    if (templateVehicleCache.has(spec.id)) {
      parsed += 1;
      emit();
      continue;
    }
    try {
      await getVehicleTemplate(spec, maxAniso);
    } catch {
      try {
        invalidateGlbBufferCache(getVehicleGlbUrl(spec.relativePath));
        await getVehicleTemplate(spec, maxAniso);
      } catch {
        failed.push(spec.id);
      }
    } finally {
      parsed += 1;
      emit();
    }
  }

  return { loaded: parsed - failed.length, total, failed };
}

/**
 * Précharge d'abord les binaires des véhicules en parallèle (cache URL partagé avec
 * la ville : la Tesla n'est téléchargée qu'une seule fois), puis parse chaque modèle
 * séquentiellement sans figer l'interface. Idempotent.
 */
export function preloadVehicleGlbs(
  concurrency = 3,
  onModelSettled?: (loaded: number, total: number) => void,
): Promise<void> {
  if (activeVehiclePreloadPromise) return activeVehiclePreloadPromise;

  const queue = [...VEHICLE_GLB_SPECS].sort((a, b) => a.priority - b.priority);
  const total = queue.length;
  let idx = 0;
  let settled = 0;

  const workers = Array.from({ length: Math.min(Math.max(1, concurrency), total) }, async () => {
    while (idx < queue.length) {
      const spec = queue[idx++];
      try {
        await fetchGlbBufferCached(getVehicleGlbUrl(spec.relativePath), 45000);
      } catch {
        // Réessai transparent lorsque la ville monte les véhicules
      } finally {
        settled += 1;
        onModelSettled?.(settled, total);
      }
    }
  });

  activeVehiclePreloadPromise = Promise.all(workers).then(async () => {
    for (const spec of queue) {
      try {
        await getVehicleTemplate(spec, 4);
      } catch {
        // Réessai au montage dans la ville
      }
    }
  });

  return activeVehiclePreloadPromise;
}

function getVehicleTemplate(
  spec: VehicleGlbSpec,
  maxAniso: number,
): Promise<CachedVehicleTemplate> {
  const cached = templateVehicleCache.get(spec.id);
  if (cached) return Promise.resolve(cached);

  const pending = templateVehiclePromiseCache.get(spec.id);
  if (pending) return pending;

  const url = getVehicleGlbUrl(spec.relativePath);
  const p = (async () => {
    const buffer = await fetchGlbBufferCached(url, 45000);
    const rawScene = await enqueueGlbParse(async () => {
      try {
        return await parseVehicleBuffer(buffer);
      } catch (err) {
        invalidateGlbBufferCache(url);
        throw err;
      }
    }, 16);

    const normalized = normalizeVehicleGlb(
      rawScene,
      spec.targetLength,
      spec.rotY,
      spec.yOffset ?? 0,
    );
    tuneVehicleMaterials(normalized.wrapper, maxAniso);
    const centeredWheelNames = findCenteredWheelNames(normalized.wrapper);
    // Allège les micro-boulons/vis invisibles (< 4 cm) sur la moto très dense (264 meshes)
    if (spec.id === 'moto') {
      const wheelNameSet = new Set(centeredWheelNames);
      cullTinySubmeshes(normalized.wrapper, 0.04, (obj) => {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (cur.name && wheelNameSet.has(cur.name)) return true;
          cur = cur.parent;
        }
        return false;
      });
    }

    const entry: CachedVehicleTemplate = {
      spec,
      template: normalized.wrapper,
      centeredWheelNames,
    };
    templateVehicleCache.set(spec.id, entry);
    return entry;
  })().catch((err) => {
    templateVehiclePromiseCache.delete(spec.id);
    throw err;
  });

  templateVehiclePromiseCache.set(spec.id, p);
  return p;
}

function mountTemplateOnTarget(
  cached: CachedVehicleTemplate,
  target: VehicleGlbTarget,
  enableShadows: boolean,
  wheelNameSet: Set<string>,
): THREE.Object3D {
  const clone = cached.template.clone(true);
  clone.name = `glb_vehicle_${cached.spec.id}_${target.id}`;

  const castShadow = enableShadows && target.isHero;
  const receiveShadow = enableShadows && target.isHero;
  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = true;
  });

  if (!target.isHero) {
    cullMicroDetailsForTraffic(clone, wheelNameSet);
  }

  for (const oldPart of target.blockVisuals) {
    oldPart.visible = false;
  }

  // Remise à niveau précise sur la chaussée (le parent est déjà à y = groundY + 0.08)
  clone.position.y = -0.02;
  target.group.add(clone);

  const wheelNodes: THREE.Object3D[] = [];
  const animatedNodes = new Set<THREE.Object3D>();
  if (wheelNameSet.size > 0) {
    clone.traverse((obj) => {
      if (obj.name && wheelNameSet.has(obj.name)) {
        wheelNodes.push(obj);
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          animatedNodes.add(cur);
          cur = cur.parent;
        }
      }
    });
  }
  // Fige les matrices locales de toutes les sous-pièces statiques (carrosserie, intérieur, etc.)
  clone.traverse((obj) => {
    if (obj === clone || animatedNodes.has(obj)) return;
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });
  clone.updateMatrix();
  clone.matrixAutoUpdate = false;
  target.onMounted(wheelNodes, cached.spec.wheelRadius);
  return clone;
}

/**
 * Remplace progressivement tous les véhicules procéduraux ("en blocs") — véhicules
 * interactifs et trafic urbain — par les véritables modèles GLB de VICE-CITY-MODEL
 * (Cars, Motorcycles, Trucks) en téléchargement séquentiel léger.
 */
export function replaceBlockVehiclesWithGitHubGlbs(
  targets: readonly VehicleGlbTarget[],
  maxAniso: number,
  enableShadows: boolean,
  onProgress?: (progress: VehicleGlbProgress) => void,
): VehicleGlbReplacementHandle {
  let disposed = false;
  const mountedClones: Array<{ parent: THREE.Group; clone: THREE.Object3D }> = [];

  const targetsByModel = new Map<VehicleGlbId, VehicleGlbTarget[]>();
  for (const t of targets) {
    const list = targetsByModel.get(t.modelId);
    if (list) list.push(t);
    else targetsByModel.set(t.modelId, [t]);
  }

  const orderedSpecs = [...targetsByModel.keys()]
    .map((id) => VEHICLE_SPEC_BY_ID.get(id))
    .filter((s): s is VehicleGlbSpec => Boolean(s))
    .sort((a, b) => a.priority - b.priority);

  const progress: VehicleGlbProgress = {
    loadedModels: 0,
    totalModels: orderedSpecs.length,
    replacedInstances: 0,
    failedModels: [],
  };

  // Montage SYNCHRONE immédiat pour tous les modèles de véhicules déjà prêts en mémoire
  const pendingSpecs: VehicleGlbSpec[] = [];
  for (const spec of orderedSpecs) {
    const cached = templateVehicleCache.get(spec.id);
    if (cached) {
      const modelTargets = targetsByModel.get(spec.id) ?? [];
      const wheelNameSet = new Set(cached.centeredWheelNames);
      for (const target of modelTargets) {
        const clone = mountTemplateOnTarget(cached, target, enableShadows, wheelNameSet);
        mountedClones.push({ parent: target.group, clone });
        progress.replacedInstances += 1;
      }
      progress.loadedModels += 1;
    } else {
      pendingSpecs.push(spec);
    }
  }

  onProgress?.({ ...progress, failedModels: [...progress.failedModels] });

  if (pendingSpecs.length > 0) {
    const concurrency = Math.min(3, pendingSpecs.length);
    let idx = 0;
    const runParallelPool = async () => {
      const workers = Array.from({ length: concurrency }, async () => {
        while (!disposed && idx < pendingSpecs.length) {
          const spec = pendingSpecs[idx++];
          try {
            const cached = await getVehicleTemplate(spec, maxAniso);
            if (disposed) return;

            const modelTargets = targetsByModel.get(spec.id) ?? [];
            const wheelNameSet = new Set(cached.centeredWheelNames);
            for (const target of modelTargets) {
              if (disposed) return;
              const clone = mountTemplateOnTarget(cached, target, enableShadows, wheelNameSet);
              mountedClones.push({ parent: target.group, clone });
              progress.replacedInstances += 1;
            }
            progress.loadedModels += 1;
          } catch {
            if (disposed) return;
            progress.failedModels.push(spec.id);
          }

          onProgress?.({ ...progress, failedModels: [...progress.failedModels] });
          await new Promise<void>((r) => window.setTimeout(r, 16));
        }
      });
      await Promise.all(workers);
    };

    void runParallelPool();
  }

  return {
    dispose: () => {
      disposed = true;
      for (const { parent, clone } of mountedClones) {
        if (clone.parent === parent) {
          parent.remove(clone);
        }
      }
      mountedClones.length = 0;
    },
  };
}
