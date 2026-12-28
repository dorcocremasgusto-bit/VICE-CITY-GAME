import { ChevronRight } from 'lucide-react';
import { VICE_CITY_ASSETS, type AssetLoadState } from '../config/assets';
import type { StartupPhase } from '../utils/startupMachine';

interface LoadingScreenProps {
  phase: Extract<StartupPhase, 'loading' | 'ready' | 'entering'>;
  percent: number;
  barFillRef: React.RefObject<HTMLDivElement | null>;
  keyArtState: AssetLoadState;
  onKeyArtLoad: () => void;
  onKeyArtError: () => void;
  onEnter: () => void;
}

/**
 * Étape 2 (chargement 45s de 1 % à 100 %) & Étape 3 (apparition du bouton ENTRER).
 * La miniature officielle occupe tout l'écran en conservant ses proportions.
 */
export function LoadingScreen({
  phase,
  percent,
  barFillRef,
  keyArtState,
  onKeyArtLoad,
  onKeyArtError,
  onEnter,
}: LoadingScreenProps) {
  const isLoading = phase === 'loading';
  const isReady = phase === 'ready';
  const isEntering = phase === 'entering';

  return (
    <main
      data-testid={isReady ? 'stage-ready' : 'stage-loading'}
      aria-label={isLoading ? 'Chargement de VICE CITY' : 'VICE CITY prêt'}
      className={`fixed inset-0 bg-[#05030a] overflow-hidden transition-opacity duration-700 ${
        isEntering ? 'opacity-0 scale-[1.03]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Arrière-plan officiel plein écran — proportions originales conservées */}
      <div className="absolute inset-0 overflow-hidden">
        {keyArtState === 'error' ? (
          <div
            aria-hidden="true"
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at 28% 35%, rgba(139,44,245,0.45) 0%, rgba(5,3,10,1) 52%), radial-gradient(circle at 80% 42%, rgba(0,180,255,0.34) 0%, rgba(5,3,10,1) 60%)',
            }}
          />
        ) : (
          <img
            src={VICE_CITY_ASSETS.keyArt}
            alt="Miniature officielle de VICE CITY montrant le personnage principal face à la ville illuminée"
            referrerPolicy="no-referrer"
            onLoad={onKeyArtLoad}
            onError={onKeyArtError}
            draggable={false}
            className={`w-full h-full object-cover object-[center_35%] select-none transition-transform duration-1000 ${
              isLoading ? 'animate-vice-backdrop' : ''
            }`}
          />
        )}
      </div>

      {/* Voile sombre mesuré pour préserver l'ambiance et garantir une lisibilité parfaite */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(5,3,10,0.32) 0%, rgba(5,3,10,0.12) 38%, rgba(5,3,10,0.68) 76%, rgba(0,0,0,0.92) 100%)',
        }}
      />

      {/* Liseré atmosphérique subtil violet / bleu au bas de l'écran */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 opacity-45"
        style={{
          background:
            'radial-gradient(ellipse 65% 80% at 50% 100%, rgba(139,44,245,0.32) 0%, rgba(0,180,255,0.14) 48%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Zone inférieure centrée : barre de chargement (Étape 2) puis bouton ENTRER (Étape 3) */}
      <section className="absolute inset-x-0 bottom-0 z-10 flex flex-col items-center justify-end px-6 pb-8 sm:pb-12 md:pb-14">
        {isLoading && (
          <div className="w-full max-w-[640px] flex flex-col items-center gap-3.5 animate-vice-fade-in">
            <div className="w-full flex items-baseline justify-between gap-4 px-0.5">
              <h1
                className="font-display font-semibold tracking-[0.18em] text-white text-sm sm:text-base md:text-[1.0625rem]"
                style={{
                  textShadow: '0 2px 14px rgba(0, 0, 0, 0.85)',
                }}
              >
                CHARGEMENT DE VICE CITY
              </h1>
              <span
                data-testid="loading-percent"
                aria-live="polite"
                aria-atomic="true"
                className="font-mono-num font-semibold text-base sm:text-lg text-[#7dd3fc] shrink-0"
                style={{
                  textShadow:
                    '0 0 14px rgba(0, 180, 255, 0.55), 0 2px 8px rgba(0, 0, 0, 0.9)',
                }}
              >
                {percent} %
              </span>
            </div>

            {/* Barre de progression moderne avec effet néon bleu électrique & violet */}
            <div
              role="progressbar"
              aria-label="Progression du chargement de VICE CITY"
              aria-valuemin={1}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="relative w-full h-2.5 sm:h-3 rounded-full bg-white/10 overflow-hidden"
              style={{
                boxShadow:
                  'inset 0 1px 2px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(168, 85, 247, 0.25)',
              }}
            >
              <div
                ref={barFillRef}
                data-testid="loading-bar-fill"
                className="absolute inset-y-0 left-0 w-full origin-left rounded-full will-change-transform"
                style={{
                  transform: 'scaleX(0.01)',
                  backgroundImage:
                    'linear-gradient(90deg, #00b4ff 0%, #3b82f6 34%, #8b2cf5 74%, #ec4899 100%)',
                  boxShadow:
                    '0 0 18px rgba(0, 180, 255, 0.65), 0 0 28px rgba(139, 44, 245, 0.55)',
                }}
              >
                <div
                  aria-hidden="true"
                  className="animate-vice-shimmer absolute inset-y-0 w-1/3"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.48) 50%, rgba(255,255,255,0) 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {(isReady || isEntering) && (
          <div className="w-full max-w-[560px] flex flex-col items-center gap-4 animate-vice-cta-reveal">
            <div className="relative w-full sm:w-auto flex justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-2xl animate-vice-cta-glow will-change-transform"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(139,44,245,0.58) 0%, rgba(0,180,255,0.34) 55%, rgba(255,62,157,0.14) 80%, rgba(0,0,0,0) 100%)',
                }}
              />
              <button
                type="button"
                data-start="true"
                data-testid="enter-button"
                disabled={isEntering}
                onClick={onEnter}
                className="vice-enter-button group relative inline-flex items-center justify-center gap-3 w-full sm:w-auto min-w-[280px] sm:min-w-[360px] min-h-[58px] sm:min-h-[64px] px-9 py-4 rounded-xl text-white font-display font-bold tracking-[0.16em] text-base sm:text-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-75 disabled:cursor-wait border border-white/25"
                style={{
                  boxShadow:
                    '0 10px 30px rgba(0, 0, 0, 0.55), 0 0 24px rgba(139, 44, 245, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
                }}
              >
                <span>ENTRER DANS VICE CITY</span>
                <ChevronRight
                  aria-hidden="true"
                  className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1"
                />
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
