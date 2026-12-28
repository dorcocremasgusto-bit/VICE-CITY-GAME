import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOGO_DURATION_MS,
  LOADING_DURATION_MS,
  canTransition,
  transitionPhase,
  shouldAdvanceFromLogo,
  computeLoadingProgress,
  getPhaseDatasetState,
  initializeGameEnvironment,
  shouldAutoStart,
} from './startupMachine';

test('les durées officielles sont exactement 5s pour le logo et 45s pour le chargement', () => {
  assert.equal(LOGO_DURATION_MS, 5_000);
  assert.equal(LOADING_DURATION_MS, 45_000);
});

test('les transitions respectent strictement lordre logo -> loading -> ready -> entering -> game', () => {
  assert.equal(canTransition('logo', 'loading'), true);
  assert.equal(canTransition('logo', 'ready'), false);
  assert.equal(canTransition('logo', 'game'), false);
  assert.equal(canTransition('loading', 'ready'), true);
  assert.equal(canTransition('loading', 'game'), false);
  assert.equal(canTransition('loading', 'logo'), false);
  assert.equal(canTransition('ready', 'entering'), true);
  assert.equal(canTransition('ready', 'loading'), false);
  assert.equal(canTransition('entering', 'game'), true);
  assert.equal(canTransition('game', 'logo'), true);
  assert.equal(canTransition('game', 'ready'), false);

  assert.equal(transitionPhase('logo', 'ready'), 'logo');
  assert.equal(transitionPhase('loading', 'game'), 'loading');
  assert.equal(transitionPhase('loading', 'ready'), 'ready');
});

test('létape logo ne passe au chargement quà partir de 5000 ms', () => {
  assert.equal(shouldAdvanceFromLogo(0), false);
  assert.equal(shouldAdvanceFromLogo(4_999), false);
  assert.equal(shouldAdvanceFromLogo(5_000), true);
  assert.equal(shouldAdvanceFromLogo(6_200), true);
});

test('le chargement commence exactement à 1 % et termine à 100 % en exactement 45 secondes', () => {
  const start = computeLoadingProgress(0);
  assert.equal(start.percent, 1);
  assert.equal(start.complete, false);
  assert.ok(start.ratio >= 0.01);

  const negative = computeLoadingProgress(-1000);
  assert.equal(negative.percent, 1);
  assert.equal(negative.complete, false);

  const half = computeLoadingProgress(22_500);
  assert.equal(half.percent, 50);
  assert.equal(half.complete, false);

  const almostDone = computeLoadingProgress(44_999);
  assert.equal(almostDone.percent, 99);
  assert.equal(almostDone.complete, false);

  const done = computeLoadingProgress(45_000);
  assert.equal(done.percent, 100);
  assert.equal(done.ratio, 1);
  assert.equal(done.complete, true);

  const overflow = computeLoadingProgress(60_000);
  assert.equal(overflow.percent, 100);
  assert.equal(overflow.ratio, 1);
  assert.equal(overflow.complete, true);
});

test('la progression numérique est strictement monotone de 0 ms à 45000 ms', () => {
  let prevPercent = 0;
  let prevRatio = 0;
  for (let ms = 0; ms <= LOADING_DURATION_MS; ms += 250) {
    const { percent, ratio } = computeLoadingProgress(ms);
    assert.ok(percent >= prevPercent, `régression de pourcentage à ${ms}ms`);
    assert.ok(ratio >= prevRatio, `régression de ratio à ${ms}ms`);
    prevPercent = percent;
    prevRatio = ratio;
  }
  assert.equal(prevPercent, 100);
});

test('le mapping data-state et linitialisation de lenvironnement sont cohérents', () => {
  assert.equal(getPhaseDatasetState('logo'), 'logo');
  assert.equal(getPhaseDatasetState('loading'), 'loading');
  assert.equal(getPhaseDatasetState('ready'), 'ready');
  assert.equal(getPhaseDatasetState('entering'), 'playing');
  assert.equal(getPhaseDatasetState('game'), 'playing');

  const env = initializeGameEnvironment({
    width: 1440,
    height: 900,
    logoLoaded: true,
    keyArtLoaded: true,
    timestampMs: 1_700_000_000_000,
  });
  assert.equal(env.version, 'V1');
  assert.equal(env.playerReady, true);
  assert.equal(env.viewport.orientation, 'landscape');
  assert.equal(env.assetsVerified.logo, true);
  assert.equal(env.assetsVerified.keyArt, true);

  assert.equal(shouldAutoStart('?autostart=1'), true);
  assert.equal(shouldAutoStart('?foo=bar'), false);
  assert.equal(shouldAutoStart(''), false);
});
