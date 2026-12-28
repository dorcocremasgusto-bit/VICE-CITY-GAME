import type { DistrictId } from '../utils/openWorldData';

/**
 * Synthétiseur audio urbain 100 % procédural (Web Audio API, zéro fichier externe) :
 * - Ambiance de ville / vent doux (bruit filtré évolutif)
 * - Moteur réactif à la vitesse + sifflement turbo discret
 * - Léger bruit de roulement des pneus sur l'asphalte
 * - Murmures / accents synthétiques discrets à l'approche des zones animées
 * Débloqué uniquement lors d'une interaction utilisateur et contrôlé par le bouton Mute.
 */
export class UrbanAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cityGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private districtGain: GainNode | null = null;
  private districtFilter: BiquadFilterNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;

  private muted = false;
  private volume = 0.7;
  private pulseTimer = 0;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;

    const ctx = new AudioCtor();
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : this.volume * 0.65;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // Tampon de bruit rose doux partagé (vent, ville, roulement pneus, rumeur)
    const bufferLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.015) * 1.4));
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;
    this.noiseSource = noiseSrc;

    // 1. Ambiance ville / vent côtier
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.7;
    const cityGain = ctx.createGain();
    cityGain.gain.value = 0.14;
    noiseSrc.connect(windFilter);
    windFilter.connect(cityGain);
    cityGain.connect(masterGain);
    this.windFilter = windFilter;
    this.cityGain = cityGain;

    // 2. Bruit de roulement pneus sur asphalte
    const tireFilter = ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 620;
    tireFilter.Q.value = 0.9;
    const tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    noiseSrc.connect(tireFilter);
    tireFilter.connect(tireGain);
    tireGain.connect(masterGain);
    this.tireFilter = tireFilter;
    this.tireGain = tireGain;

    // 3. Rumeur / murmures feutrés des quartiers animés
    const districtFilter = ctx.createBiquadFilter();
    districtFilter.type = 'bandpass';
    districtFilter.frequency.value = 520;
    districtFilter.Q.value = 2.4;
    const districtGain = ctx.createGain();
    districtGain.gain.value = 0;
    noiseSrc.connect(districtFilter);
    districtFilter.connect(districtGain);
    districtGain.connect(masterGain);
    this.districtFilter = districtFilter;
    this.districtGain = districtGain;

    noiseSrc.start();

    // 4. Moteur voiture (deux oscillateurs légèrement désaccordés pour le grain)
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 220;
    engineFilter.Q.value = 1.6;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 52;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 104.5;

    oscA.connect(engineFilter);
    oscB.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);
    oscA.start();
    oscB.start();

    this.engineOscA = oscA;
    this.engineOscB = oscB;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;

    // 5. Léger sifflement turbo
    const turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 460;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0;
    turboOsc.connect(turboGain);
    turboGain.connect(masterGain);
    turboOsc.start();
    this.turboOsc = turboOsc;
    this.turboGain = turboGain;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.65,
        this.ctx.currentTime,
        0.05,
      );
    }
  }

  public setVolume(normalized: number): void {
    this.volume = Math.max(0, Math.min(1, normalized));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.65, this.ctx.currentTime, 0.06);
    }
  }

  public update(params: {
    dt: number;
    elapsedSec: number;
    inVehicle: boolean;
    speedAbs: number;
    turboActive: boolean;
    districtId: DistrictId;
  }): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const speedRatio = Math.min(1, params.speedAbs / 34);

    // Modulation douce du vent urbain
    if (this.windFilter && this.cityGain) {
      const breeze = 260 + Math.sin(params.elapsedSec * 0.28) * 90 + speedRatio * 240;
      this.windFilter.frequency.setTargetAtTime(breeze, now, 0.12);
      this.cityGain.gain.setTargetAtTime(params.inVehicle ? 0.09 : 0.14, now, 0.15);
    }

    // Moteur + Turbo + Roulement
    if (this.engineOscA && this.engineOscB && this.engineFilter && this.engineGain) {
      if (params.inVehicle) {
        const rpmBase = 48 + speedRatio * 128 + (params.turboActive ? 34 : 0);
        this.engineOscA.frequency.setTargetAtTime(rpmBase, now, 0.06);
        this.engineOscB.frequency.setTargetAtTime(rpmBase * 2.01, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(
          190 + speedRatio * 680 + (params.turboActive ? 380 : 0),
          now,
          0.07,
        );
        this.engineGain.gain.setTargetAtTime(
          0.06 + speedRatio * 0.11 + (params.turboActive ? 0.035 : 0),
          now,
          0.08,
        );
      } else {
        this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      }
    }

    if (this.turboOsc && this.turboGain) {
      const tTarget = params.inVehicle && params.turboActive && speedRatio > 0.1 ? 0.028 * speedRatio : 0;
      this.turboOsc.frequency.setTargetAtTime(420 + speedRatio * 920, now, 0.08);
      this.turboGain.gain.setTargetAtTime(tTarget, now, 0.08);
    }

    if (this.tireFilter && this.tireGain) {
      const tireLevel = params.inVehicle && speedRatio > 0.04 ? 0.085 * speedRatio : 0;
      this.tireFilter.frequency.setTargetAtTime(420 + speedRatio * 980, now, 0.08);
      this.tireGain.gain.setTargetAtTime(tireLevel, now, 0.1);
    }

    // Rumeur / murmures feutrés dans les quartiers animés (Centre-Ville, Plaisirs, Tech)
    const isLively =
      params.districtId === 'centre-ville' ||
      params.districtId === 'plaisirs' ||
      params.districtId === 'tech';
    if (this.districtFilter && this.districtGain) {
      const targetMurmur = isLively ? (params.inVehicle ? 0.03 : 0.068) : 0.012;
      const formant =
        430 +
        Math.sin(params.elapsedSec * 1.1) * 110 +
        Math.sin(params.elapsedSec * 2.7) * 65;
      this.districtFilter.frequency.setTargetAtTime(formant, now, 0.14);
      this.districtGain.gain.setTargetAtTime(targetMurmur, now, 0.25);
    }

    // Brefs accents synthétiques très discrets dans les quartiers nocturnes/animés
    if (isLively && !this.muted) {
      this.pulseTimer -= params.dt;
      if (this.pulseTimer <= 0) {
        this.pulseTimer = 4.2 + Math.random() * 5.0;
        this.playSubtleCityChime(params.districtId);
      }
    }
  }

  private playSubtleCityChime(districtId: DistrictId): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes =
      districtId === 'plaisirs'
        ? [329.63, 392.0, 493.88, 587.33]
        : [261.63, 329.63, 392.0, 440.0];
    const freq = notes[Math.floor(Math.random() * notes.length)];

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.016, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.9);
  }

  public dispose(): void {
    try {
      this.noiseSource?.stop();
      this.engineOscA?.stop();
      this.engineOscB?.stop();
      this.turboOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore already closed
    }
    this.ctx = null;
  }
}
