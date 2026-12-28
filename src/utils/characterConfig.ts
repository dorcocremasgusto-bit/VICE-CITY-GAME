export type CharacterGender = 'male' | 'female';

export type BodyBuildId = 'slim' | 'athletic' | 'muscular' | 'heavy';

export interface SkinToneOption {
  id: string;
  label: string;
  hex: string;
  shadowHex: string;
  lipHex: string;
}

export interface MaleTintOption {
  id: string;
  label: string;
  hex: string;
  tintHex: string;
  gain?: number;
}

export interface HairColorOption {
  id: string;
  label: string;
  hex: string;
  sheenHex: string;
}

export interface HairStyleOption {
  id: string;
  label: string;
}

export interface BodyBuildOption {
  id: BodyBuildId;
  label: string;
  shoulderScale: number;
  chestScale: number;
  waistScale: number;
  hipScale: number;
  limbScale: number;
}

export interface CharacterProfile {
  gender: CharacterGender;
  name: string;
  skinToneId: string;
  hairStyleId: string;
  hairColorId: string;
  heightCm: number;
  buildId: BodyBuildId;
  age: number;
}

export interface FinalizedCharacter extends CharacterProfile {
  savedAtIso: string;
}

export const SKIN_TONES: readonly SkinToneOption[] = [
  { id: 'porcelain', label: 'Très claire', hex: '#f1d1be', shadowHex: '#c99c85', lipHex: '#c97d76' },
  { id: 'ivory', label: 'Claire', hex: '#e4b898', shadowHex: '#ba8868', lipHex: '#b96f68' },
  { id: 'olive', label: 'Médium', hex: '#c8956e', shadowHex: '#9c6c4a', lipHex: '#9e5d56' },
  { id: 'amber', label: 'Hâlée', hex: '#ad7750', shadowHex: '#805233', lipHex: '#834b46' },
  { id: 'chestnut', label: 'Caramel', hex: '#945b39', shadowHex: '#693d23', lipHex: '#734036' },
  { id: 'mocha', label: 'Foncée', hex: '#6c4028', shadowHex: '#482817', lipHex: '#59312a' },
  { id: 'ebony', label: 'Très foncée', hex: '#4a2c1c', shadowHex: '#2f1a10', lipHex: '#432520' },
];

export const HAIR_COLORS: readonly HairColorOption[] = [
  { id: 'noir', label: 'Noir intense', hex: '#14151a', sheenHex: '#2f3445' },
  { id: 'espresso', label: 'Brun foncé', hex: '#2e1f18', sheenHex: '#4a3529' },
  { id: 'chestnut', label: 'Châtain', hex: '#5d3a24', sheenHex: '#875a3d' },
  { id: 'blonde', label: 'Blond doré', hex: '#c9a15d', sheenHex: '#e5c686' },
  { id: 'auburn', label: 'Roux cuivré', hex: '#8b3722', sheenHex: '#b5563b' },
  { id: 'platinum', label: 'Platine', hex: '#cfd4dc', sheenHex: '#eef2f6' },
  { id: 'midnight', label: 'Bleu nuit', hex: '#1f3668', sheenHex: '#3b82f6' },
  { id: 'violet', label: 'Reflet violet', hex: '#4c266f', sheenHex: '#a855f7' },
];

export const MALE_SKIN_TINTS: readonly MaleTintOption[] = [
  { id: 'original', label: 'Originale', hex: '#c89b7a', tintHex: '#ffffff' },
  { id: 'light', label: 'Plus claire', hex: '#edd1be', tintHex: '#fff5ee' },
  { id: 'golden', label: 'Dorée', hex: '#d9a474', tintHex: '#ffebcf' },
  { id: 'olive', label: 'Médium', hex: '#b8855f', tintHex: '#e6cbb4' },
  { id: 'tan', label: 'Hâlée', hex: '#996a48', tintHex: '#c8a388' },
  { id: 'deep', label: 'Foncée', hex: '#6f482f', tintHex: '#9c7860' },
  { id: 'ebony', label: 'Très foncée', hex: '#4b2f1f', tintHex: '#735645' },
];

export const MALE_HAIR_TINTS: readonly MaleTintOption[] = [
  { id: 'original', label: 'Originale', hex: '#2f2723', tintHex: '#ffffff', gain: 1.0 },
  { id: 'noir', label: 'Noir intense', hex: '#14151a', tintHex: '#3c404a', gain: 1.0 },
  { id: 'espresso', label: 'Brun foncé', hex: '#3d281f', tintHex: '#9d745f', gain: 1.35 },
  { id: 'chestnut', label: 'Châtain', hex: '#6c452d', tintHex: '#c8875a', gain: 2.2 },
  { id: 'blonde', label: 'Blond doré', hex: '#c8a35f', tintHex: '#f5cc7a', gain: 3.6 },
  { id: 'auburn', label: 'Roux cuivré', hex: '#8e3d28', tintHex: '#e06443', gain: 3.0 },
  { id: 'platinum', label: 'Platine', hex: '#cfd4dc', tintHex: '#eef2f8', gain: 4.1 },
  { id: 'midnight', label: 'Bleu nuit', hex: '#25437d', tintHex: '#4f88e8', gain: 3.1 },
  { id: 'violet', label: 'Reflet violet', hex: '#5d328a', tintHex: '#b36cf2', gain: 3.2 },
];

export const MALE_OFFICIAL_HAIR_STYLE = 'glb_official';
export const MALE_OFFICIAL_HAIR_COLOR = 'original';

export const MALE_HAIR_STYLES: readonly HairStyleOption[] = [
  { id: 'glb_official', label: 'Modèle GLB officiel' },
];

export const FEMALE_SKIN_TINTS: readonly MaleTintOption[] = [
  { id: 'original', label: 'Originale', hex: '#c89572', tintHex: '#ffffff', gain: 1.0 },
  { id: 'light', label: 'Plus claire', hex: '#eed2bf', tintHex: '#fff4ec', gain: 1.18 },
  { id: 'golden', label: 'Dorée', hex: '#dca474', tintHex: '#ffe6c2', gain: 1.08 },
  { id: 'olive', label: 'Médium', hex: '#b6835c', tintHex: '#dfbfa5', gain: 0.94 },
  { id: 'tan', label: 'Hâlée', hex: '#976644', tintHex: '#c49678', gain: 0.86 },
  { id: 'deep', label: 'Foncée', hex: '#6f472e', tintHex: '#9d7055', gain: 0.78 },
  { id: 'ebony', label: 'Très foncée', hex: '#4b2f1f', tintHex: '#734f3b', gain: 0.68 },
];

export const FEMALE_OFFICIAL_HAIR_STYLE = 'glb_official';
export const FEMALE_OFFICIAL_HAIR_COLOR = 'original';

export const FEMALE_HAIR_STYLES: readonly HairStyleOption[] = [
  { id: 'glb_official', label: 'Modèle GLB officiel' },
];

export const BODY_BUILDS: readonly BodyBuildOption[] = [
  {
    id: 'slim',
    label: 'Mince',
    shoulderScale: 0.9,
    chestScale: 0.88,
    waistScale: 0.85,
    hipScale: 0.91,
    limbScale: 0.86,
  },
  {
    id: 'athletic',
    label: 'Athlétique',
    shoulderScale: 1.0,
    chestScale: 1.0,
    waistScale: 0.94,
    hipScale: 0.98,
    limbScale: 1.0,
  },
  {
    id: 'muscular',
    label: 'Sculpté',
    shoulderScale: 1.14,
    chestScale: 1.13,
    waistScale: 1.02,
    hipScale: 1.04,
    limbScale: 1.15,
  },
  {
    id: 'heavy',
    label: 'Robuste',
    shoulderScale: 1.12,
    chestScale: 1.18,
    waistScale: 1.24,
    hipScale: 1.18,
    limbScale: 1.18,
  },
];

export const HEIGHT_LIMITS: Readonly<Record<CharacterGender, { min: number; max: number; default: number }>> = {
  male: { min: 162, max: 198, default: 182 },
  female: { min: 152, max: 188, default: 170 },
};

export const AGE_LIMITS = {
  min: 18,
  max: 65,
  default: 26,
} as const;

export const NAME_MAX_LENGTH = 24;

export const STORAGE_KEYS = {
  maleDraft: 'vice_city_v2_character_male',
  femaleDraft: 'vice_city_v2_character_female',
  activeCharacter: 'vice_city_v2_active_character',
} as const;

export function getHairStylesForGender(gender: CharacterGender): readonly HairStyleOption[] {
  return gender === 'male' ? MALE_HAIR_STYLES : FEMALE_HAIR_STYLES;
}

export function createDefaultCharacter(gender: CharacterGender): CharacterProfile {
  return {
    gender,
    name: '',
    skinToneId: 'original',
    hairStyleId: gender === 'male' ? MALE_OFFICIAL_HAIR_STYLE : FEMALE_OFFICIAL_HAIR_STYLE,
    hairColorId: gender === 'male' ? MALE_OFFICIAL_HAIR_COLOR : FEMALE_OFFICIAL_HAIR_COLOR,
    heightCm: HEIGHT_LIMITS[gender].default,
    buildId: 'athletic',
    age: gender === 'male' ? 24 : AGE_LIMITS.default,
  };
}

export function clampHeightForGender(heightCm: number, gender: CharacterGender): number {
  const limits = HEIGHT_LIMITS[gender];
  if (!Number.isFinite(heightCm)) return limits.default;
  return Math.round(Math.min(limits.max, Math.max(limits.min, heightCm)));
}

export function clampAge(age: number): number {
  if (!Number.isFinite(age)) return AGE_LIMITS.default;
  return Math.round(Math.min(AGE_LIMITS.max, Math.max(AGE_LIMITS.min, age)));
}

export interface NameValidationResult {
  valid: boolean;
  trimmed: string;
  error: string | null;
}

/**
 * Valide le nom du personnage avant de permettre le lancement du jeu.
 */
export function validateCharacterName(rawName: string): NameValidationResult {
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      trimmed: '',
      error: 'Veuillez saisir un nom pour votre personnage.',
    };
  }
  if (trimmed.length < 2) {
    return {
      valid: false,
      trimmed,
      error: 'Le nom doit contenir au moins 2 caractères.',
    };
  }
  if (trimmed.length > NAME_MAX_LENGTH) {
    return {
      valid: false,
      trimmed: trimmed.slice(0, NAME_MAX_LENGTH),
      error: `Le nom ne peut pas dépasser ${NAME_MAX_LENGTH} caractères.`,
    };
  }
  return { valid: true, trimmed, error: null };
}

export function resolveSkinTone(skinToneId: string): SkinToneOption {
  return SKIN_TONES.find((s) => s.id === skinToneId) ?? SKIN_TONES[2];
}

export function resolveMaleSkinTint(skinToneId: string): MaleTintOption {
  return MALE_SKIN_TINTS.find((s) => s.id === skinToneId) ?? MALE_SKIN_TINTS[0];
}

export function resolveFemaleSkinTint(skinToneId: string): MaleTintOption {
  return FEMALE_SKIN_TINTS.find((s) => s.id === skinToneId) ?? FEMALE_SKIN_TINTS[0];
}

export function resolveHairColor(hairColorId: string): HairColorOption {
  return HAIR_COLORS.find((h) => h.id === hairColorId) ?? HAIR_COLORS[0];
}

export function resolveMaleHairTint(hairColorId: string): MaleTintOption {
  return MALE_HAIR_TINTS.find((h) => h.id === hairColorId) ?? MALE_HAIR_TINTS[0];
}

export function resolveBodyBuild(buildId: BodyBuildId): BodyBuildOption {
  return BODY_BUILDS.find((b) => b.id === buildId) ?? BODY_BUILDS[1];
}

/**
 * Normalise un profil partiel ou issu de localStorage pour garantir des valeurs sûres.
 */
export function sanitizeCharacterProfile(
  gender: CharacterGender,
  raw: unknown,
): CharacterProfile {
  const fallback = createDefaultCharacter(gender);
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const candidate = raw as Partial<CharacterProfile>;
  const skinToneId =
    gender === 'male'
      ? MALE_SKIN_TINTS.some((s) => s.id === candidate.skinToneId)
        ? (candidate.skinToneId as string)
        : fallback.skinToneId
      : FEMALE_SKIN_TINTS.some((s) => s.id === candidate.skinToneId)
        ? (candidate.skinToneId as string)
        : fallback.skinToneId;
  const hairStyleId =
    gender === 'male' ? MALE_OFFICIAL_HAIR_STYLE : FEMALE_OFFICIAL_HAIR_STYLE;
  const hairColorId =
    gender === 'male'
      ? MALE_HAIR_TINTS.some((h) => h.id === candidate.hairColorId)
        ? (candidate.hairColorId as string)
        : fallback.hairColorId
      : FEMALE_OFFICIAL_HAIR_COLOR;
  const buildId = BODY_BUILDS.some((b) => b.id === candidate.buildId)
    ? (candidate.buildId as BodyBuildId)
    : fallback.buildId;
  const name =
    typeof candidate.name === 'string' ? candidate.name.slice(0, NAME_MAX_LENGTH) : '';

  return {
    gender,
    name,
    skinToneId,
    hairStyleId,
    hairColorId,
    heightCm: clampHeightForGender(Number(candidate.heightCm), gender),
    buildId,
    age: clampAge(Number(candidate.age)),
  };
}

export function loadDraftCharacter(gender: CharacterGender): CharacterProfile {
  if (typeof window === 'undefined') {
    return createDefaultCharacter(gender);
  }
  try {
    const key = gender === 'male' ? STORAGE_KEYS.maleDraft : STORAGE_KEYS.femaleDraft;
    const raw = window.localStorage.getItem(key);
    if (!raw) return createDefaultCharacter(gender);
    return sanitizeCharacterProfile(gender, JSON.parse(raw));
  } catch {
    return createDefaultCharacter(gender);
  }
}

export function saveDraftCharacter(profile: CharacterProfile): void {
  if (typeof window === 'undefined') return;
  try {
    const key =
      profile.gender === 'male' ? STORAGE_KEYS.maleDraft : STORAGE_KEYS.femaleDraft;
    window.localStorage.setItem(key, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function finalizeAndSaveCharacter(
  profile: CharacterProfile,
  timestampMs: number = Date.now(),
): { ok: true; character: FinalizedCharacter } | { ok: false; error: string } {
  const validation = validateCharacterName(profile.name);
  if (!validation.valid) {
    return { ok: false, error: validation.error ?? 'Nom invalide.' };
  }
  const finalized: FinalizedCharacter = {
    ...sanitizeCharacterProfile(profile.gender, profile),
    name: validation.trimmed,
    savedAtIso: new Date(timestampMs).toISOString(),
  };
  saveDraftCharacter(finalized);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEYS.activeCharacter, JSON.stringify(finalized));
    } catch {
      // Ignore storage quota errors
    }
  }
  return { ok: true, character: finalized };
}
