export interface HumanGaitPose {
  hipBobY: number;
  hipSwayX: number;
  hipTwistY: number;
  torsoLeanX: number;
  torsoTwistY: number;
  headPitchX: number;
  headCounterYawY: number;
  leftHipX: number;
  rightHipX: number;
  leftKneeX: number;
  rightKneeX: number;
  leftAnkleX: number;
  rightAnkleX: number;
  leftShoulderX: number;
  rightShoulderX: number;
  leftElbowX: number;
  rightElbowX: number;
}

/**
 * Cinématique pure d'une démarche humaine détendue et réaliste :
 * - bassin souple (rotation axiale + léger déhanché latéral)
 * - buste incliné progressivement selon la vitesse avec contre-rotation naturelle
 * - cycle talon-pointe marqué à la marche (attaque talon -> appui plat -> poussée pointe)
 * - épaules souples et coudes décalés en retard de phase pour un suivi naturel
 * - foulée ample au sprint et retour progressif vers une posture calme à l'arrêt
 */
export function computeHumanGaitPose(
  cyclePhase: number,
  elapsedSec: number,
  moveBlend: number,
  sprintBlend: number,
  age: number = 25,
): HumanGaitPose {
  const m = Math.max(0, Math.min(1, moveBlend));
  const s = Math.max(0, Math.min(1, sprintBlend)) * m;
  const walkMix = Math.max(0, m - s);

  const agePosture = Math.max(0, (age - 44) / 21) * 0.045;
  const breath = Math.sin(elapsedSec * 1.45);
  const idleSway = Math.sin(elapsedSec * 0.65);

  const sinP = Math.sin(cyclePhase);
  const cosP = Math.cos(cyclePhase);
  // Légère latence sur le haut du corps et les coudes pour supprimer toute sensation mécanique
  const sinArmLag = Math.sin(cyclePhase - 0.16);
  const sinElbowLag = Math.sin(cyclePhase - 0.42);
  const doubleSin = Math.sin(cyclePhase * 2);
  const doubleCos = Math.cos(cyclePhase * 2);

  // Amplitude progressive marche détendue -> sprint ample
  const hipAmp = 0.48 * walkMix + 0.84 * s;
  const kneeAmp = 0.60 * walkMix + 1.12 * s;
  const armAmp = 0.36 * walkMix + 0.90 * s;

  // Flexion naturelle du genou : levé franc au swing + léger amorti à la réception du talon
  const leftSwing = Math.max(0, Math.sin(cyclePhase + 0.58));
  const rightSwing = Math.max(0, Math.sin(cyclePhase + Math.PI + 0.58));
  const leftStanceFlex = Math.max(0, Math.cos(cyclePhase + 0.15)) * (0.16 * walkMix + 0.22 * s);
  const rightStanceFlex = Math.max(0, Math.cos(cyclePhase + Math.PI + 0.15)) * (0.16 * walkMix + 0.22 * s);

  const leftKneeX = (leftSwing * kneeAmp + leftStanceFlex * m) * m;
  const rightKneeX = (rightSwing * kneeAmp + rightStanceFlex * m) * m;

  // Cycle talon-pointe distinct (négatif = pointe relevée au contact talon, positif = poussée pointe)
  const leftHeelStrike = -Math.max(0, Math.sin(cyclePhase + 0.12)) * (0.28 * walkMix + 0.20 * s);
  const leftToeOff = Math.max(0, Math.sin(cyclePhase - 1.15)) * (0.38 * walkMix + 0.44 * s);
  const rightHeelStrike = -Math.max(0, Math.sin(cyclePhase + Math.PI + 0.12)) * (0.28 * walkMix + 0.20 * s);
  const rightToeOff = Math.max(0, Math.sin(cyclePhase + Math.PI - 1.15)) * (0.38 * walkMix + 0.44 * s);
  const leftAnkleX = (leftHeelStrike + leftToeOff) * m;
  const rightAnkleX = (rightHeelStrike + rightToeOff) * m;

  // Coudes souples avec flexion progressive (relâchés au repos, dynamiques au sprint)
  const baseElbow = 0.22 * (1 - m) + 0.46 * walkMix + 1.08 * s;
  const elbowSwing = 0.18 * walkMix + 0.30 * s;

  return {
    // Double oscillation verticale naturelle (contact -> appui -> envol)
    hipBobY: (-doubleCos * (0.036 * walkMix + 0.072 * s) + 0.014 * s) * m || 0,
    hipSwayX: sinP * (0.026 * walkMix + 0.015 * s) * m || 0,
    hipTwistY: sinP * (0.12 * walkMix + 0.18 * s) * m || 0,
    // Buste incliné souplement selon la vitesse + respiration calme à l'arrêt
    torsoLeanX:
      agePosture +
      breath * 0.012 * (1 - m) +
      0.065 * walkMix +
      0.26 * s +
      doubleSin * 0.018 * s,
    // Contre-rotation du buste légèrement en décalage par rapport au bassin
    torsoTwistY: -sinArmLag * (0.13 * walkMix + 0.23 * s) * m + idleSway * 0.014 * (1 - m),
    headPitchX:
      -agePosture * 0.55 -
      (0.045 * walkMix + 0.16 * s) +
      Math.sin(elapsedSec * 0.85) * 0.014 * (1 - m),
    headCounterYawY: sinArmLag * 0.045 * m + idleSway * 0.04 * (1 - m),
    // Hanches (signe négatif = jambe vers l'avant dans le repère Mixamo/+Z)
    leftHipX: (-sinP * hipAmp + cosP * 0.028 * m) || 0,
    rightHipX: (sinP * hipAmp - cosP * 0.028 * m) || 0,
    leftKneeX: leftKneeX || 0,
    rightKneeX: rightKneeX || 0,
    leftAnkleX: leftAnkleX || 0,
    rightAnkleX: rightAnkleX || 0,
    // Bras en opposition avec légère latence de phase (jamais raides)
    leftShoulderX: (sinArmLag * armAmp) || 0,
    rightShoulderX: (-sinArmLag * armAmp) || 0,
    leftElbowX: baseElbow + Math.max(0, -sinElbowLag) * elbowSwing,
    rightElbowX: baseElbow + Math.max(0, sinElbowLag) * elbowSwing,
  };
}
