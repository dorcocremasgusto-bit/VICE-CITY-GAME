import { useState } from 'react';
import { ArrowLeft, Check, Coins, Copy, Gem } from 'lucide-react';
import {
  resolveBodyBuild,
  resolveFemaleSkinTint,
  resolveMaleHairTint,
  resolveMaleSkinTint,
} from '../utils/characterConfig';
import type { PlayerAccount } from '../utils/playerAccount';
import { CharacterViewer3D } from './CharacterViewer3D';

interface ProfilePageProps {
  account: PlayerAccount;
  onBack: () => void;
}

function formatFrenchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Page Profil complète en 2 colonnes :
 * - Gauche : avatar 3D GLB créé (tête aux pieds, rotation 360° et zoom).
 * - Droite : nom, niveau, identifiant unique 9 caractères, portefeuille (lecture seule),
 *   date de création et progression sauvegardée + bouton RETOUR.
 */
export function ProfilePage({ account, onBack }: ProfilePageProps) {
  const [copied, setCopied] = useState(false);
  const { character } = account;
  const isMale = character.gender === 'male';
  const build = resolveBodyBuild(character.buildId);
  const buildLabel = build.id === 'athletic' ? 'Originale' : build.label;
  const skinOpt = isMale
    ? resolveMaleSkinTint(character.skinToneId)
    : resolveFemaleSkinTint(character.skinToneId);
  const maleHair = resolveMaleHairTint(character.hairColorId);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(account.viceCityId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main
      data-testid="stage-profile-page"
      aria-label="Profil complet du joueur"
      className="fixed inset-0 bg-[#08090e] text-white overflow-hidden grid grid-cols-1 landscape:grid-cols-[minmax(0,1.05fr)_minmax(320px,460px)] md:grid-cols-[minmax(0,1.12fr)_minmax(360px,480px)] animate-vice-fade-in"
    >
      {/* PARTIE GAUCHE : Avatar 3D créé */}
      <section
        aria-label="Votre personnage 3D"
        className="relative min-h-[42vh] landscape:min-h-0 md:min-h-0 h-full overflow-hidden border-b landscape:border-b-0 landscape:border-r md:border-b-0 md:border-r border-white/10"
      >
        <CharacterViewer3D profile={character} compact />

        <div className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 z-10">
          <button
            type="button"
            data-testid="profile-back-btn"
            onClick={onBack}
            aria-label="Retourner au menu principal"
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-black/75 hover:bg-black/95 border border-white/15 text-xs sm:text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
          >
            <ArrowLeft className="w-4 h-4 text-[#38bdf8]" />
            <span>RETOUR</span>
          </button>
        </div>
      </section>

      {/* PARTIE DROITE : Identité, Niveau, Identifiant Unique VICE CITY & Progression */}
      <aside className="flex flex-col min-h-0 h-full bg-[#101219] overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7 space-y-6">
          <header className="space-y-1.5">
            <p className="text-[11px] font-display font-semibold tracking-[0.18em] uppercase text-[#a855f7]">
              Profil du joueur
            </p>
            <h1
              data-testid="profile-player-name"
              className="font-display font-bold text-2xl sm:text-3xl tracking-wide text-white"
            >
              {character.name}
            </h1>
            <p className="font-mono-num text-xs sm:text-sm text-[#7dd3fc]">
              Niveau {account.level} · {isMale ? 'Personnage masculin' : 'Personnage féminin'}
            </p>
          </header>

          {/* Identifiant unique VICE CITY (9 caractères) */}
          <div className="rounded-xl bg-[#161924] border border-[#38bdf8]/35 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.14em] uppercase text-slate-400">
                Identifiant unique VICE CITY
              </p>
              <p
                data-testid="profile-unique-id"
                className="font-mono-num font-bold text-xl sm:text-2xl tracking-[0.18em] text-white mt-0.5 select-all"
              >
                {account.viceCityId}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyId}
              aria-label="Copier l’identifiant unique"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#0f131f] hover:bg-[#1e263b] border border-white/15 text-slate-200 hover:text-[#38bdf8] transition-colors cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-4 h-4 text-[#34d399]" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          {/* Soldes en lecture seule */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#151822] border border-white/10 p-3.5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#f59e0b]/15 border border-[#f59e0b]/35 flex items-center justify-center shrink-0">
                <Coins className="w-4 h-4 text-[#fbbf24]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Pièces</p>
                <p className="font-mono-num font-bold text-base text-white truncate">
                  {account.coins.toLocaleString('fr-FR')}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#151822] border border-white/10 p-3.5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/35 flex items-center justify-center shrink-0">
                <Gem className="w-4 h-4 text-[#38bdf8]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Diamants</p>
                <p className="font-mono-num font-bold text-base text-white truncate">
                  {account.diamonds.toLocaleString('fr-FR')}
                </p>
              </div>
            </div>
          </div>

          {/* Détails du compte et du personnage */}
          <dl className="divide-y divide-white/10 border-y border-white/10 text-sm">
            <div className="flex justify-between py-2.5 gap-3">
              <dt className="text-slate-400">Hauteur</dt>
              <dd className="font-mono-num text-white">{character.heightCm} cm</dd>
            </div>
            <div className="flex justify-between py-2.5 gap-3">
              <dt className="text-slate-400">Morphologie</dt>
              <dd className="text-white">{buildLabel}</dd>
            </div>
            <div className="flex justify-between py-2.5 gap-3">
              <dt className="text-slate-400">Âge</dt>
              <dd className="font-mono-num text-white">{character.age} ans</dd>
            </div>
            <div className="flex justify-between items-center py-2.5 gap-3">
              <dt className="text-slate-400">Teinte de peau</dt>
              <dd className="inline-flex items-center gap-2 text-white">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/25"
                  style={{ backgroundColor: skinOpt.hex }}
                />
                <span>{skinOpt.label}</span>
              </dd>
            </div>
            {isMale ? (
              <div className="flex justify-between items-center py-2.5 gap-3">
                <dt className="text-slate-400">Teinte cheveux</dt>
                <dd className="inline-flex items-center gap-2 text-white">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/25"
                    style={{ backgroundColor: maleHair.hex }}
                  />
                  <span>{maleHair.label}</span>
                </dd>
              </div>
            ) : (
              <div className="flex justify-between py-2.5 gap-3">
                <dt className="text-slate-400">Apparence</dt>
                <dd className="text-white text-right">Originale (modèle GLB officiel)</dd>
              </div>
            )}
            <div className="flex justify-between py-2.5 gap-3">
              <dt className="text-slate-400">Progression</dt>
              <dd className="text-white text-right">
                {account.progress.chapter} · {account.progress.missionsCompleted} missions
              </dd>
            </div>
            <div className="flex justify-between py-2.5 gap-3">
              <dt className="text-slate-400">Compte créé le</dt>
              <dd className="text-white text-right">{formatFrenchDate(account.createdAtIso)}</dd>
            </div>
          </dl>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Données sauvegardées localement sur cet appareil (aucun service cloud actif). Les soldes de pièces et de diamants ne sont pas modifiables depuis l’interface.
          </p>
        </div>

        <footer className="shrink-0 p-4 sm:px-7 sm:py-4 border-t border-white/10 bg-[#0c0e14]">
          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl font-display font-bold tracking-[0.16em] text-xs sm:text-sm text-white bg-[#171b27] hover:bg-[#22283a] border border-white/15 transition-colors cursor-pointer"
          >
            RETOUR
          </button>
        </footer>
      </aside>
    </main>
  );
}
