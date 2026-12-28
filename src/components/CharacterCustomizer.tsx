import { useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  AGE_LIMITS,
  BODY_BUILDS,
  FEMALE_SKIN_TINTS,
  HEIGHT_LIMITS,
  MALE_SKIN_TINTS,
  NAME_MAX_LENGTH,
  resolveFemaleSkinTint,
  resolveMaleSkinTint,
  validateCharacterName,
  type CharacterProfile,
} from '../utils/characterConfig';
import { CharacterViewer3D } from './CharacterViewer3D';

interface CharacterCustomizerProps {
  profile: CharacterProfile;
  onChange: (next: CharacterProfile) => void;
  onBack: () => void;
  onLaunch: () => { ok: true } | { ok: false; error: string };
}

/**
 * Interface de personnalisation en MODE PAYSAGE divisée en 2 grandes parties :
 * - Gauche : véritable avatar 3D complet (tête aux pieds) avec rotation 360° temps réel.
 * - Droite : tous les réglages réels (Nom, Peau, Cheveux, Couleur, Hauteur, Morphologie, Âge) + LANCER LE JEU.
 */
export function CharacterCustomizer({
  profile,
  onChange,
  onBack,
  onLaunch,
}: CharacterCustomizerProps) {
  const [nameError, setNameError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const isMale = profile.gender === 'male';
  const heightLimits = HEIGHT_LIMITS[profile.gender];
  const skinOptions = isMale ? MALE_SKIN_TINTS : FEMALE_SKIN_TINTS;
  const activeSkin = isMale
    ? resolveMaleSkinTint(profile.skinToneId)
    : resolveFemaleSkinTint(profile.skinToneId);

  const update = <K extends keyof CharacterProfile>(key: K, value: CharacterProfile[K]) => {
    onChange({ ...profile, [key]: value });
  };

  const handleNameChange = (value: string) => {
    const trimmedForCheck = value.trim();
    if (nameError && trimmedForCheck.length >= 2) {
      setNameError(null);
    }
    update('name', value.slice(0, NAME_MAX_LENGTH));
  };

  const handleLaunchClick = () => {
    const check = validateCharacterName(profile.name);
    if (!check.valid) {
      setNameError(check.error);
      nameInputRef.current?.focus();
      return;
    }
    const result = onLaunch();
    if (!result.ok) {
      setNameError(result.error);
      nameInputRef.current?.focus();
    }
  };

  return (
    <main
      data-testid={`stage-customize-${profile.gender}`}
      aria-label={
        isMale
          ? 'Personnalisation du personnage masculin'
          : 'Personnalisation du personnage féminin'
      }
      className="fixed inset-0 bg-[#090a0e] text-white overflow-hidden grid grid-cols-1 landscape:grid-cols-[minmax(0,1.08fr)_minmax(310px,450px)] md:grid-cols-[minmax(0,1.15fr)_minmax(360px,460px)]"
    >
      {/* PARTIE GAUCHE : STUDIO 3D TEMPS RÉEL (tête aux pieds, rotation 360°) */}
      <section
        aria-label="Aperçu 3D de l’avatar"
        className="relative min-h-[42vh] landscape:min-h-0 md:min-h-0 h-full overflow-hidden border-b landscape:border-b-0 landscape:border-r md:border-b-0 md:border-r border-white/10"
      >
        <CharacterViewer3D profile={profile} />

        {/* Navigation retour + identité discrète VICE CITY */}
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 flex items-center gap-3">
          <button
            type="button"
            data-testid="back-to-select-btn"
            onClick={onBack}
            aria-label="Retourner au choix du personnage"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-black/70 hover:bg-black/90 border border-white/15 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour</span>
          </button>

          <span
            aria-label="VICE CITY"
            className="hidden sm:inline-block font-display font-bold tracking-[0.2em] text-sm text-transparent bg-clip-text select-none"
            style={{
              backgroundImage: 'linear-gradient(120deg, #38bdf8 0%, #a855f7 55%, #ec4899 100%)',
            }}
          >
            VICE CITY
          </span>
        </div>

        {/* Indicateur minimal du genre actif en haut à droite du viewport 3D */}
        <div className="pointer-events-none absolute top-3.5 right-4 z-10 text-right">
          <span className="font-display font-semibold tracking-[0.14em] text-xs uppercase text-slate-200/85">
            {isMale ? 'Masculin' : 'Féminin'}
          </span>
        </div>
      </section>

      {/* PARTIE DROITE : PANNEAU DE PERSONNALISATION */}
      <aside
        aria-label="Paramètres de personnalisation"
        className="flex flex-col min-h-0 h-full bg-[#101218] overflow-hidden"
      >
        {/* En-tête compact */}
        <header className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display font-bold tracking-[0.12em] text-sm sm:text-lg text-white">
              {isMale ? 'PERSONNAGE MASCULIN' : 'PERSONNAGE FÉMININ'}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-400">
              {isMale
                ? 'Modèle officiel VICE CITY · Identité visuelle préservée'
                : 'Modèle féminin officiel VICE CITY · Apparence originale préservée'}
            </p>
          </div>
        </header>

        {/* Liste des paramètres défilable */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-4 space-y-4">
          <div className="rounded-xl bg-[#151822] border border-white/10 px-3.5 py-2.5 text-[11px] sm:text-xs text-slate-300 leading-relaxed">
            {isMale
              ? 'Modèle masculin 3D (3d_scan_man_1.glb) chargé avec ses vêtements et cheveux d’origine intacts. Ajustez la couleur de peau, la taille, la morphologie, l’âge et le nom.'
              : 'Modèle féminin 3D officiel chargé avec ses vêtements, ses cheveux et ses bottes d’origine intacts. Ajustez la couleur de peau, la hauteur, la morphologie, l’âge et le nom.'}
          </div>
          {/* 1. Nom du personnage */}
          <div className="space-y-1.5">
            <label
              htmlFor={`character-name-${profile.gender}`}
              className="flex items-center justify-between text-xs font-medium tracking-wide text-slate-200"
            >
              <span>1. Nom du personnage</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                {profile.name.length}/{NAME_MAX_LENGTH}
              </span>
            </label>
            <input
              ref={nameInputRef}
              id={`character-name-${profile.gender}`}
              data-testid="character-name-input"
              type="text"
              maxLength={NAME_MAX_LENGTH}
              value={profile.name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={isMale ? 'Ex : Marcus Vance' : 'Ex : Elena Cross'}
              aria-invalid={nameError ? 'true' : 'false'}
              className={`w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#181b24] text-sm text-white placeholder:text-slate-500 border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] ${
                nameError
                  ? 'border-[#ff3e9d] ring-1 ring-[#ff3e9d]/60'
                  : 'border-white/14 focus:border-[#8b2cf5]'
              }`}
            />
            {nameError && (
              <p
                role="alert"
                data-testid="name-error"
                className="text-xs text-[#ff6fb5]"
              >
                {nameError}
              </p>
            )}
          </div>

          {/* 2. Couleur de peau (recoloration sélective préservant vêtements et cheveux) */}
          <fieldset className="space-y-2">
            <legend className="w-full flex items-center justify-between text-xs font-medium tracking-wide text-slate-200">
              <span>2. Couleur de peau</span>
              <span
                data-testid="skin-tone-readout"
                className="text-[11px] font-medium text-[#7dd3fc]"
              >
                {activeSkin.label}
              </span>
            </legend>
            <div className="grid grid-cols-7 gap-2">
              {skinOptions.map((opt) => {
                const selected = profile.skinToneId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`skin-tone-${opt.id}`}
                    aria-label={`Couleur de peau : ${opt.label}`}
                    aria-pressed={selected}
                    title={opt.label}
                    onClick={() => update('skinToneId', opt.id)}
                    className={`relative h-9 w-full rounded-lg border-2 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 ${
                      selected
                        ? 'border-[#38bdf8] scale-105 shadow-[0_0_12px_rgba(56,189,248,0.55)]'
                        : 'border-white/20 hover:border-white/60 hover:scale-[1.03]'
                    }`}
                    style={{ backgroundColor: opt.hex }}
                  >
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-1 rounded-[4px] border border-white/75 pointer-events-none"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 3. Hauteur de l'avatar */}
          <div className="space-y-1.5">
            <label
              htmlFor={`character-height-${profile.gender}`}
              className="flex items-center justify-between text-xs font-medium tracking-wide text-slate-200"
            >
              <span>{isMale ? '3. Taille' : '3. Hauteur'}</span>
              <span
                data-testid="height-readout"
                className="font-mono-num text-xs text-[#7dd3fc]"
              >
                {profile.heightCm} cm
              </span>
            </label>
            <input
              id={`character-height-${profile.gender}`}
              data-testid="height-slider"
              type="range"
              min={heightLimits.min}
              max={heightLimits.max}
              step={1}
              value={profile.heightCm}
              onChange={(e) => update('heightCm', Number(e.target.value))}
              className="vice-slider"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
              <span>{heightLimits.min} cm</span>
              <span>{heightLimits.max} cm</span>
            </div>
          </div>

          {/* 4. Morphologie de l'avatar */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium tracking-wide text-slate-200">
              4. Morphologie
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BODY_BUILDS.map((build) => {
                const selected = profile.buildId === build.id;
                const label = build.id === 'athletic' ? 'Originale' : build.label;
                return (
                  <button
                    key={build.id}
                    type="button"
                    data-testid={`build-${build.id}`}
                    aria-pressed={selected}
                    onClick={() => update('buildId', build.id)}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 ${
                      selected
                        ? 'bg-[#10253a] border-[#38bdf8] text-white shadow-[0_0_14px_rgba(0,180,255,0.35)]'
                        : 'bg-[#181b24] border-white/12 text-slate-300 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 5. Âge du personnage */}
          <div className="space-y-1.5">
            <label
              htmlFor={`character-age-${profile.gender}`}
              className="flex items-center justify-between text-xs font-medium tracking-wide text-slate-200"
            >
              <span>5. Âge</span>
              <span
                data-testid="age-readout"
                className="font-mono-num text-xs text-[#c084fc]"
              >
                {profile.age} ans
              </span>
            </label>
            <input
              id={`character-age-${profile.gender}`}
              data-testid="age-slider"
              type="range"
              min={AGE_LIMITS.min}
              max={AGE_LIMITS.max}
              step={1}
              value={profile.age}
              onChange={(e) => update('age', Number(e.target.value))}
              className="vice-slider"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
              <span>{AGE_LIMITS.min} ans</span>
              <span>{AGE_LIMITS.max} ans</span>
            </div>
          </div>
        </div>

        {/* Bouton principal ENTRER DANS LE JEU */}
        <footer className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 border-t border-white/10 bg-[#0d0f15]">
          <button
            type="button"
            data-testid="launch-game-btn"
            onClick={handleLaunchClick}
            className="vice-enter-button w-full min-h-[48px] sm:min-h-[52px] px-6 py-3 rounded-xl inline-flex items-center justify-center gap-2 font-display font-bold tracking-[0.16em] text-sm sm:text-base text-white border border-white/20 cursor-pointer shadow-[0_0_24px_rgba(139,44,245,0.38)]"
          >
            <span>ENTRER DANS LE JEU</span>
            <ChevronRight aria-hidden="true" className="w-4 h-4" />
          </button>
        </footer>
      </aside>
    </main>
  );
}
