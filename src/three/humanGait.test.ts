import assert from 'node:assert/strict';
import test from 'node:test';
import { computeHumanGaitPose } from './humanGait';

test('la posture à l’arrêt (moveBlend = 0) reste stable et sans balancement de jambes', () => {
  const pose = computeHumanGaitPose(1.2, 0.5, 0, 0, 26);
  assert.equal(pose.leftHipX, 0);
  assert.equal(pose.rightHipX, 0);
  assert.equal(pose.leftKneeX, 0);
  assert.equal(pose.rightKneeX, 0);
  assert.equal(pose.leftShoulderX, 0);
  assert.equal(pose.rightShoulderX, 0);
  assert.ok(Math.abs(pose.hipBobY) < 0.001);
});

test('marche : bras et jambes sont strictement en opposition et genoux fléchissent positivement', () => {
  const pose = computeHumanGaitPose(Math.PI * 0.5, 0, 1, 0, 25);
  assert.ok(pose.leftHipX < 0, 'jambe gauche vers l’avant');
  assert.ok(pose.rightHipX > 0, 'jambe droite vers l’arrière');
  assert.ok(pose.leftShoulderX > 0, 'bras gauche opposé vers l’arrière');
  assert.ok(pose.rightShoulderX < 0, 'bras droit opposé vers l’avant');
  assert.ok(pose.leftKneeX >= 0 && pose.rightKneeX >= 0, 'flexion de genou toujours naturelle');
});

test('sprint : amplitude plus grande, coudes plus fléchis et torse incliné vers l’avant', () => {
  const walk = computeHumanGaitPose(Math.PI * 0.5, 0, 1, 0, 25);
  const sprint = computeHumanGaitPose(Math.PI * 0.5, 0, 1, 1, 25);
  assert.ok(Math.abs(sprint.leftHipX) > Math.abs(walk.leftHipX));
  assert.ok(sprint.torsoLeanX > walk.torsoLeanX + 0.12);
  assert.ok(sprint.leftElbowX > walk.leftElbowX);
});
