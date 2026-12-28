import { useEffect, useRef, useState } from 'react';
import { ensureAllGameAssetsReady } from '../utils/gamePreloader';
import type { GameSettings } from '../utils/gameSettings';
import type { PlayerAccount } from '../utils/playerAccount';
import gangsterArtwork from '../assets/images/vice_city_gangster_loading_1798460326846.jpg';

interface CityLoadingScreenProps {
  account: PlayerAccount;
  settings: GameSettings;
  onReady: () => void;
}

const MIN_VISIBLE_MS = 650;
const COMPLETE_HOLD_MS = 280;

/**
 * Écran de chargement de la ville affiché dès le clic sur JOUER.
 * Télécharge, parse et normalise en mémoire tous les constituants (bâtiments,
 * maisons, villas, parcs, lampadaires, véhicules et avatar) de 1 % à 100 %,
 * puis bascule automatiquement dans la ville déjà prête.
 */
export function CityLoadingScreen({
  account,
  settings,
  onReady,
}: CityLoadingScreenProps) {
  const [percent, setPercent] = useState(1);
  const [stageLabel, setStageLabel] = useState('Préparation de la ville…');
  const [artworkError, setArtworkError] = useState(false);

  const barFillRef = useRef<HTMLDivElement | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let enterTimer = 0;
    let targetPercent = 1;
    let displayedPercent = 1;
    let loadFinished = false;
    let latestLabel = 'Préparation de la ville…';
    const startTs = performance.now();

    const applyBarScale = (pct: number) => {
      if (barFillRef.current) {
        const clamped = Math.max(0.01, Math.min(1, pct / 100));
        barFillRef.current.style.transform = `scaleX(${clamped.toFixed(4)})`;
      }
    };
    applyBarScale(1);

    const maxAniso = settings.graphicsQuality === 'low' ? 1 : 4;
    const enableShadows = settings.graphicsQuality !== 'low';

    void ensureAllGameAssetsReady(
      account.character.gender,
      maxAniso,
      enableShadows,
      (progress) => {
        if (cancelled) return;
        targetPercent = Math.max(targetPercent, progress.percent);
        latestLabel = progress.stageLabel;
        if (progress.percent >= 100) {
          loadFinished = true;
        }
      },
    ).catch(() => {
      if (cancelled) return;
      targetPercent = 100;
      latestLabel = 'Ville prête';
      loadFinished = true;
    });

    const tick = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startTs;

      // Glissement fluide et strictement monotone (ne recule jamais)
      const cap = loadFinished && elapsed >= MIN_VISIBLE_MS ? 100 : Math.min(targetPercent, 99);
      const step = loadFinished ? Math.max(1.2, (cap - displayedPercent) * 0.22) : Math.max(0.25, (cap - displayedPercent) * 0.14);

      if (displayedPercent < cap) {
        displayedPercent = Math.min(cap, displayedPercent + step);
      }

      const rounded = Math.max(1, Math.min(100, Math.round(displayedPercent)));
      applyBarScale(displayedPercent);
      setPercent((prev) => (rounded > prev ? rounded : prev));
      setStageLabel((prev) => (prev === latestLabel ? prev : latestLabel));

      if (loadFinished && rounded >= 100 && elapsed >= MIN_VISIBLE_MS) {
        applyBarScale(100);
        setStageLabel('Ville prête');
        enterTimer = window.setTimeout(() => {
          if (!cancelled) onReadyRef.current();
        }, COMPLETE_HOLD_MS);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(enterTimer);
    };
  }, [account.character.gender, settings.graphicsQuality]);

  return (
    <main
      data-testid="stage-city-loading"
      aria-label="Chargement de la ville VICE CITY"
      className="fixed inset-0 bg-[#05030a] overflow-hidden select-none animate-vice-fade-in"
    >
      {/* Illustration gangster plein écran */}
      <div className="absolute inset-0 overflow-hidden">
        {artworkError ? (
          <div
            aria-hidden="true"
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at 28% 30%, rgba(245,158,11,0.34) 0%, rgba(15,10,30,1) 52%), radial-gradient(circle at 78% 38%, rgba(56,189,248,0.28) 0%, rgba(5,3,10,1) 62%)',
            }}
          />
        ) : (
          <img
            src={gangsterArtwork}
            data-testid="city-loading-artwork"
            alt="Personnage gangster sur le boulevard de Vice City au crépuscule"
            referrerPolicy="no-referrer"
            onError={() => setArtworkError(true)}
            draggable={false}
            className="w-full h-full object-cover object-[center_22%] animate-vice-backdrop"
          />
        )}
      </div>

      {/* Voile mesuré pour préserver la netteté du personnage tout en assurant la lisibilité du bas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(5,3,10,0.24) 0%, rgba(5,3,10,0.06) 36%, rgba(5,3,10,0.72) 78%, rgba(4,3,10,0.95) 100%)',
        }}
      />

      {/* Zone de chargement ancrée dans le quart inférieur */}
      <section className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center justify-end px-6 pb-9 sm:pb-12 md:pb-14">
        <div className="w-full max-w-[640px] flex flex-col items-center gap-3.5">
          <div className="w-full flex items-baseline justify-between gap-4 px-0.5">
            <div className="min-w-0">
              <h1
                className="font-display font-semibold tracking-[0.16em] text-white text-sm sm:text-base md:text-[1.0625rem]"
                style={{ textShadow: '0 2px 14px rgba(0, 0, 0, 0.85)' }}
              >
                CHARGEMENT DE LA VILLE
              </h1>
              <p
                data-testid="city-loading-stage"
                className="mt-0.5 text-xs sm:text-[13px] text-slate-300 truncate"
                style={{ textShadow: '0 1px 10px rgba(0, 0, 0, 0.9)' }}
              >
                {stageLabel}
              </p>
            </div>
            <span
              data-testid="city-loading-percent"
              aria-live="polite"
              aria-atomic="true"
              className="font-mono-num font-semibold text-xl sm:text-2xl text-[#7dd3fc] shrink-0"
              style={{
                textShadow:
                  '0 0 14px rgba(0, 180, 255, 0.5), 0 2px 8px rgba(0, 0, 0, 0.9)',
              }}
            >
              {percent} %
            </span>
          </div>

          {/* Barre de progression GPU (transform: scaleX) */}
          <div
            role="progressbar"
            aria-label="Progression du chargement de la ville"
            aria-valuemin={1}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="relative w-full h-2.5 sm:h-3 rounded-full bg-white/12 overflow-hidden"
            style={{
              boxShadow:
                'inset 0 1px 2px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(125, 211, 252, 0.22)',
            }}
          >
            <div
              ref={barFillRef}
              data-testid="city-loading-bar-fill"
              className="absolute inset-y-0 left-0 w-full origin-left rounded-full will-change-transform"
              style={{
                transform: 'scaleX(0.01)',
                backgroundImage:
                  'linear-gradient(90deg, #00b4ff 0%, #3b82f6 38%, #8b2cf5 76%, #ec4899 100%)',
                boxShadow:
                  '0 0 18px rgba(0, 180, 255, 0.6), 0 0 28px rgba(139, 44, 245, 0.45)',
              }}
            >
              <div
                aria-hidden="true"
                className="animate-vice-shimmer absolute inset-y-0 w-1/3"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.45) 50%, rgba(255,255,255,0) 100%)',
                }}
              />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
