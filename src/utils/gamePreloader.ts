import { preloadCameramanWalkBuffer } from '../three/cameramanWalkRetarget';
import {
  ensureAllCityTemplatesLoaded,
  preloadGitHubCityAssets,
} from '../three/cityGitHubAssets';
import { preloadFemaleAvatarBuffer } from '../three/femaleGlbAvatar';
import { preloadMaleAnatomyBuffer } from '../three/maleAnatomySkeleton';
import { preloadMaleAvatarBuffer } from '../three/maleGlbAvatar';
import {
  ensureAllVehicleTemplatesLoaded,
  preloadVehicleGlbs,
  VEHICLE_GLB_SPECS,
} from '../three/vehicleGlbLibrary';
import type { CharacterGender } from './characterConfig';
import { CITY_GITHUB_ASSETS } from './cityGitHubManifest';

export interface PreloadSnapshot {
  started: boolean;
  avatarsDone: number;
  avatarsTotal: number;
  cityDone: number;
  cityTotal: number;
  vehiclesDone: number;
  vehiclesTotal: number;
  complete: boolean;
}

export interface CityReadyProgress {
  percent: number;
  stageLabel: string;
  cityReady: number;
  cityTotal: number;
  vehiclesReady: number;
  vehiclesTotal: number;
  avatarReady: boolean;
  failedAssets: string[];
}

type PreloadListener = (snapshot: PreloadSnapshot) => void;

const AVATAR_TASK_COUNT = 4; // homme, femme, animation marche, squelette anatomique

let snapshot: PreloadSnapshot = {
  started: false,
  avatarsDone: 0,
  avatarsTotal: AVATAR_TASK_COUNT,
  cityDone: 0,
  cityTotal: CITY_GITHUB_ASSETS.length,
  vehiclesDone: 0,
  vehiclesTotal: VEHICLE_GLB_SPECS.length,
  complete: false,
};

const listeners = new Set<PreloadListener>();
let preloadStarted = false;

function emitUpdate(patch: Partial<PreloadSnapshot>): void {
  const next: PreloadSnapshot = { ...snapshot, ...patch };
  next.complete =
    next.avatarsDone >= next.avatarsTotal &&
    next.cityDone >= next.cityTotal &&
    next.vehiclesDone >= next.vehiclesTotal;
  snapshot = next;
  listeners.forEach((cb) => cb(snapshot));
}

export function getPreloadSnapshot(): PreloadSnapshot {
  return snapshot;
}

export function subscribePreload(listener: PreloadListener): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Démarre dès l'ouverture de l'application le préchargement parallèle en arrière-plan
 * de tous les composants lourds (avatars homme/femme, animation de marche, squelette
 * anatomique, bâtiments/environnement de la ville et véhicules) afin que l'entrée en jeu
 * soit quasi instantanée.
 *
 * Idempotent : un appel multiple ne relance jamais les téléchargements.
 */
export function startBackgroundPreload(): void {
  if (preloadStarted || typeof window === 'undefined') return;
  preloadStarted = true;
  emitUpdate({ started: true });

  // Vague 1 immédiate : avatars locaux (même origine, ultra-rapides) + animation & squelette
  let avatarsSettled = 0;
  const trackAvatarTask = (promise: Promise<unknown>) =>
    promise
      .catch(() => {
        // Les composants consommateurs réessaieront proprement si un fichier a échoué
      })
      .finally(() => {
        avatarsSettled += 1;
        emitUpdate({ avatarsDone: avatarsSettled });
      });

  const femaleReady = trackAvatarTask(preloadFemaleAvatarBuffer());
  const maleReady = trackAvatarTask(preloadMaleAvatarBuffer());
  void trackAvatarTask(preloadCameramanWalkBuffer());
  void trackAvatarTask(preloadMaleAnatomyBuffer());

  // Vague 2 (ville) : démarre immédiatement en parallèle sur le réseau GitHub
  void preloadGitHubCityAssets(5, (loaded, total) => {
    emitUpdate({ cityDone: loaded, cityTotal: total });
  });

  // Vague 3 (véhicules) : démarre dès qu'un avatar local est chargé ou après 250 ms max
  let vehiclesLaunched = false;
  const launchVehicles = () => {
    if (vehiclesLaunched) return;
    vehiclesLaunched = true;
    void preloadVehicleGlbs(3, (loaded, total) => {
      emitUpdate({ vehiclesDone: loaded, vehiclesTotal: total });
    });
  };

  const vehicleKickTimer = window.setTimeout(launchVehicles, 250);
  void Promise.race([femaleReady, maleReady]).finally(() => {
    window.clearTimeout(vehicleKickTimer);
    launchVehicles();
  });
}

/**
 * Charge, parse, normalise et met entièrement en cache mémoire TOUS les fichiers
 * nécessaires à la ville jouable avant d'entrer dans `OpenWorldCity` :
 * - avatar du joueur (+ animation de marche et squelette anatomique pour l'homme)
 * - les 19 modèles GLB de la ville (bâtiments, maisons, villas, parcs, palmiers, lampadaires)
 * - les 5 modèles GLB de véhicules (voitures, camion, moto)
 *
 * La progression retournée est strictement monotone de 1 à 100.
 */
export async function ensureAllGameAssetsReady(
  gender: CharacterGender,
  maxAniso = 4,
  enableShadows = true,
  onProgress?: (progress: CityReadyProgress) => void,
): Promise<CityReadyProgress> {
  const cityTotal = CITY_GITHUB_ASSETS.length;
  const vehiclesTotal = VEHICLE_GLB_SPECS.length;

  let avatarRatio = 0;
  let avatarReady = false;
  let cityDl = 0;
  let cityParsed = 0;
  let vehicleDl = 0;
  let vehicleParsed = 0;
  let failedCity: string[] = [];
  let failedVehicles: string[] = [];
  let maxPercent = 1;

  const computeStageLabel = (pct: number): string => {
    if (pct >= 100) return 'Ville prête';
    if (!avatarReady && pct < 18) return 'Préparation du personnage…';
    if (cityDl < cityTotal) return 'Téléchargement des quartiers et immeubles…';
    if (vehicleDl < vehiclesTotal) return 'Téléchargement des véhicules…';
    if (cityParsed < cityTotal) return 'Assemblage des bâtiments et avenues…';
    if (vehicleParsed < vehiclesTotal) return 'Préparation de la circulation…';
    return 'Finalisation de la ville…';
  };

  const emit = (forceComplete = false) => {
    // Pondération réelle : avatar 12 %, téléchargement ville 30 %, parsing ville 38 %,
    // téléchargement véhicules 8 %, parsing véhicules 12 %
    const raw =
      avatarRatio * 12 +
      (cityTotal > 0 ? (cityDl / cityTotal) * 30 : 30) +
      (cityTotal > 0 ? (cityParsed / cityTotal) * 38 : 38) +
      (vehiclesTotal > 0 ? (vehicleDl / vehiclesTotal) * 8 : 8) +
      (vehiclesTotal > 0 ? (vehicleParsed / vehiclesTotal) * 12 : 12);

    const computed = forceComplete ? 100 : Math.min(99, Math.max(1, Math.round(raw)));
    if (computed > maxPercent) maxPercent = computed;

    onProgress?.({
      percent: maxPercent,
      stageLabel: computeStageLabel(maxPercent),
      cityReady: cityParsed,
      cityTotal,
      vehiclesReady: vehicleParsed,
      vehiclesTotal,
      avatarReady,
      failedAssets: [...failedCity, ...failedVehicles],
    });
  };

  emit(false);

  // Lance avatar + ville + véhicules en parallèle avec parsing sérialisé
  const avatarTasks: Array<Promise<unknown>> =
    gender === 'male'
      ? [
          preloadMaleAvatarBuffer(),
          preloadCameramanWalkBuffer(),
          preloadMaleAnatomyBuffer(),
        ]
      : [preloadFemaleAvatarBuffer()];

  let avatarSettled = 0;
  const avatarPromise = Promise.all(
    avatarTasks.map((p) =>
      p
        .catch(() => undefined)
        .finally(() => {
          avatarSettled += 1;
          avatarRatio = avatarSettled / avatarTasks.length;
          if (avatarSettled >= avatarTasks.length) {
            avatarReady = true;
          }
          emit(false);
        }),
    ),
  );

  const cityPromise = ensureAllCityTemplatesLoaded(maxAniso, enableShadows, (info) => {
    cityDl = info.downloaded;
    cityParsed = info.parsed;
    failedCity = info.failed;
    emit(false);
  }).then((res) => {
    cityDl = res.total;
    cityParsed = res.total;
    failedCity = res.failed;
    emit(false);
  });

  const vehiclePromise = ensureAllVehicleTemplatesLoaded(maxAniso, (info) => {
    vehicleDl = info.downloaded;
    vehicleParsed = info.parsed;
    failedVehicles = info.failed;
    emit(false);
  }).then((res) => {
    vehicleDl = res.total;
    vehicleParsed = res.total;
    failedVehicles = res.failed;
    emit(false);
  });

  await Promise.all([avatarPromise, cityPromise, vehiclePromise]);

  const finalState: CityReadyProgress = {
    percent: 100,
    stageLabel: 'Ville prête',
    cityReady: cityTotal,
    cityTotal,
    vehiclesReady: vehiclesTotal,
    vehiclesTotal,
    avatarReady: true,
    failedAssets: [...failedCity, ...failedVehicles],
  };
  maxPercent = 100;
  onProgress?.(finalState);
  return finalState;
}
