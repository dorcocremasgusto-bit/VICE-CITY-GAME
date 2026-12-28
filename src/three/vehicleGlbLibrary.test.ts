import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  DRIVABLE_VEHICLE_MODEL_MAP,
  VEHICLE_GLB_SPECS,
  getVehicleGlbUrl,
  normalizeVehicleGlb,
} from './vehicleGlbLibrary';

test('tous les véhicules (cars, motorcycle, truck) proviennent de VICE-CITY-MODEL/04_Vehicles', () => {
  const categories = new Set(VEHICLE_GLB_SPECS.map((s) => s.category));
  assert.ok(categories.has('car'), 'Doit inclure des voitures (Cars)');
  assert.ok(categories.has('motorcycle'), 'Doit inclure une moto (Motorcycles)');
  assert.ok(categories.has('truck'), 'Doit inclure un camion (Trucks)');

  for (const spec of VEHICLE_GLB_SPECS) {
    const url = getVehicleGlbUrl(spec.relativePath);
    assert.ok(
      url.startsWith(
        'https://raw.githubusercontent.com/dorcocremasgusto-bit/VICE-CITY-MODEL/main/04_Vehicles/',
      ),
      `URL invalide pour ${spec.id}: ${url}`,
    );
    assert.ok(url.endsWith('.glb'), `Doit être un fichier GLB: ${url}`);
    assert.ok(spec.targetLength > 1.5 && spec.targetLength < 9, `Longueur suspecte pour ${spec.id}`);
    assert.ok(spec.wheelRadius > 0.2 && spec.wheelRadius < 0.7, `Rayon roue suspect pour ${spec.id}`);
  }

  const validIds = new Set(VEHICLE_GLB_SPECS.map((s) => s.id));
  for (const drivableId of ['car-plaza', 'car-port', 'car-plaisirs']) {
    const mapped = DRIVABLE_VEHICLE_MODEL_MAP[drivableId];
    assert.ok(mapped && validIds.has(mapped), `Mapping manquant pour ${drivableId}`);
  }
});

test('normalizeVehicleGlb met à la longueur cible, oriente vers -Z et pose les roues à y = 0', () => {
  const raw = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(20, 10, 40),
    new THREE.MeshBasicMaterial(),
  );
  body.position.set(15, 12, -8);
  raw.add(body);

  const result = normalizeVehicleGlb(raw, 4.8, Math.PI);
  const box = new THREE.Box3().setFromObject(result.wrapper);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  assert.ok(Math.abs(Math.max(size.x, size.z) - 4.8) < 1e-4, `Longueur attendue 4.8, reçu ${size.z}`);
  assert.ok(Math.abs(box.min.y) < 1e-4, `min.y attendu 0, reçu ${box.min.y}`);
  assert.ok(Math.abs(center.x) < 1e-4, `center.x attendu 0, reçu ${center.x}`);
  assert.ok(Math.abs(center.z) < 1e-4, `center.z attendu 0, reçu ${center.z}`);
});
