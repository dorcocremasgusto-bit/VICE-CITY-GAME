import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultCharacter } from './characterConfig';
import { sanitizeGameSettings, DEFAULT_GAME_SETTINGS } from './gameSettings';
import {
  DELETE_CONFIRM_WORD,
  VICE_CITY_ID_LENGTH,
  VICE_CITY_ID_REGEX,
  canDeleteAccount,
  createOrUpdateAccountWithCharacter,
  generateUniqueViceCityId,
  sanitizePlayerAccount,
} from './playerAccount';

test('generateUniqueViceCityId génère exactement 9 caractères uniques mêlant majuscules et chiffres', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const id = generateUniqueViceCityId(seen);
    assert.equal(id.length, VICE_CITY_ID_LENGTH);
    assert.match(id, VICE_CITY_ID_REGEX);
    assert.match(id, /[A-Z]/);
    assert.match(id, /[0-9]/);
    assert.equal(seen.has(id), false);
    seen.add(id);
  }
});

test('un nouveau compte démarre toujours au niveau 1 avec 0 pièce et 0 diamant', () => {
  const char = {
    ...createDefaultCharacter('male'),
    name: 'Kenzo Vance',
    savedAtIso: '2026-12-25T10:00:00.000Z',
  };
  const account = createOrUpdateAccountWithCharacter(null, char, new Set(), 1_700_000_000_000);

  assert.equal(account.level, 1);
  assert.equal(account.coins, 0);
  assert.equal(account.diamonds, 0);
  assert.match(account.viceCityId, VICE_CITY_ID_REGEX);
  assert.equal(account.character.name, 'Kenzo Vance');
});

test('la mise à jour du personnage préserve strictement ID unique, niveau, soldes et date de création', () => {
  const initialChar = {
    ...createDefaultCharacter('female'),
    name: 'Elena Cross',
    savedAtIso: '2026-12-25T10:00:00.000Z',
  };
  const created = createOrUpdateAccountWithCharacter(
    null,
    initialChar,
    new Set(),
    1_700_000_000_000,
  );
  const existing = { ...created, level: 4, coins: 250, diamonds: 12 };

  const updatedChar = {
    ...createDefaultCharacter('male'),
    name: 'Marcus Vance',
    savedAtIso: '2026-12-25T12:00:00.000Z',
  };
  const updated = createOrUpdateAccountWithCharacter(
    existing,
    updatedChar,
    new Set([created.viceCityId]),
    1_700_005_000_000,
  );

  assert.equal(updated.viceCityId, created.viceCityId);
  assert.equal(updated.createdAtIso, created.createdAtIso);
  assert.equal(updated.level, 4);
  assert.equal(updated.coins, 250);
  assert.equal(updated.diamonds, 12);
  assert.equal(updated.character.name, 'Marcus Vance');
  assert.equal(updated.character.gender, 'male');
});

test('canDeleteAccount exige la double confirmation explicite', () => {
  assert.equal(canDeleteAccount(false, DELETE_CONFIRM_WORD), false);
  assert.equal(canDeleteAccount(true, ''), false);
  assert.equal(canDeleteAccount(true, 'NON'), false);
  assert.equal(canDeleteAccount(true, 'supprimer'), true);
  assert.equal(canDeleteAccount(true, '  SUPPRIMER  '), true);
});

test('sanitizePlayerAccount rejette les soldes négatifs et les identifiants invalides', () => {
  assert.equal(sanitizePlayerAccount({ viceCityId: 'SHORT', accountId: 'abc123' }), null);

  const sanitized = sanitizePlayerAccount({
    accountId: 'acct_valid_1',
    viceCityId: 'VC7K29P4Q',
    character: {
      gender: 'male',
      name: 'Alex',
      heightCm: 185,
      age: 28,
      buildId: 'athletic',
      skinToneId: 'original',
      hairColorId: 'original',
      hairStyleId: 'glb_official',
      savedAtIso: '2026-12-25T10:00:00.000Z',
    },
    level: -3,
    coins: -500,
    diamonds: Number.NaN,
    createdAtIso: '2026-12-25T10:00:00.000Z',
  });

  assert.ok(sanitized);
  assert.equal(sanitized.level, 1);
  assert.equal(sanitized.coins, 0);
  assert.equal(sanitized.diamonds, 0);
});

test('sanitizeGameSettings borne toutes les valeurs numériques proprement', () => {
  const s = sanitizeGameSettings({
    graphicsQuality: 'ultra',
    resolutionScale: 2,
    brightness: 200,
    masterVolume: -15,
    cameraSensitivity: 5,
    invertX: true,
  });

  assert.equal(s.graphicsQuality, DEFAULT_GAME_SETTINGS.graphicsQuality);
  assert.equal(s.resolutionScale, 1.0);
  assert.equal(s.brightness, 130);
  assert.equal(s.masterVolume, 0);
  assert.equal(s.cameraSensitivity, 1.8);
  assert.equal(s.invertX, true);
  assert.equal(s.invertY, false);
});
