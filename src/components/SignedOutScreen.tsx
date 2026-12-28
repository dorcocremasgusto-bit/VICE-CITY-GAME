import { LogIn, UserPlus } from 'lucide-react';
import { VICE_CITY_ASSETS } from '../config/assets';
import type { PlayerAccount } from '../utils/playerAccount';

interface SignedOutScreenProps {
  account: PlayerAccount;
  onResumeSession: () => void;
  onOpenCharacterStudio: () => void;
}

/**
 * Écran affiché après une déconnexion depuis les Paramètres.
 * Le compte, l'identifiant unique, le niveau et les soldes restent intacts sur l'appareil.
 */
export function SignedOutScreen({
  account,
  onResumeSession,
  onOpenCharacterStudio,
}: SignedOutScreenProps) {
  const portraitSrc =
    account.character.gender === 'male'
      ? VICE_CITY_ASSETS.maleSelect
      : VICE_CITY_ASSETS.femaleSelect;

  return (
    <main
      data-testid="stage-signed-out"
      aria-label="Session déconnectée"
      className="fixed inset-0 bg-[#05040a] text-white flex items-center justify-center p-5 overflow-hidden animate-vice-fade-in"
    >
      <img
        src={VICE_CITY_ASSETS.mainMenuBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#0e1019]/94 border border-white/15 p-6 sm:p-8 text-center space-y-5 shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
        <div className="mx-auto w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#a855f7]/60 bg-[#0a0c12]">
          <img
            src={portraitSrc}
            alt={account.character.name}
            className="w-full h-full object-cover object-top"
          />
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-display tracking-[0.16em] uppercase text-[#7dd3fc]">
            Session déconnectée
          </p>
          <h1 className="font-display font-bold text-2xl text-white">
            {account.character.name}
          </h1>
          <p className="font-mono-num text-xs text-slate-300">
            {account.viceCityId} · Niveau {account.level}
          </p>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Votre progression, votre identifiant unique et vos soldes restent sauvegardés sur cet appareil.
        </p>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            data-testid="resume-session-btn"
            onClick={onResumeSession}
            className="vice-enter-button w-full min-h-[48px] px-5 rounded-xl inline-flex items-center justify-center gap-2 font-display font-bold tracking-[0.14em] text-sm text-white border border-white/20 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>REPRENDRE LA SESSION</span>
          </button>

          <button
            type="button"
            onClick={onOpenCharacterStudio}
            className="w-full min-h-[44px] px-5 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-200 bg-[#181c28] hover:bg-[#222839] border border-white/12 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#a855f7]" />
            <span>Modifier le personnage</span>
          </button>
        </div>
      </div>
    </main>
  );
}
