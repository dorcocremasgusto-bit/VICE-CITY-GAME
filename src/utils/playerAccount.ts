import {
  STORAGE_KEYS,
  sanitizeCharacterProfile,
  type FinalizedCharacter,
} from './characterConfig';

export const ACCOUNT_STORAGE_KEYS = {
  account: 'vice_city_v1_player_account',
  usedIds: 'vice_city_v1_used_ids',
  signedOut: 'vice_city_v1_signed_out',
} as const;

export const VICE_CITY_ID_LENGTH = 9;
export const VICE_CITY_ID_REGEX = /^[A-Z0-9]{9}$/;
export const DELETE_CONFIRM_WORD = 'SUPPRIMER';

// Alphabet sans caractères ambigus (pas de 0/O ni 1/I)
const ID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ID_DIGITS = '23456789';
const ID_POOL = `${ID_LETTERS}${ID_DIGITS}`;

export interface PlayerProgress {
  chapter: string;
  missionsCompleted: number;
  playtimeMinutes: number;
  spawnPoint: string;
}

export interface PlayerAccount {
  accountId: string;
  viceCityId: string;
  character: FinalizedCharacter;
  level: number;
  coins: number;
  diamonds: number;
  createdAtIso: string;
  updatedAtIso: string;
  progress: PlayerProgress;
  storageMode: 'local';
}

function defaultRandomByte(): number {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    const arr = new Uint8Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0];
  }
  return Math.floor(Math.random() * 256);
}

/**
 * Génère un identifiant unique VICE CITY de exactement 9 caractères
 * (lettres majuscules + chiffres, préfixe VC) et garantit son unicité
 * face au registre fourni.
 */
export function generateUniqueViceCityId(
  existingIds: ReadonlySet<string>,
  randomByte: () => number = defaultRandomByte,
): string {
  for (let attempt = 0; attempt < 500; attempt++) {
    let body = '';
    let hasDigit = false;
    let hasExtraLetter = false;

    for (let i = 0; i < 7; i++) {
      const ch = ID_POOL[randomByte() % ID_POOL.length];
      if (ID_DIGITS.includes(ch)) hasDigit = true;
      if (ID_LETTERS.includes(ch)) hasExtraLetter = true;
      body += ch;
    }

    // Garantit un mélange explicite de lettres majuscules et de chiffres
    if (!hasDigit) {
      const pos = randomByte() % 7;
      body =
        body.slice(0, pos) +
        ID_DIGITS[randomByte() % ID_DIGITS.length] +
        body.slice(pos + 1);
    }
    if (!hasExtraLetter) {
      const pos = (randomByte() + 1) % 7;
      body =
        body.slice(0, pos) +
        ID_LETTERS[randomByte() % ID_LETTERS.length] +
        body.slice(pos + 1);
    }

    const candidate = `VC${body}`;
    if (VICE_CITY_ID_REGEX.test(candidate) && !existingIds.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Impossible de générer un identifiant unique.');
}

function generateAccountId(): string {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `acct_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isValidViceCityId(value: unknown): value is string {
  return typeof value === 'string' && VICE_CITY_ID_REGEX.test(value);
}

/**
 * Crée un nouveau compte (niveau 1, 0 pièces, 0 diamants, ID unique 9 chars)
 * ou met à jour le personnage d'un compte existant sans JAMAIS altérer ses soldes,
 * son niveau, sa date de création ni son identifiant unique.
 */
export function createOrUpdateAccountWithCharacter(
  existing: PlayerAccount | null,
  character: FinalizedCharacter,
  existingIds: ReadonlySet<string>,
  timestampMs: number = Date.now(),
  randomByte: () => number = defaultRandomByte,
): PlayerAccount {
  const nowIso = new Date(timestampMs).toISOString();

  if (existing) {
    return {
      ...existing,
      character,
      updatedAtIso: nowIso,
      // Protection explicite : jamais de réinitialisation ni de modification client
      accountId: existing.accountId,
      viceCityId: existing.viceCityId,
      level: existing.level,
      coins: existing.coins,
      diamonds: existing.diamonds,
      createdAtIso: existing.createdAtIso,
      progress: { ...existing.progress },
      storageMode: 'local',
    };
  }

  return {
    accountId: generateAccountId(),
    viceCityId: generateUniqueViceCityId(existingIds, randomByte),
    character,
    level: 1,
    coins: 0,
    diamonds: 0,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    progress: {
      chapter: 'Prologue',
      missionsCompleted: 0,
      playtimeMinutes: 0,
      spawnPoint: 'Baie de Vice City — Esplanade',
    },
    storageMode: 'local',
  };
}

export function sanitizePlayerAccount(raw: unknown): PlayerAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidViceCityId(obj.viceCityId)) return null;
  if (typeof obj.accountId !== 'string' || obj.accountId.trim().length < 4) return null;
  if (!obj.character || typeof obj.character !== 'object') return null;

  const charRaw = obj.character as Record<string, unknown>;
  const gender = charRaw.gender === 'female' ? 'female' : charRaw.gender === 'male' ? 'male' : null;
  if (!gender) return null;

  const cleanProfile = sanitizeCharacterProfile(gender, charRaw);
  if (cleanProfile.name.trim().length < 2) return null;

  const savedAtIso =
    typeof charRaw.savedAtIso === 'string' && !Number.isNaN(Date.parse(charRaw.savedAtIso))
      ? charRaw.savedAtIso
      : new Date().toISOString();

  const createdAtIso =
    typeof obj.createdAtIso === 'string' && !Number.isNaN(Date.parse(obj.createdAtIso))
      ? obj.createdAtIso
      : savedAtIso;

  const updatedAtIso =
    typeof obj.updatedAtIso === 'string' && !Number.isNaN(Date.parse(obj.updatedAtIso))
      ? obj.updatedAtIso
      : createdAtIso;

  const level =
    typeof obj.level === 'number' && Number.isFinite(obj.level) && obj.level >= 1
      ? Math.floor(obj.level)
      : 1;
  const coins =
    typeof obj.coins === 'number' && Number.isFinite(obj.coins) && obj.coins >= 0
      ? Math.floor(obj.coins)
      : 0;
  const diamonds =
    typeof obj.diamonds === 'number' && Number.isFinite(obj.diamonds) && obj.diamonds >= 0
      ? Math.floor(obj.diamonds)
      : 0;

  const pRaw = obj.progress && typeof obj.progress === 'object'
    ? (obj.progress as Record<string, unknown>)
    : {};

  return {
    accountId: obj.accountId,
    viceCityId: obj.viceCityId,
    character: {
      ...cleanProfile,
      name: cleanProfile.name.trim(),
      savedAtIso,
    },
    level,
    coins,
    diamonds,
    createdAtIso,
    updatedAtIso,
    progress: {
      chapter:
        typeof pRaw.chapter === 'string' && pRaw.chapter.trim().length > 0
          ? pRaw.chapter.slice(0, 64)
          : 'Prologue',
      missionsCompleted:
        typeof pRaw.missionsCompleted === 'number' &&
        Number.isFinite(pRaw.missionsCompleted) &&
        pRaw.missionsCompleted >= 0
          ? Math.floor(pRaw.missionsCompleted)
          : 0,
      playtimeMinutes:
        typeof pRaw.playtimeMinutes === 'number' &&
        Number.isFinite(pRaw.playtimeMinutes) &&
        pRaw.playtimeMinutes >= 0
          ? Math.floor(pRaw.playtimeMinutes)
          : 0,
      spawnPoint:
        typeof pRaw.spawnPoint === 'string' && pRaw.spawnPoint.trim().length > 0
          ? pRaw.spawnPoint.slice(0, 80)
          : 'Baie de Vice City — Esplanade',
    },
    storageMode: 'local',
  };
}

export function getUsedViceCityIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEYS.usedIds);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter(isValidViceCityId));
  } catch {
    return new Set();
  }
}

function recordUsedViceCityId(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    const ids = getUsedViceCityIds();
    ids.add(id);
    window.localStorage.setItem(ACCOUNT_STORAGE_KEYS.usedIds, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedAccount(): PlayerAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEYS.account);
    if (!raw) return null;
    return sanitizePlayerAccount(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function savePlayerAccount(account: PlayerAccount): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCOUNT_STORAGE_KEYS.account, JSON.stringify(account));
    window.localStorage.setItem(ACCOUNT_STORAGE_KEYS.signedOut, 'false');
    recordUsedViceCityId(account.viceCityId);
  } catch {
    // Ignore storage quota errors
  }
}

export function isSessionSignedOut(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ACCOUNT_STORAGE_KEYS.signedOut) === 'true';
  } catch {
    return false;
  }
}

export function signOutAccountSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCOUNT_STORAGE_KEYS.signedOut, 'true');
  } catch {
    // Ignore
  }
}

export function resumeAccountSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCOUNT_STORAGE_KEYS.signedOut, 'false');
  } catch {
    // Ignore
  }
}

/**
 * Vérifie strictement la double confirmation avant de supprimer définitivement le compte.
 */
export function canDeleteAccount(acknowledged: boolean, confirmInput: string): boolean {
  return acknowledged && confirmInput.trim().toUpperCase() === DELETE_CONFIRM_WORD;
}

export function deletePlayerAccountPermanently(
  acknowledged: boolean,
  confirmInput: string,
): { ok: true } | { ok: false; error: string } {
  if (!canDeleteAccount(acknowledged, confirmInput)) {
    return {
      ok: false,
      error: `Veuillez cocher la confirmation et saisir ${DELETE_CONFIRM_WORD} pour supprimer définitivement votre compte.`,
    };
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ACCOUNT_STORAGE_KEYS.account);
      window.localStorage.removeItem(ACCOUNT_STORAGE_KEYS.signedOut);
      window.localStorage.removeItem(STORAGE_KEYS.activeCharacter);
      window.localStorage.removeItem(STORAGE_KEYS.maleDraft);
      window.localStorage.removeItem(STORAGE_KEYS.femaleDraft);
    } catch {
      // Ignore
    }
  }
  return { ok: true };
}
