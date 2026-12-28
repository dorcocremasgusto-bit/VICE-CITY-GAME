import { ArrowLeft, Coins, Gem, MapPin } from 'lucide-react';
import { VICE_CITY_ASSETS } from '../config/assets';
import type { PlayerAccount } from '../utils/playerAccount';
import { MainMenuAvatarStage } from './MainMenuAvatarStage';
import type { GameSettings } from '../utils/gameSettings';

interface WorldTransitionScreenProps {
  account: PlayerAccount;
  settings: GameSettings;
  onBackToMenu: () => void;
}

/**
 * Écran de transition propre après le clic sur JOUER.
 * Conserve l'avatar GLB créé, l'identifiant unique, le niveau et le portefeuille
 * sans afficher de fausse ville jouable tant que la carte 3D du monde ouvert n'est pas intégrée.
 */
export function WorldTransitionScreen({
  account,
  settings,
  onBackToMenu,
}: WorldTransitionScreenProps) {
  return (
    <main
      data-testid="stage-world-transition"
      aria-label="Préparation du monde VICE CITY"
      className="fixed inset-0 overflow-hidden bg-[#05040a] text-white animate-vice-fade-in"
    >
      <img
        src={VICE_CITY_ASSETS.mainMenuBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(4,3,10,0.88) 0%, rgba(5,4,14,0.62) 48%, rgba(4,3,10,0.95) 100%)',
        }}
      />

      {/* Avatar prêt au centre */}
      <div className="absolute inset-0 z-[5] opacity-95 pointer-events-none">
        <MainMenuAvatarStage character={account.character} settings={settings} frameLift />
      </div>

      {/* Panneau d'état propre et honnête en bas */}
      <section className="relative z-10 h-full flex flex-col justify-between p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="rounded-xl bg-[#0b0d16]/88 border border-white/15 px-4 py-2.5">
            <p className="font-display font-bold text-sm sm:text-base text-white">
              {account.character.name}
            </p>
            <p className="font-mono-num text-[11px] sm:text-xs text-[#7dd3fc]">
              {account.viceCityId} · Niveau {account.level}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#0b0d16]/88 border border-white/15 px-3.5 py-2.5 text-xs font-mono-num">
            <Coins className="w-3.5 h-3.5 text-[#fbbf24]" />
            <span>{account.coins}</span>
            <span className="text-white/25 mx-1">|</span>
            <Gem className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>{account.diamonds}</span>
          </div>
        </div>

        <div className="w-full max-w-lg mx-auto rounded-2xl bg-[#0b0d16]/92 border border-white/15 px-5 py-4 sm:px-6 sm:py-5 text-center space-y-3 shadow-[0_20px_56px_rgba(0,0,0,0.75)]">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7dd3fc]">
            <MapPin className="w-4 h-4" />
            <span>Point de départ : {account.progress.spawnPoint}</span>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display font-bold tracking-[0.14em] text-lg sm:text-xl text-white">
              CARTE DU MONDE EN PRÉPARATION
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Votre personnage, vos commandes et votre portefeuille sont chargés et sauvegardés.
              La ville ouverte 3D n’est pas encore intégrée dans cette version.
            </p>
          </div>

          <button
            type="button"
            data-testid="world-back-to-menu-btn"
            onClick={onBackToMenu}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-xl font-display font-bold tracking-[0.14em] text-xs sm:text-sm text-white bg-[#1a2234] hover:bg-[#24304a] border border-[#38bdf8]/45 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#38bdf8]" />
            <span>RETOUR AU MENU</span>
          </button>
        </div>
      </section>
    </main>
  );
}
