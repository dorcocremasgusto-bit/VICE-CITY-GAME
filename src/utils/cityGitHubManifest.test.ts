import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  CITY_GITHUB_ASSETS,
  VICE_CITY_MODEL_REPO_BASE,
  getCityAssetUrl,
  getGitHubReservedLots,
  getTotalCityPlacements,
  isPlacementClearOfInfrastructure,
} from './cityGitHubManifest';
import { normalizeGlbToGround } from '../three/cityGitHubAssets';

test('toutes les URL pointent vers le dépôt GitHub VICE-CITY-MODEL', () => {
  assert.ok(CITY_GITHUB_ASSETS.length >= 12);
  for (const asset of CITY_GITHUB_ASSETS) {
    const url = getCityAssetUrl(asset.relativePath);
    assert.ok(
      url.startsWith(VICE_CITY_MODEL_REPO_BASE),
      `URL invalide pour ${asset.id}: ${url}`,
    );
    assert.ok(url.endsWith('.glb'), `Extension non GLB pour ${asset.id}: ${url}`);
    assert.ok(
      asset.placements.length >= 2,
      `Chaque modèle doit être réutilisé au moins 2 fois (${asset.id})`,
    );
  }
  assert.ok(getTotalCityPlacements() >= 80, 'La ville doit assembler au moins 80 instances');
});

test('aucun bâtiment, parc ou accessoire GitHub ne bloque les routes, le spawn ou le canal', () => {
  for (const asset of CITY_GITHUB_ASSETS) {
    if (asset.isBackdrop) continue;
    const hw = asset.reserveHalfW ?? 0.5;
    const hd = asset.reserveHalfD ?? 0.5;
    for (let i = 0; i < asset.placements.length; i++) {
      const p = asset.placements[i];
      const s = p.scaleMul ?? 1;
      const clear = isPlacementClearOfInfrastructure(p.x, p.z, hw * s, hd * s);
      assert.equal(
        clear,
        true,
        `Collision infrastructure détectée pour ${asset.id}[${i}] à (${p.x}, ${p.z})`,
      );
    }
  }
});

test('aucune parcelle réservée solide ne se chevauche avec une autre', () => {
  const lots = getGitHubReservedLots();
  for (let i = 0; i < lots.length; i++) {
    for (let j = i + 1; j < lots.length; j++) {
      const a = lots[i];
      const b = lots[j];
      const overlapX = a.minX < b.maxX && a.maxX > b.minX;
      const overlapZ = a.minZ < b.maxZ && a.maxZ > b.minZ;
      assert.equal(
        overlapX && overlapZ,
        false,
        `Chevauchement entre ${a.assetId} et ${b.assetId}`,
      );
    }
  }
});

test('normalizeGlbToGround met à l’échelle et pose le bas-centre exactement à y = 0', () => {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2, 10, 4),
    new THREE.MeshBasicMaterial(),
  );
  // Décalage volontaire façon export Sketchfab
  box.position.set(12, 17, -6);
  group.add(box);

  const res = normalizeGlbToGround(group, 'height', 25);
  assert.ok(Math.abs(res.normalizedSize.y - 25) < 0.001);

  const after = new THREE.Box3().setFromObject(res.wrapper);
  const center = new THREE.Vector3();
  after.getCenter(center);
  assert.ok(Math.abs(after.min.y) < 0.001, `min.y attendu 0, obtenu ${after.min.y}`);
  assert.ok(Math.abs(center.x) < 0.001, `center.x attendu 0, obtenu ${center.x}`);
  assert.ok(Math.abs(center.z) < 0.001, `center.z attendu 0, obtenu ${center.z}`);
});

test('normalizeGlbToGround redresse un modèle Z-up (lampadaire couché) avec rotX = -Math.PI/2', () => {
  const poleGroup = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 9.0),
    new THREE.MeshBasicMaterial(),
  );
  poleGroup.add(pole);
  const res = normalizeGlbToGround(poleGroup, 'height', 6.4, -Math.PI / 2);
  const after = new THREE.Box3().setFromObject(res.wrapper);
  const size = new THREE.Vector3();
  after.getSize(size);
  assert.ok(Math.abs(size.y - 6.4) < 0.01, `Hauteur attendue 6.4, obtenue ${size.y}`);
  assert.ok(size.z < 0.5, `Profondeur Z attendue faible, obtenue ${size.z}`);
  assert.ok(Math.abs(after.min.y) < 0.001, `min.y attendu 0, obtenu ${after.min.y}`);
});
