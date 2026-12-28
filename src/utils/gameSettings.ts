export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ResolutionScale = 0.75 | 1.0;

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  resolutionScale: ResolutionScale;
  brightness: number; // 70..130 (%)
  masterVolume: number; // 0..100
  musicVolume: number; // 0..100
  sfxVolume: number; // 0..100
  cameraSensitivity: number; // 0.4..1.8
  invertX: boolean;
  invertY: boolean;
}

export const SETTINGS_STORAGE_KEY = 'vice_city_v1_game_settings';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  resolutionScale: 1.0,
  brightness: 100,
  masterVolume: 80,
  musicVolume: 60,
  sfxVolume: 85,
  cameraSensitivity: 1.0,
  invertX: false,
  invertY: false,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeGameSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GAME_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const graphicsQuality: GraphicsQuality =
    obj.graphicsQuality === 'low' || obj.graphicsQuality === 'medium' || obj.graphicsQuality === 'high'
      ? obj.graphicsQuality
      : DEFAULT_GAME_SETTINGS.graphicsQuality;
  const resolutionScale: ResolutionScale = obj.resolutionScale === 0.75 ? 0.75 : 1.0;

  return {
    graphicsQuality,
    resolutionScale,
    brightness: Math.round(clampNumber(obj.brightness, 70, 130, DEFAULT_GAME_SETTINGS.brightness)),
    masterVolume: Math.round(clampNumber(obj.masterVolume, 0, 100, DEFAULT_GAME_SETTINGS.masterVolume)),
    musicVolume: Math.round(clampNumber(obj.musicVolume, 0, 100, DEFAULT_GAME_SETTINGS.musicVolume)),
    sfxVolume: Math.round(clampNumber(obj.sfxVolume, 0, 100, DEFAULT_GAME_SETTINGS.sfxVolume)),
    cameraSensitivity: Number(
      clampNumber(obj.cameraSensitivity, 0.4, 1.8, DEFAULT_GAME_SETTINGS.cameraSensitivity).toFixed(2),
    ),
    invertX: Boolean(obj.invertX),
    invertY: Boolean(obj.invertY),
  };
}

export function loadGameSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_GAME_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    return sanitizeGameSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitizeGameSettings(settings)));
  } catch {
    // Ignore storage quota errors
  }
}
