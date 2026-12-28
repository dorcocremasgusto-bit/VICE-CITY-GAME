import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRIDGES,
  CHANNEL_MAX_Z,
  CHANNEL_MIN_Z,
  DISTRICTS,
  PLAYER_SPAWN,
  computeSafeCameraPosition,
  generateCityLayout,
  getBridgeAt,
  getDistrictAt,
  getGroundHeightAt,
  isWaterAt,
  resolveWorldMovement,
} from './openWorldData';

test('la carte contient exactement les 7 quartiers demandés', () => {
  const names = DISTRICTS.map((d) => d.name);
  assert.equal(names.length, 7);
  for (const expected of [
    'Port maritime',
    'Vieille Ville',
    'Centre-Ville',
    'Quartier des plaisirs',
    'Parc technologique',
    'Zone industrielle',
    'Résidentiel',
  ]) {
    assert.ok(names.includes(expected), `Quartier manquant : ${expected}`);
  }
});

test('getDistrictAt retourne le bon quartier pour chaque zone clé', () => {
  assert.equal(getDistrictAt(0, 0).name, 'Centre-Ville');
  assert.equal(getDistrictAt(-130, 0).name, 'Vieille Ville');
  assert.equal(getDistrictAt(130, 0).name, 'Parc technologique');
  assert.equal(getDistrictAt(-130, -130).name, 'Zone industrielle');
  assert.equal(getDistrictAt(100, -130).name, 'Résidentiel');
  assert.equal(getDistrictAt(-110, 145).name, 'Port maritime');
  assert.equal(getDistrictAt(110, 145).name, 'Quartier des plaisirs');
});

test('les 3 ponts permettent de traverser le canal au-dessus de l’eau', () => {
  assert.equal(BRIDGES.length, 3);
  for (const b of BRIDGES) {
    assert.ok(getBridgeAt(b.x, 78) !== null);
    assert.equal(isWaterAt(b.x, 78), false);
    assert.ok(getGroundHeightAt(b.x, 78) > 3.5);
  }
  assert.equal(isWaterAt(50, 78), true);
  assert.ok(getGroundHeightAt(50, 78) < 0);
});

test('le spawn joueur et le layout de ville génèrent des bâtiments sans bloquer le spawn', () => {
  const { buildings, colliders } = generateCityLayout();
  assert.ok(buildings.length > 60, `Trop peu de bâtiments : ${buildings.length}`);
  assert.ok(colliders.length > buildings.length);

  const check = resolveWorldMovement(
    PLAYER_SPAWN.x,
    PLAYER_SPAWN.z,
    PLAYER_SPAWN.x,
    PLAYER_SPAWN.z,
    0.8,
    colliders,
  );
  assert.equal(check.collided, false);
});

test('la collision bloque l’entrée dans le canal hors des ponts mais autorise la traversée sur le pont', () => {
  const { colliders } = generateCityLayout();

  // Tentative de marcher dans le canal loin d'un pont
  const blocked = resolveWorldMovement(50, CHANNEL_MIN_Z - 2, 50, CHANNEL_MIN_Z + 10, 1, colliders);
  assert.equal(blocked.collided, true);
  assert.ok(blocked.z <= CHANNEL_MIN_Z);

  // Traversée du pont central à x = 0
  const crossed = resolveWorldMovement(0, CHANNEL_MIN_Z - 2, 0, CHANNEL_MAX_Z - 2, 1, colliders);
  assert.equal(crossed.collided, false);
  assert.ok(crossed.z > CHANNEL_MIN_Z);
});

test('computeSafeCameraPosition recule la caméra TPS devant un mur sans traverser', () => {
  const wall = [{ minX: -5, maxX: 5, minZ: 4, maxZ: 8, maxY: 20 }];
  const blocked = computeSafeCameraPosition(0, 1.8, 0, 0, 2.8, 12, wall, 0.5);
  assert.equal(blocked.blocked, true);
  assert.ok(blocked.z < 4, `La caméra doit rester devant le mur (z=${blocked.z})`);

  const clear = computeSafeCameraPosition(0, 1.8, 0, 0, 2.8, -10, wall, 0.5);
  assert.equal(clear.blocked, false);
  assert.equal(clear.z, -10);
});
