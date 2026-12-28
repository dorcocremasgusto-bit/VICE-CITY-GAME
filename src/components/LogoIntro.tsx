import { VICE_CITY_ASSETS, type AssetLoadState } from '../config/assets';

interface LogoIntroProps {
  loadState: AssetLoadState;
  onLoad: () => void;
  onError: () => void;
}

/**
 * Étape 1 — Introduction du logo officiel VICE CITY sur fond noir pur (5 secondes).
 * Animation lumineuse néon douce et présentation cinématographique centrée.
 */
export function LogoIntro({ loadState, onLoad, onError }: LogoIntroProps) {
  return (
    <main
      data-testid="stage-logo"
      aria-label="Introduction VICE CITY"
      className="fixed inset-0 flex items-center justify-center bg-black overflow-hidden"
    >
      {/* Halo lumineux néon violet et bleu électrique (compositor-only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[48vmin] w-[78vmin] max-w-[880px] max-h-[380px] rounded-full animate-vice-halo will-change-transform"
        style={{
          background:
            'radial-gradient(ellipse at 42% 50%, rgba(139,44,245,0.42) 0%, rgba(0,180,255,0.22) 44%, rgba(255,62,157,0.10) 68%, rgba(0,0,0,0) 100%)',
        }}
      />

      <div className="relative z-10 flex items-center justify-center w-full h-full px-6">
        {loadState === 'error' ? (
          <div className="animate-vice-logo text-center">
            <h1
              className="font-display font-bold tracking-[0.22em] text-transparent bg-clip-text"
              style={{
                fontSize: 'clamp(2.8rem, 10vw, 7.5rem)',
                backgroundImage:
                  'linear-gradient(120deg, #38bdf8 0%, #a855f7 52%, #ff3e9d 100%)',
              }}
            >
              VICE CITY
            </h1>
          </div>
        ) : (
          <img
            src={VICE_CITY_ASSETS.logo}
            alt="Logo officiel VICE CITY"
            referrerPolicy="no-referrer"
            onLoad={onLoad}
            onError={onError}
            draggable={false}
            className="animate-vice-logo max-w-[82vw] max-h-[60vh] w-auto h-auto object-contain mix-blend-screen select-none will-change-transform"
          />
        )}
      </div>
    </main>
  );
}
