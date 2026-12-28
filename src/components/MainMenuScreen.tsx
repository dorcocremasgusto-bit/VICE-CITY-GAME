import { Coins, Gem, LogOut, Play, Settings } from 'lucide-react';
import { VICE_CITY_ASSETS } from '../config/assets';
import type { GameSettings } from '../utils/gameSettings';
import type { PlayerAccount } from '../utils/playerAccount';
import { MainMenuAvatarStage } from './MainMenuAvatarStage';

interface MainMenuScreenProps {
  account: PlayerAccount;
  settings: GameSettings;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onPlay: () => void;
  onExit: () => void;
}

/**
 * Écran principal V1 de VICE CITY :
 * - Skyline tropicale nocturne officielle + logo VICE CITY
 * - Avatar GLB créé parfaitement centré (rotation 360° interactive)
 * - Carte profil rapide en haut à gauche (portrait, nom, niveau)
 * - Barre verticale de portefeuille à gauche (Pièces / Diamants en lecture seule, 0 au départ)
 * - Bouton SORTIR et engrenage Paramètres en haut à droite
 * - Grand bouton JOUER en bas à droite
 */
export function MainMenuScreen({
  account,
  settings,
  onOpenProfile,
  onOpenSettings,
  onPlay,
  onExit,
}: MainMenuScreenProps) {
  const { character } = account;
  const portraitSrc =
    character.gender === 'male' ? VICE_CITY_ASSETS.maleSelect : VICE_CITY_ASSETS.femaleSelect;

  const brightnessFactor = Math.max(0.7, Math.min(1.3, settings.brightness / 100));

  return (
    <main
      data-testid="stage-main-menu"
      aria-label="Menu principal VICE CITY"
      className="fixed inset-0 overflow-hidden bg-[#05040a] text-white select-none animate-vice-fade-in"
      style={{ filter: `brightness(${brightnessFactor})` }}
    >
      {/* Arrière-plan officiel ville tropicale nocturne VICE CITY */}
      <img
        src={VICE_CITY_ASSETS.mainMenuBg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`pointer-events-none absolute inset-0 w-full h-full object-cover object-center ${
          settings.graphicsQuality === 'low' ? '' : 'animate-vice-backdrop'
        }`}
      />

      {/* Profondeur atmosphérique et lisibilité du HUD (aucun filtre flou sur WebGL) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 62% 72% at 50% 56%, rgba(8,10,20,0.08) 0%, rgba(5,4,12,0.52) 68%, rgba(4,3,10,0.82) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,3,10,0.86) 0%, rgba(4,3,10,0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
        style={{
          background:
            'linear-gradient(0deg, rgba(4,3,10,0.84) 0%, rgba(4,3,10,0) 100%)',
        }}
      />

      {/* Logo officiel VICE CITY centré en haut */}
      <header className="pointer-events-none absolute top-2.5 sm:top-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center mix-blend-screen">
        <img
          src={VICE_CITY_ASSETS.logo}
          alt="Logo officiel VICE CITY"
          draggable={false}
          className="w-auto max-w-[30vw] sm:max-w-[260px] max-h-[38px] sm:max-h-[64px] object-contain"
        />
      </header>

      {/* Scène 3D centrale — personnage créé exactement au centre */}
      <section
        aria-label="Aperçu 3D de votre personnage"
        className="absolute inset-0 z-[5]"
      >
        <MainMenuAvatarStage character={character} settings={settings} />
      </section>

      {/* HAUT GAUCHE : Carte de profil rapide (clic -> Page Profil complète) */}
      <button
        type="button"
        data-testid="quick-profile-card"
        onClick={onOpenProfile}
        aria-label={`Ouvrir le profil de ${character.name}, niveau ${account.level}`}
        className="group absolute top-3 left-3 sm:top-5 sm:left-5 z-20 flex items-center gap-2.5 sm:gap-3.5 pr-3.5 sm:pr-5 pl-1.5 py-1.5 sm:pl-2 sm:py-2 rounded-2xl bg-[#0b0d16]/88 hover:bg-[#131727]/95 border border-white/15 hover:border-[#38bdf8]/65 transition-all cursor-pointer shadow-[0_12px_32px_rgba(0,0,0,0.6)] max-w-[54vw] sm:max-w-[280px] focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
      >
        <div className="relative w-10 h-10 sm:w-13 sm:h-13 rounded-xl overflow-hidden shrink-0 border border-[#a855f7]/50 bg-[#0d1018]">
          <img
            src={portraitSrc}
            alt={`Portrait de ${character.name}`}
            draggable={false}
            className="w-full h-full object-cover object-top"
          />
        </div>
        <div className="min-w-0 text-left">
          <p
            data-testid="menu-profile-name"
            className="font-display font-bold text-xs sm:text-base tracking-wide text-white truncate"
          >
            {character.name}
          </p>
          <p
            data-testid="menu-profile-level"
            className="font-mono-num text-[11px] sm:text-xs text-[#7dd3fc] tracking-wider uppercase"
          >
            Niveau {account.level}
          </p>
        </div>
      </button>

      {/* GAUCHE : Barre verticale du portefeuille (lecture seule, initialisée à 0) */}
      <aside
        aria-label="Portefeuille du joueur"
        className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2 sm:gap-3 w-[124px] sm:w-[156px]"
      >
        {/* A. PIÈCES */}
        <div
          data-testid="wallet-coins"
          className="flex items-center gap-2.5 px-3 py-2 sm:px-3.5 sm:py-3 rounded-xl bg-[#0b0d16]/88 border border-white/14 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <div className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#f59e0b]/15 border border-[#f59e0b]/40 shrink-0">
            <Coins aria-hidden="true" className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#fbbf24]" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-slate-400">
              Pièces
            </p>
            <p
              data-testid="wallet-coins-value"
              className="font-mono-num font-bold text-sm sm:text-lg leading-tight text-white truncate"
            >
              {account.coins.toLocaleString('fr-FR')}
            </p>
          </div>
        </div>

        {/* B. DIAMANTS */}
        <div
          data-testid="wallet-diamonds"
          className="flex items-center gap-2.5 px-3 py-2 sm:px-3.5 sm:py-3 rounded-xl bg-[#0b0d16]/88 border border-white/14 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <div className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/40 shrink-0">
            <Gem aria-hidden="true" className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#38bdf8]" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] tracking-[0.12em] uppercase text-slate-400">
              Diamants
            </p>
            <p
              data-testid="wallet-diamonds-value"
              className="font-mono-num font-bold text-sm sm:text-lg leading-tight text-white truncate"
            >
              {account.diamonds.toLocaleString('fr-FR')}
            </p>
          </div>
        </div>
      </aside>

      {/* HAUT DROITE : Bouton SORTIR + Engrenage Paramètres */}
      <div className="absolute top-3 right-3 sm:top-5 sm:right-5 z-20 flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          data-testid="menu-exit-btn"
          onClick={onExit}
          aria-label="Sortir vers l’écran précédent"
          className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[46px] px-3 sm:px-4 rounded-xl bg-[#0b0d16]/88 hover:bg-[#1a1529]/95 border border-white/15 hover:border-[#ff3e9d]/55 text-xs sm:text-sm font-display font-semibold tracking-[0.12em] text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
        >
          <LogOut aria-hidden="true" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#ff6fb5]" />
          <span>SORTIR</span>
        </button>

        <button
          type="button"
          data-testid="menu-settings-btn"
          onClick={onOpenSettings}
          aria-label="Ouvrir les paramètres"
          className="inline-flex items-center justify-center w-[40px] h-[40px] sm:w-[46px] sm:h-[46px] rounded-xl bg-[#0b0d16]/88 hover:bg-[#171d2e]/95 border border-white/15 hover:border-[#38bdf8]/65 text-slate-100 hover:text-[#38bdf8] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
        >
          <Settings aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>

      {/* BAS DROITE : Grand bouton principal JOUER */}
      <div className="absolute bottom-3.5 right-3.5 sm:bottom-6 sm:right-6 z-20">
        <button
          type="button"
          data-testid="menu-play-btn"
          onClick={onPlay}
          className="vice-enter-button relative inline-flex items-center justify-center gap-2.5 sm:gap-3 min-h-[50px] sm:min-h-[64px] px-7 sm:px-12 rounded-2xl font-display font-bold tracking-[0.2em] text-base sm:text-xl text-white border border-white/25 cursor-pointer shadow-[0_0_32px_rgba(139,44,245,0.48)] whitespace-nowrap shrink-0"
        >
          <Play aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
          <span>JOUER</span>
        </button>
      </div>

      {/* Discrète indication de rotation 360° en bas au centre */}
      <p className="pointer-events-none hidden sm:block absolute bottom-1.5 sm:bottom-2 left-1/2 -translate-x-1/2 z-10 text-[10px] tracking-[0.18em] uppercase text-slate-300/75">
        Glisser pour pivoter à 360°
      </p>
    </main>
  );
}
