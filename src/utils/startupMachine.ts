export type StartupPhase = 'logo' | 'loading' | 'ready' | 'entering' | 'game';

export const LOGO_DURATION_MS = 5_000;
export const LOADING_DURATION_MS = 45_000;
export const ENTER_TRANSITION_MS = 700;

export const ALLOWED_TRANSITIONS: Readonly<Record<StartupPhase, readonly StartupPhase[]>> = {
  logo: ['loading'],
  loading: ['ready'],
  ready: ['entering'],
  entering: ['game'],
  game: ['logo'],
};

/**
 * Vérifie si une transition d'état respecte strictement l'ordre de la séquence :
 * logo (5s) -> loading (45s) -> ready (100%) -> entering -> game.
 * Permet uniquement le redémarrage propre depuis 'game' vers 'logo'.
 */
export function canTransition(from: StartupPhase, to: StartupPhase): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Retourne la transition suivante si elle est autorisée, sinon conserve l'état courant.
 */
export function transitionPhase(current: StartupPhase, next: StartupPhase): StartupPhase {
  return canTransition(current, next) ? next : current;
}

export function shouldAdvanceFromLogo(
  elapsedMs: number,
  durationMs: number = LOGO_DURATION_MS,
): boolean {
  return Number.isFinite(elapsedMs) && elapsedMs >= durationMs;
}

export interface LoadingProgress {
  /** Pourcentage entier affiché en temps réel, strictement compris entre 1 et 100. */
  percent: number;
  /** Ratio normalisé [0.01 .. 1] pour la barre visuelle (transform scaleX). */
  ratio: number;
  /** Indique que le chargement a atteint exactement 100 %. */
  complete: boolean;
}

/**
 * Calcule la progression linéaire et monotone de 1 % à 100 % sur exactement 45 secondes.
 * Aucun dépassement ni retour en arrière possible.
 */
export function computeLoadingProgress(
  elapsedMs: number,
  durationMs: number = LOADING_DURATION_MS,
): LoadingProgress {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return { percent: 100, ratio: 1, complete: true };
  }

  const safeElapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const clampedFraction = Math.min(1, safeElapsed / durationMs);

  // Démarre exactement à 1 % (t = 0) et atteint 100 % exactement à t = durationMs.
  const rawPercent = 1 + clampedFraction * 99;
  const percent = clampedFraction >= 1 ? 100 : Math.min(99, Math.max(1, Math.floor(rawPercent)));
  const ratio = Math.min(1, Math.max(0.01, rawPercent / 100));

  return {
    percent,
    ratio,
    complete: clampedFraction >= 1,
  };
}

/**
 * Associe chaque étape interne à l'attribut data-state du document pour le suivi fiable.
 */
export function getPhaseDatasetState(phase: StartupPhase): string {
  switch (phase) {
    case 'logo':
      return 'logo';
    case 'loading':
      return 'loading';
    case 'ready':
      return 'ready';
    case 'entering':
    case 'game':
      return 'playing';
  }
}

export interface GameEnvironmentState {
  version: string;
  initializedAtIso: string;
  sector: string;
  viewport: { width: number; height: number; orientation: 'landscape' | 'portrait' };
  playerReady: boolean;
  assetsVerified: { logo: boolean; keyArt: boolean };
}

/**
 * Initialise l'état réel de l'environnement du jeu lorsque le joueur clique sur ENTRER.
 */
export function initializeGameEnvironment(params: {
  width: number;
  height: number;
  logoLoaded: boolean;
  keyArtLoaded: boolean;
  timestampMs?: number;
}): GameEnvironmentState {
  const safeWidth = Math.max(0, Math.round(params.width));
  const safeHeight = Math.max(0, Math.round(params.height));
  return {
    version: 'V1',
    initializedAtIso: new Date(params.timestampMs ?? Date.now()).toISOString(),
    sector: 'Baie Principale',
    viewport: {
      width: safeWidth,
      height: safeHeight,
      orientation: safeWidth >= safeHeight ? 'landscape' : 'portrait',
    },
    playerReady: true,
    assetsVerified: {
      logo: params.logoLoaded,
      keyArt: params.keyArtLoaded,
    },
  };
}

/**
 * Détecte le paramètre ?autostart=1 pour accéder directement à l'écran initialisé.
 */
export function shouldAutoStart(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.get('autostart') === '1';
}
