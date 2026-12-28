import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  resolveBodyBuild,
  resolveFemaleSkinTint,
  resolveMaleHairTint,
  resolveMaleSkinTint,
  type FinalizedCharacter,
} from '../utils/characterConfig';
import { CharacterViewer3D } from './CharacterViewer3D';

interface CharacterReadySceneProps {
  character: FinalizedCharacter;
  onEditCharacter: () => void;
  onReplayStartup: () => void;
}

/**
 * Prochaine scène du jeu recevant intégralement les données sauvegardées
 * du personnage créé dans l'éditeur 3D V2.
 */
export function CharacterReadyScene({
  character,
  onEditCharacter,
  onReplayStartup,
}: CharacterReadySceneProps) {
  const isMale = character.gender === 'male';
  const skin = isMale
    ? resolveMaleSkinTint(character.skinToneId)
    : resolveFemaleSkinTint(character.skinToneId);
  const hairColor = resolveMaleHairTint(character.hairColorId);
  const build = resolveBodyBuild(character.buildId);
  const buildLabel = build.id === 'athletic' ? 'Originale' : build.label;

  return (
    <main
      data-testid="stage-character-ready"
      aria-label="Personnage prêt pour VICE CITY"
      className="fixed inset-0 bg-[#090a0e] text-white overflow-hidden grid grid-cols-1 landscape:grid-cols-[minmax(0,1fr)_minmax(300px,420px)] md:grid-cols-[minmax(0,1.1fr)_minmax(340px,440px)] animate-vice-fade-in"
    >
      {/* Avatar 3D finalisé transmis à la scène suivante */}
      <section className="relative min-h-[45vh] landscape:min-h-0 md:min-h-0 h-full overflow-hidden border-b landscape:border-b-0 landscape:border-r md:border-b-0 md:border-r border-white/10">
        <CharacterViewer3D profile={character} compact />
      </section>

      {/* Récapitulatif sobre des données transmises */}
      <section className="flex flex-col justify-between p-5 sm:p-8 bg-[#101218] overflow-y-auto">
        <div className="space-y-6">
          <div>
            <p className="text-xs font-medium tracking-[0.14em] uppercase text-[#38bdf8] mb-1.5">
              Personnage sauvegardé
            </p>
            <h1
              data-testid="launched-character-name"
              className="font-display font-bold text-2xl sm:text-3xl text-white tracking-wide"
            >
              {character.name}
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              {character.gender === 'male' ? 'Personnage masculin' : 'Personnage féminin'} · Prêt pour l’entrée dans la ville.
            </p>
          </div>

          <dl className="divide-y divide-white/10 border-y border-white/10 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-400">Âge</dt>
              <dd className="font-mono-num text-white">{character.age} ans</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-400">Hauteur</dt>
              <dd className="font-mono-num text-white">{character.heightCm} cm</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-400">Morphologie</dt>
              <dd className="text-white">{buildLabel}</dd>
            </div>
            <div className="flex justify-between items-center py-2.5">
              <dt className="text-slate-400">Teinte de peau</dt>
              <dd className="inline-flex items-center gap-2 text-white">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/25"
                  style={{ backgroundColor: skin.hex }}
                />
                <span>{skin.label}</span>
              </dd>
            </div>
            {isMale ? (
              <>
                <div className="flex justify-between items-center py-2.5">
                  <dt className="text-slate-400">Teinte cheveux</dt>
                  <dd className="inline-flex items-center gap-2 text-white">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/25"
                      style={{ backgroundColor: hairColor.hex }}
                    />
                    <span>{hairColor.label}</span>
                  </dd>
                </div>
                <div className="flex justify-between py-2.5 gap-4">
                  <dt className="text-slate-400 shrink-0">Modèle 3D</dt>
                  <dd className="text-white text-right">Officiel GLB (3d_scan_man_1)</dd>
                </div>
              </>
            ) : (
              <div className="flex justify-between py-2.5 gap-4">
                <dt className="text-slate-400 shrink-0">Modèle 3D</dt>
                <dd className="text-white text-right">Officiel GLB (Féminin)</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="flex flex-col gap-2.5 pt-6">
          <button
            type="button"
            data-testid="edit-character-btn"
            onClick={onEditCharacter}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl inline-flex items-center justify-center gap-2 font-display font-semibold tracking-[0.12em] text-xs sm:text-sm text-white bg-[#1a1f2b] hover:bg-[#242b3c] border border-white/15 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#38bdf8]" />
            <span>Modifier le personnage</span>
          </button>

          <button
            type="button"
            onClick={onReplayStartup}
            className="w-full min-h-[44px] px-5 py-2 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#a855f7]" />
            <span>Revoir la séquence de démarrage</span>
          </button>
        </div>
      </section>
    </main>
  );
}
