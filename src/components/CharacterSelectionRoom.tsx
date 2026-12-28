import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { VICE_CITY_ASSETS } from '../config/assets';
import type { CharacterGender } from '../utils/characterConfig';

interface CharacterSelectionRoomProps {
  onSelectGender: (gender: CharacterGender) => void;
  onReplayStartup: () => void;
}

/**
 * Pièce de personnalisation frontale (décor noir et gris métallique moderne).
 * Le grand logo officiel VICE CITY est fixé sur le mur du fond avec deux choix au centre :
 * PERSONNAGE MASCULIN et PERSONNAGE FÉMININ.
 */
export function CharacterSelectionRoom({
  onSelectGender,
  onReplayStartup,
}: CharacterSelectionRoomProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [maleImgFailed, setMaleImgFailed] = useState(false);
  const [femaleImgFailed, setFemaleImgFailed] = useState(false);

  return (
    <main
      data-testid="stage-character-select"
      aria-label="Sélection du personnage VICE CITY"
      className="fixed inset-0 overflow-hidden bg-[#0a0b0f] text-white animate-vice-fade-in"
    >
      {/* Décor mural architectural de la pièce noire et grise */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #0c0e13 0%, #151820 46%, #12141b 70%, #090a0e 100%)',
        }}
      />

      {/* Panneaux muraux métalliques discrets */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[72%] opacity-40"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 14%)',
        }}
      />

      {/* Éclairage architectural discret violet à gauche, bleu électrique à droite */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-[12%] h-[42vh] w-[42vw] rounded-full opacity-35"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(139,44,245,0.36) 0%, rgba(139,44,245,0) 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 right-[12%] h-[42vh] w-[42vw] rounded-full opacity-35"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,180,255,0.32) 0%, rgba(0,180,255,0) 72%)',
        }}
      />

      {/* Sol réfléchissant de la pièce */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[28%] border-t border-white/10"
        style={{
          background:
            'linear-gradient(180deg, rgba(30,34,44,0.65) 0%, rgba(8,9,13,0.98) 100%)',
        }}
      />

      {/* Bouton discret Revoir l'intro en haut à droite */}
      <button
        type="button"
        onClick={onReplayStartup}
        aria-label="Revoir la séquence de démarrage"
        className="absolute top-3.5 right-4 sm:top-5 sm:right-6 z-20 inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-black/50 hover:bg-black/75 border border-white/15 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
      >
        <RotateCcw className="w-3.5 h-3.5 text-[#a855f7]" />
        <span>Revoir l’intro</span>
      </button>

      {/* Mise en scène principale : mur avec logo VICE CITY + 2 choix centrés */}
      <div className="h-full w-full flex flex-col items-center justify-between px-4 sm:px-8 pt-4 pb-5 sm:pt-6 sm:pb-8">
        {/* Grand logo officiel VICE CITY fixé sur le mur du fond (mix-blend-screen sans isolation) */}
        <header className="flex flex-col items-center shrink-0 mb-2 sm:mb-3">
          {logoFailed ? (
            <div
              className="relative font-display font-bold tracking-[0.22em] text-transparent bg-clip-text"
              style={{
                fontSize: 'clamp(1.8rem, 4.2vw, 3.4rem)',
                backgroundImage:
                  'linear-gradient(120deg, #38bdf8 0%, #a855f7 55%, #ff3e9d 100%)',
              }}
            >
              VICE CITY
            </div>
          ) : (
            <img
              src={VICE_CITY_ASSETS.logo}
              alt="Logo officiel VICE CITY fixé sur le mur du fond"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              draggable={false}
              className="w-auto max-w-[58vw] max-h-[12vh] sm:max-h-[15vh] object-contain mix-blend-screen select-none"
            />
          )}
          <h1 className="relative font-display font-semibold tracking-[0.16em] text-slate-200 text-xs sm:text-sm uppercase mt-1">
            Sélection du personnage
          </h1>
        </header>

        {/* Deux cartes centrées côte à côte */}
        <section
          aria-label="Choix du sexe du personnage"
          className="relative z-10 w-full max-w-[880px] flex-1 min-h-0 grid grid-cols-2 gap-4 sm:gap-8 items-stretch"
        >
          {/* Choix 1 : PERSONNAGE MASCULIN */}
          <article className="group flex flex-col min-h-0 rounded-2xl bg-[#13161e] border border-white/12 hover:border-[#00b4ff]/65 overflow-hidden transition-all duration-200 shadow-[0_20px_50px_rgba(0,0,0,0.65)] hover:shadow-[0_0_32px_rgba(0,180,255,0.28)]">
            <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0e1017]">
              {!maleImgFailed ? (
                <img
                  src={VICE_CITY_ASSETS.maleSelect}
                  alt="Illustration du personnage masculin"
                  referrerPolicy="no-referrer"
                  onError={() => setMaleImgFailed(true)}
                  draggable={false}
                  className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                  Aperçu masculin
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(19,22,30,0) 0%, rgba(19,22,30,0.96) 100%)',
                }}
              />
            </div>

            <div className="shrink-0 flex flex-col items-center gap-2.5 px-3 py-3 sm:px-5 sm:py-4 bg-[#13161e]">
              <h2 className="font-display font-bold tracking-[0.12em] text-white text-xs sm:text-base text-center whitespace-nowrap">
                PERSONNAGE MASCULIN
              </h2>
              <button
                type="button"
                data-testid="select-male-btn"
                onClick={() => onSelectGender('male')}
                className="w-full min-h-[42px] sm:min-h-[46px] px-5 py-2.5 rounded-xl font-display font-bold tracking-[0.16em] text-xs sm:text-sm text-white border border-[#38bdf8]/50 bg-[#0d2238] hover:bg-gradient-to-r hover:from-[#0095ff] hover:to-[#6d28d9] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 hover:shadow-[0_0_20px_rgba(0,180,255,0.45)] focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
              >
                CHOISIR
              </button>
            </div>
          </article>

          {/* Choix 2 : PERSONNAGE FÉMININ */}
          <article className="group flex flex-col min-h-0 rounded-2xl bg-[#13161e] border border-white/12 hover:border-[#a855f7]/70 overflow-hidden transition-all duration-200 shadow-[0_20px_50px_rgba(0,0,0,0.65)] hover:shadow-[0_0_32px_rgba(168,85,247,0.3)]">
            <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0e1017]">
              {!femaleImgFailed ? (
                <img
                  src={VICE_CITY_ASSETS.femaleSelect}
                  alt="Illustration du personnage féminin"
                  referrerPolicy="no-referrer"
                  onError={() => setFemaleImgFailed(true)}
                  draggable={false}
                  className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                  Aperçu féminin
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(19,22,30,0) 0%, rgba(19,22,30,0.96) 100%)',
                }}
              />
            </div>

            <div className="shrink-0 flex flex-col items-center gap-2.5 px-3 py-3 sm:px-5 sm:py-4 bg-[#13161e]">
              <h2 className="font-display font-bold tracking-[0.12em] text-white text-xs sm:text-base text-center whitespace-nowrap">
                PERSONNAGE FÉMININ
              </h2>
              <button
                type="button"
                data-testid="select-female-btn"
                onClick={() => onSelectGender('female')}
                className="w-full min-h-[42px] sm:min-h-[46px] px-5 py-2.5 rounded-xl font-display font-bold tracking-[0.16em] text-xs sm:text-sm text-white border border-[#a855f7]/50 bg-[#211234] hover:bg-gradient-to-r hover:from-[#8b2cf5] hover:to-[#ec4899] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 hover:shadow-[0_0_20px_rgba(168,85,247,0.45)] focus-visible:outline-2 focus-visible:outline-[#a855f7] focus-visible:outline-offset-2"
              >
                CHOISIR
              </button>
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
