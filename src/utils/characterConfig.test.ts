import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGE_LIMITS,
  FEMALE_OFFICIAL_HAIR_COLOR,
  FEMALE_OFFICIAL_HAIR_STYLE,
  HEIGHT_LIMITS,
  MALE_OFFICIAL_HAIR_COLOR,
  MALE_OFFICIAL_HAIR_STYLE,
  clampAge,
  clampHeightForGender,
  createDefaultCharacter,
  finalizeAndSaveCharacter,
  getHairStylesForGender,
  sanitizeCharacterProfile,
  validateCharacterName,
} from './characterConfig';

test('les profils masculin et féminin ont des valeurs par défaut indépendantes', () => {
  const male = createDefaultCharacter('male');
  const female = createDefaultCharacter('female');

  assert.equal(male.gender, 'male');
  assert.equal(female.gender, 'female');
  assert.equal(male.hairStyleId, MALE_OFFICIAL_HAIR_STYLE);
  assert.equal(male.hairColorId, MALE_OFFICIAL_HAIR_COLOR);
  assert.equal(male.skinToneId, 'original');
  assert.equal(female.hairStyleId, FEMALE_OFFICIAL_HAIR_STYLE);
  assert.equal(female.hairColorId, FEMALE_OFFICIAL_HAIR_COLOR);
  assert.equal(female.skinToneId, 'original');
  assert.notEqual(male.heightCm, female.heightCm);
  assert.equal(male.name, '');
  assert.equal(female.name, '');
  assert.equal(getHairStylesForGender('male').length, 1);
  assert.equal(getHairStylesForGender('female').length, 1);
});

test('la validation du nom empêche le lancement si vide, espaces ou trop court', () => {
  assert.equal(validateCharacterName('').valid, false);
  assert.equal(validateCharacterName('    ').valid, false);
  assert.equal(validateCharacterName('A').valid, false);

  const valid = validateCharacterName('  Marcus Vance  ');
  assert.equal(valid.valid, true);
  assert.equal(valid.trimmed, 'Marcus Vance');
  assert.equal(valid.error, null);
});

test('la hauteur et lâge sont strictement bornés selon le genre', () => {
  assert.equal(clampHeightForGender(120, 'male'), HEIGHT_LIMITS.male.min);
  assert.equal(clampHeightForGender(230, 'male'), HEIGHT_LIMITS.male.max);
  assert.equal(clampHeightForGender(120, 'female'), HEIGHT_LIMITS.female.min);
  assert.equal(clampHeightForGender(230, 'female'), HEIGHT_LIMITS.female.max);
  assert.equal(clampAge(10), AGE_LIMITS.min);
  assert.equal(clampAge(99), AGE_LIMITS.max);
  assert.equal(clampAge(Number.NaN), AGE_LIMITS.default);
});

test('sanitizeCharacterProfile rejette les valeurs corrompues sans planter', () => {
  const clean = sanitizeCharacterProfile('female', {
    name: 'Elena',
    skinToneId: 'unknown',
    hairStyleId: 'quiff',
    hairColorId: 'violet',
    heightCm: 300,
    buildId: 'giant',
    age: 34,
  });

  assert.equal(clean.gender, 'female');
  assert.equal(clean.name, 'Elena');
  assert.equal(clean.skinToneId, 'original');
  assert.equal(clean.hairStyleId, FEMALE_OFFICIAL_HAIR_STYLE);
  assert.equal(clean.hairColorId, FEMALE_OFFICIAL_HAIR_COLOR);
  assert.equal(clean.heightCm, HEIGHT_LIMITS.female.max);
  assert.equal(clean.buildId, 'athletic');
  assert.equal(clean.age, 34);

  const femaleTinted = sanitizeCharacterProfile('female', {
    name: 'Elena',
    skinToneId: 'tan',
  });
  assert.equal(femaleTinted.skinToneId, 'tan');
});

test('sanitizeCharacterProfile verrouille le modèle GLB officiel masculin et valide ses teintes compatibles', () => {
  const locked = sanitizeCharacterProfile('male', {
    name: 'Jayden',
    skinToneId: 'deep',
    hairStyleId: 'quiff',
    hairColorId: 'blonde',
    heightCm: 190,
    buildId: 'muscular',
    age: 31,
  });

  assert.equal(locked.gender, 'male');
  assert.equal(locked.name, 'Jayden');
  assert.equal(locked.skinToneId, 'deep');
  assert.equal(locked.hairStyleId, MALE_OFFICIAL_HAIR_STYLE);
  assert.equal(locked.hairColorId, 'blonde');
  assert.equal(locked.heightCm, 190);
  assert.equal(locked.buildId, 'muscular');
  assert.equal(locked.age, 31);

  const invalidTint = sanitizeCharacterProfile('male', {
    skinToneId: 'chestnut', // id ancien non compatible
    hairColorId: 'invalid',
  });
  assert.equal(invalidTint.skinToneId, 'original');
  assert.equal(invalidTint.hairColorId, 'original');
});

test('finalizeAndSaveCharacter bloque sans nom et transmet le profil valide avec horodatage', () => {
  const male = createDefaultCharacter('male');
  const blocked = finalizeAndSaveCharacter(male);
  assert.equal(blocked.ok, false);

  const ok = finalizeAndSaveCharacter({ ...male, name: '  Alex Reyes  ', age: 29 }, 1_700_000_000_000);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.character.name, 'Alex Reyes');
    assert.equal(ok.character.gender, 'male');
    assert.equal(ok.character.age, 29);
    assert.equal(ok.character.savedAtIso, new Date(1_700_000_000_000).toISOString());
  }
});
