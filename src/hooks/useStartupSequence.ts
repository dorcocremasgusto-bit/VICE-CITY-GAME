import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { VICE_CITY_ASSETS, type AssetLoadState, type StartupAssetStatus } from '../config/assets';
import {
  ENTER_TRANSITION_MS,
  LOADING_DURATION_MS,
  LOGO_DURATION_MS,
  computeLoadingProgress,
  getPhaseDatasetState,
  initializeGameEnvironment,
  shouldAdvanceFromLogo,
  shouldAutoStart,
  transitionPhase,
  type GameEnvironmentState,
  type StartupPhase,
} from '../utils/startupMachine';
import { startBackgroundPreload } from '../utils/gamePreloader';

export interface UseStartupSequenceResult {
  phase: StartupPhase;
  percent: number;
  barFillRef: React.RefObject<HTMLDivElement | null>;
  assetStatus: StartupAssetStatus;
  gameEnv: GameEnvironmentState | null;
  enterGame: () => void;
  replayStartup: () => void;
  markAssetState: (asset: keyof StartupAssetStatus, state: AssetLoadState) => void;
}

/**
 * Pilote l'intégralité de la séquence de démarrage VICE CITY avec :
 * - Une seule minuterie active à la fois (aucun chevauchement).
 * - Un calcul d'écoulement réel via performance.now() (zéro dérive).
 * - Des transitions gardées empêchant tout saut d'étape accidentel.
 * - Un nettoyage systématique au démontage du composant.
 */
export function useStartupSequence(): UseStartupSequenceResult {
  const [phase, setPhase] = useState<StartupPhase>(() =>
    typeof window !== 'undefined' && shouldAutoStart(window.location.search) ? 'game' : 'logo',
  );
  const [percent, setPercent] = useState<number>(() =>
    typeof window !== 'undefined' && shouldAutoStart(window.location.search) ? 100 : 1,
  );
  const [assetStatus, setAssetStatus] = useState<StartupAssetStatus>({
    logo: 'loading',
    keyArt: 'loading',
  });
  const [gameEnv, setGameEnv] = useState<GameEnvironmentState | null>(() => {
    if (typeof window !== 'undefined' && shouldAutoStart(window.location.search)) {
      return initializeGameEnvironment({
        width: window.innerWidth,
        height: window.innerHeight,
        logoLoaded: true,
        keyArtLoaded: true,
      });
    }
    return null;
  });

  const barFillRef = useRef<HTMLDivElement | null>(null);
  const activeTimeoutRef = useRef<number | null>(null);
  const activeRafRef = useRef<number | null>(null);
  const lastPercentRef = useRef<number>(phase === 'game' ? 100 : 1);
  const phaseRef = useRef<StartupPhase>(phase);
  const assetStatusRef = useRef<StartupAssetStatus>(assetStatus);

  phaseRef.current = phase;
  assetStatusRef.current = assetStatus;

  const clearScheduledWork = useCallback(() => {
    if (activeTimeoutRef.current !== null) {
      window.clearTimeout(activeTimeoutRef.current);
      activeTimeoutRef.current = null;
    }
    if (activeRafRef.current !== null) {
      window.cancelAnimationFrame(activeRafRef.current);
      activeRafRef.current = null;
    }
  }, []);

  const safeSetPhase = useCallback((next: StartupPhase) => {
    setPhase((current) => transitionPhase(current, next));
  }, []);

  const markAssetState = useCallback((asset: keyof StartupAssetStatus, state: AssetLoadState) => {
    setAssetStatus((prev) => (prev[asset] === state ? prev : { ...prev, [asset]: state }));
  }, []);

  // Synchronise l'attribut data-state sur <body> de manière synchrone à chaque étape.
  useLayoutEffect(() => {
    document.body.dataset.state = getPhaseDatasetState(phase);
  }, [phase]);

  // Préchargement et vérification réelle des deux visuels officiels dès le lancement.
  useEffect(() => {
    let cancelled = false;

    const preload = (key: keyof StartupAssetStatus, src: string) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (!cancelled) {
          markAssetState(key, 'loaded');
        }
      };
      img.onerror = () => {
        if (!cancelled) {
          markAssetState(key, 'error');
        }
      };
      img.src = src;
    };

    preload('logo', VICE_CITY_ASSETS.logo);
    preload('keyArt', VICE_CITY_ASSETS.keyArt);
    // Précharge immédiatement les avatars 3D, animations, ville et véhicules en arrière-plan
    startBackgroundPreload();

    return () => {
      cancelled = true;
    };
  }, [markAssetState]);

  // Moteur de minuterie uniquePiloté par l'étape active.
  useEffect(() => {
    clearScheduledWork();

    if (phase === 'logo') {
      const startedAt = performance.now();
      const remaining = Math.max(0, LOGO_DURATION_MS - (performance.now() - startedAt));

      const checkAndAdvance = () => {
        const elapsed = performance.now() - startedAt;
        if (shouldAdvanceFromLogo(elapsed, LOGO_DURATION_MS)) {
          activeTimeoutRef.current = null;
          safeSetPhase('loading');
        } else {
          activeTimeoutRef.current = window.setTimeout(
            checkAndAdvance,
            Math.max(16, LOGO_DURATION_MS - elapsed),
          );
        }
      };

      activeTimeoutRef.current = window.setTimeout(checkAndAdvance, remaining);
      return clearScheduledWork;
    }

    if (phase === 'loading') {
      const startedAt = performance.now();
      lastPercentRef.current = 1;
      setPercent(1);
      if (barFillRef.current) {
        barFillRef.current.style.transform = 'scaleX(0.01)';
      }

      const tick = () => {
        const elapsed = performance.now() - startedAt;
        const progress = computeLoadingProgress(elapsed, LOADING_DURATION_MS);

        if (barFillRef.current) {
          barFillRef.current.style.transform = `scaleX(${progress.ratio})`;
        }

        if (progress.percent !== lastPercentRef.current) {
          lastPercentRef.current = progress.percent;
          setPercent(progress.percent);
        }

        if (progress.complete) {
          activeRafRef.current = null;
          safeSetPhase('ready');
          return;
        }

        activeRafRef.current = window.requestAnimationFrame(tick);
      };

      activeRafRef.current = window.requestAnimationFrame(tick);
      return clearScheduledWork;
    }

    if (phase === 'ready') {
      lastPercentRef.current = 100;
      setPercent(100);
      if (barFillRef.current) {
        barFillRef.current.style.transform = 'scaleX(1)';
      }
      return clearScheduledWork;
    }

    if (phase === 'entering') {
      activeTimeoutRef.current = window.setTimeout(() => {
        activeTimeoutRef.current = null;
        setGameEnv(
          initializeGameEnvironment({
            width: window.innerWidth,
            height: window.innerHeight,
            logoLoaded: assetStatusRef.current.logo === 'loaded',
            keyArtLoaded: assetStatusRef.current.keyArt === 'loaded',
          }),
        );
        safeSetPhase('game');
      }, ENTER_TRANSITION_MS);
      return clearScheduledWork;
    }

    return clearScheduledWork;
  }, [phase, clearScheduledWork, safeSetPhase]);

  const enterGame = useCallback(() => {
    if (phaseRef.current !== 'ready') {
      return;
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    safeSetPhase('entering');
  }, [safeSetPhase]);

  const replayStartup = useCallback(() => {
    if (phaseRef.current !== 'game') {
      return;
    }
    clearScheduledWork();
    lastPercentRef.current = 1;
    setPercent(1);
    setGameEnv(null);
    safeSetPhase('logo');
  }, [clearScheduledWork, safeSetPhase]);

  return {
    phase,
    percent,
    barFillRef,
    assetStatus,
    gameEnv,
    enterGame,
    replayStartup,
    markAssetState,
  };
}
