import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  ArrowUp,
  Car,
  ChevronDown,
  Coins,
  Gem,
  LocateFixed,
  MapPin,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { buildOpenWorldCity, type SportsCarRig } from '../three/cityBuilder';
import { assembleGitHubCityAssets } from '../three/cityGitHubAssets';
import { updateCityTraffic, type TrafficCarAgent } from '../three/cityTraffic';
import {
  VEHICLE_GLB_SPECS,
  areAllVehicleTemplatesReady,
  replaceBlockVehiclesWithGitHubGlbs,
  type VehicleGlbTarget,
} from '../three/vehicleGlbLibrary';
import { UrbanAudioEngine } from '../three/urbanAudio';
import {
  CITY_GITHUB_ASSETS,
  getGitHubReservedLots,
  intersectsReservedLot,
  type ReservedLot,
} from '../utils/cityGitHubManifest';
import {
  applyFemaleGlbProfile,
  loadOfficialFemaleGlbRig,
  updateFemaleGaitAnimation,
  type FemaleGlbRig,
} from '../three/femaleGlbAvatar';
import {
  applyMaleBodyActionPose,
  applyMaleGlbProfile,
  loadOfficialMaleGlbRig,
  updateMaleGaitAnimation,
  updateMaleGlbWithWalkClip,
  type MaleGlbRig,
} from '../three/maleGlbAvatar';
import {
  loadAndRetargetCameramanWalk,
  sampleWalkBobY,
  type RetargetedWalkData,
} from '../three/cameramanWalkRetarget';
import type { GameSettings } from '../utils/gameSettings';
import {
  CHANNEL_MAX_Z,
  CHANNEL_MIN_Z,
  DISTRICTS,
  PLAYER_SPAWN,
  ROADS,
  VEHICLE_SPAWNS,
  WORLD_HALF_EXTENT,
  computeSafeCameraPosition,
  generateCityLayout,
  getDistrictAt,
  getGroundHeightAt,
  resolveWorldMovement,
  type BuildingDef,
} from '../utils/openWorldData';
import type { PlayerAccount } from '../utils/playerAccount';

interface OpenWorldCityProps {
  account: PlayerAccount;
  settings: GameSettings;
  onBackToLobby: () => void;
}

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

// Helpers mathématiques réutilisés hors boucle (zéro GC)
const _camDesired = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

function drawMinimap(
  canvas: HTMLCanvasElement,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  buildings: readonly BuildingDef[],
  reservedLots: readonly ReservedLot[],
  vehicles: readonly SportsCarRig[],
  trafficCars: readonly TrafficCarAgent[],
  inVehicleId: string | null,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);

  // Océan de fond
  ctx.fillStyle = '#071529';
  ctx.fillRect(0, 0, size, size);

  const scale = size / (WORLD_HALF_EXTENT * 2);
  const toMapX = (wx: number) => (wx + WORLD_HALF_EXTENT) * scale;
  const toMapY = (wz: number) => (wz + WORLD_HALF_EXTENT) * scale;

  // Quartiers colorés discrètement
  for (const d of DISTRICTS) {
    ctx.fillStyle = d.groundColor;
    ctx.fillRect(
      toMapX(d.bounds.minX),
      toMapY(d.bounds.minZ),
      (d.bounds.maxX - d.bounds.minX) * scale,
      (d.bounds.maxZ - d.bounds.minZ) * scale,
    );
    ctx.fillStyle = `${d.color}22`;
    ctx.fillRect(
      toMapX(d.bounds.minX),
      toMapY(d.bounds.minZ),
      (d.bounds.maxX - d.bounds.minX) * scale,
      (d.bounds.maxZ - d.bounds.minZ) * scale,
    );
  }

  // Canal central
  ctx.fillStyle = '#0a2540';
  ctx.fillRect(
    0,
    toMapY(CHANNEL_MIN_Z),
    size,
    (CHANNEL_MAX_Z - CHANNEL_MIN_Z) * scale,
  );

  // Routes et 3 ponts
  for (const r of ROADS) {
    ctx.fillStyle = r.isBridge ? '#38bdf8' : '#475569';
    if (r.axis === 'x') {
      ctx.fillRect(
        toMapX(r.start),
        toMapY(r.coord - r.width * 0.5),
        (r.end - r.start) * scale,
        Math.max(1.5, r.width * scale),
      );
    } else {
      ctx.fillRect(
        toMapX(r.coord - r.width * 0.5),
        toMapY(r.start),
        Math.max(1.5, r.width * scale),
        (r.end - r.start) * scale,
      );
    }
  }

  // Empreinte des bâtiments procéduraux
  ctx.fillStyle = 'rgba(15,23,42,0.75)';
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    ctx.fillRect(
      toMapX(b.x - b.w * 0.5),
      toMapY(b.z - b.d * 0.5),
      Math.max(1.5, b.w * scale),
      Math.max(1.5, b.d * scale),
    );
  }
  // Empreinte des bâtiments et parcs GitHub VICE-CITY-MODEL
  for (let i = 0; i < reservedLots.length; i++) {
    const l = reservedLots[i];
    ctx.fillStyle =
      l.assetId === 'park'
        ? 'rgba(52, 211, 153, 0.42)'
        : l.assetId === 'tesla'
          ? 'rgba(56, 189, 248, 0.8)'
          : 'rgba(148, 163, 184, 0.55)';
    ctx.fillRect(
      toMapX(l.minX),
      toMapY(l.minZ),
      Math.max(1.5, (l.maxX - l.minX) * scale),
      Math.max(1.5, (l.maxZ - l.minZ) * scale),
    );
  }

  // Initiales discrètes des quartiers
  ctx.font = 'bold 7px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const d of DISTRICTS) {
    ctx.fillStyle = d.color;
    ctx.fillText(d.shortLabel, toMapX(d.center.x), toMapY(d.center.z));
  }

  // Trafic urbain en mouvement
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  for (let i = 0; i < trafficCars.length; i++) {
    const c = trafficCars[i];
    const tx = c.axis === 'x' ? c.pos : c.laneCoord;
    const tz = c.axis === 'z' ? c.pos : c.laneCoord;
    ctx.beginPath();
    ctx.arc(toMapX(tx), toMapY(tz), 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Véhicules interactifs
  for (const v of vehicles) {
    if (v.def.id === inVehicleId) continue;
    ctx.fillStyle = v.def.accentColor;
    ctx.beginPath();
    ctx.arc(toMapX(v.x), toMapY(v.z), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flèche directionnelle du joueur
  const px = toMapX(playerX);
  const py = toMapY(playerZ);
  ctx.save();
  ctx.translate(px, py);
  // yaw = 0 regarde -Z (haut), rotate positif en sens anti-horaire dans Three.js
  ctx.rotate(-playerYaw);
  ctx.fillStyle = inVehicleId ? '#f472b6' : '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.lineTo(4, 4.5);
  ctx.lineTo(0, 2.2);
  ctx.lineTo(-4, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/**
 * Véritable monde ouvert 3D jouable VICE CITY :
 * - 7 quartiers distincts : Port maritime, Vieille Ville, Centre-Ville,
 *   Quartier des plaisirs, Parc technologique, Zone industrielle, Résidentiel
 * - Routes, canal côtier et 3 ponts illuminés franchissables
 * - Avatar GLB exact du joueur (sexe, teint, tenue, morphologie, taille, âge)
 * - Caméra TPS fluide orientable (souris / glisser tactile)
 * - Véhicules sportifs interactifs (Monter / Conduire / Sortir)
 * - Joystick tactile, Sprint/Turbo, Interagir, mini-carte temps réel et nom du quartier
 */
export function OpenWorldCity({
  account,
  settings,
  onBackToLobby,
}: OpenWorldCityProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const joystickKnobRef = useRef<HTMLDivElement | null>(null);
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);

  const accountRef = useRef(account);
  const settingsRef = useRef(settings);
  accountRef.current = account;
  settingsRef.current = settings;

  // États réactifs légers pour le HUD uniquement (jamais par frame)
  const [districtName, setDistrictName] = useState<string>(
    () => getDistrictAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z).name,
  );
  const [districtColor, setDistrictColor] = useState<string>(
    () => getDistrictAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z).color,
  );
  const [avatarReady, setAvatarReady] = useState(false);
  const [skeletonSource, setSkeletonSource] = useState<string>('loading');
  const [walkClipReady, setWalkClipReady] = useState(false);
  const [walkClipError, setWalkClipError] = useState<string>('');
  const [animState, setAnimState] = useState<'idle' | 'walk' | 'sprint' | 'jump' | 'crouch'>('idle');
  const [nearbyVehicleLabel, setNearbyVehicleLabel] = useState<string | null>(null);
  const [inVehicle, setInVehicle] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [sprintHeld, setSprintHeld] = useState(false);
  const [crouchActive, setCrouchActive] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [cityAssetsLoaded, setCityAssetsLoaded] = useState(0);
  const [cityInstancesLoaded, setCityInstancesLoaded] = useState(0);
  const [cityAssetsFailed, setCityAssetsFailed] = useState(0);
  const cityAssetsTotal = CITY_GITHUB_ASSETS.length;
  const [vehiclesLoaded, setVehiclesLoaded] = useState(0);
  const [vehiclesReplaced, setVehiclesReplaced] = useState(0);
  const [vehiclesFailed, setVehiclesFailed] = useState(0);
  const vehiclesTotal = VEHICLE_GLB_SPECS.length;
  const [contextLost, setContextLost] = useState(false);
  const audioRef = useRef<UrbanAudioEngine | null>(null);

  const unlockAudio = () => {
    audioRef.current?.unlock();
  };

  const toggleAudioMute = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    const engine = audioRef.current;
    if (engine) {
      if (!next) engine.unlock();
      engine.setMuted(next);
    }
  };

  // Refs d'entrées temps réel (clavier + tactile + caméra + action Interagir)
  const inputRef = useRef({
    keys: new Set<string>(),
    joyX: 0,
    joyY: 0,
    joyPointerId: null as number | null,
    sprintBtn: false,
    crouchToggle: false,
    pendingJump: false,
    camPointerId: null as number | null,
    camLastX: 0,
    camLastY: 0,
    pendingInteract: false,
    pendingRecenter: false,
  });

  const handleJoystickStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    unlockAudio();
    const base = joystickBaseRef.current;
    if (!base) return;
    base.setPointerCapture(e.pointerId);
    inputRef.current.joyPointerId = e.pointerId;
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const base = joystickBaseRef.current;
    const knob = joystickKnobRef.current;
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    inputRef.current.joyX = dx / maxR;
    inputRef.current.joyY = dy / maxR;
    knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const handleJoystickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (inputRef.current.joyPointerId !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoystickEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (inputRef.current.joyPointerId !== e.pointerId) return;
    e.stopPropagation();
    inputRef.current.joyPointerId = null;
    inputRef.current.joyX = 0;
    inputRef.current.joyY = 0;
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  const handleCameraPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    unlockAudio();
    inputRef.current.camPointerId = e.pointerId;
    inputRef.current.camLastX = e.clientX;
    inputRef.current.camLastY = e.clientY;
  };

  const handleCameraPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (inputRef.current.camPointerId !== e.pointerId) return;
    const dx = e.clientX - inputRef.current.camLastX;
    const dy = e.clientY - inputRef.current.camLastY;
    inputRef.current.camLastX = e.clientX;
    inputRef.current.camLastY = e.clientY;
    camDeltaRef.current.yaw -=
      dx * 0.0055 * settingsRef.current.cameraSensitivity * (settingsRef.current.invertX ? -1 : 1);
    camDeltaRef.current.pitch +=
      dy * 0.004 * settingsRef.current.cameraSensitivity * (settingsRef.current.invertY ? -1 : 1);
  };

  const handleCameraPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (inputRef.current.camPointerId === e.pointerId) {
      inputRef.current.camPointerId = null;
    }
  };

  const camDeltaRef = useRef({ yaw: 0, pitch: 0 });

  useEffect(() => {
    const engine = audioRef.current;
    if (!engine) return;
    const vol = (settings.masterVolume / 100) * Math.max(0.35, settings.sfxVolume / 100);
    engine.setVolume(vol);
  }, [settings.masterVolume, settings.sfxVolume]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new UrbanAudioEngine();
    audio.setVolume(
      (settingsRef.current.masterVolume / 100) * Math.max(0.35, settingsRef.current.sfxVolume / 100),
    );
    audioRef.current = audio;

    const isSoftwareGl = detectSoftwareWebGL();
    const quality = settingsRef.current.graphicsQuality;
    const enableShadows = !isSoftwareGl && quality !== 'low';
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#2e2542', 0.0028);

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.3, 620);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && quality !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const baseDpr =
      isSoftwareGl || quality === 'low'
        ? 0.9
        : quality === 'medium'
          ? 1
          : Math.min(window.devicePixelRatio, 1.35);
    renderer.setPixelRatio(Math.max(0.65, Math.min(1.5, baseDpr * settingsRef.current.resolutionScale)));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = enableShadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = enableShadows;
    container.appendChild(renderer.domElement);

    // Drapeau partagé de nettoyage et de résilience WebGL
    let isContextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      setContextLost(true);
    };
    const handleContextRestored = () => {
      isContextLost = false;
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    scene.environment = envTex;
    pmremGenerator.dispose();

    const maxAniso = quality === 'low' ? 1 : renderer.capabilities.getMaxAnisotropy();

    // Éclairage heure dorée / crépuscule urbain assorti au dôme céleste
    const hemi = new THREE.HemisphereLight('#a8c4f8', '#2a1d32', 0.72);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight('#ffd1a3', 1.55);
    sunLight.position.set(95, 58, -140);
    sunLight.castShadow = enableShadows;
    if (sunLight.castShadow) {
      const shadowRes = quality === 'high' ? 1024 : 512;
      sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      sunLight.shadow.camera.near = 15;
      sunLight.shadow.camera.far = 280;
      const d = 58;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.04;
    }
    scene.add(sunLight);
    scene.add(sunLight.target);

    const neonFill = new THREE.DirectionalLight('#60a5fa', 0.5);
    neonFill.position.set(-70, 38, 100);
    scene.add(neonFill);

    // Construction de la ville : on réserve des parcelles propres pour les GLB GitHub VICE-CITY-MODEL
    const reservedLots = getGitHubReservedLots();
    const rawLayout = generateCityLayout();
    const buildings = rawLayout.buildings.filter(
      (b) => !intersectsReservedLot(b.x, b.z, b.w * 0.5, b.d * 0.5, reservedLots, 1.8),
    );
    const colliders = rawLayout.colliders.filter((c) => {
      if (!c.maxY) return true; // Conserver les garde-corps de ponts
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const hw = (c.maxX - c.minX) * 0.5;
      const hd = (c.maxZ - c.minZ) * 0.5;
      return !intersectsReservedLot(cx, cz, hw, hd, reservedLots, 1.8);
    });
    const city = buildOpenWorldCity(buildings, VEHICLE_SPAWNS, maxAniso, enableShadows);
    scene.add(city.group);

    // Drapeau partagé de nettoyage pour toutes les opérations asynchrones
    let disposed = false;

    // Assemblage progressif des modèles réels du dépôt GitHub VICE-CITY-MODEL
    const githubCity = assembleGitHubCityAssets(maxAniso, enableShadows, {
      onProgress: (p) => {
        if (disposed) return;
        setCityAssetsLoaded(p.loadedModels);
        setCityInstancesLoaded(p.loadedInstances);
        setCityAssetsFailed(p.failedModels.length);
      },
      onAssetLoaded: (_def, newColliders) => {
        if (disposed || newColliders.length === 0) return;
        colliders.push(...newColliders);
      },
      onReplaceProcedural: (kind) => {
        if (disposed) return;
        if (kind === 'palms') city.proceduralPalmsGroup.visible = false;
        if (kind === 'poles') city.proceduralPolesGroup.visible = false;
      },
    });
    githubCity.updateVisibility(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    scene.add(githubCity.group);

    // Les modèles de véhicules (plus lourds) démarrent juste après le chargement de l'avatar
    // afin que le personnage principal apparaisse toujours immédiatement sans concurrence réseau.
    const vehicleTargets: VehicleGlbTarget[] = [
      ...city.vehicles.map((v) => ({
        id: v.def.id,
        modelId: v.modelId,
        group: v.group,
        blockVisuals: v.blockVisuals,
        isHero: true,
        onMounted: (wheelNodes: THREE.Object3D[], wheelRadius: number) => {
          v.glbWheelNodes = wheelNodes;
          v.wheelRadius = wheelRadius;
        },
      })),
      ...city.trafficCars.map((c, idx) => ({
        id: `traffic_${idx}`,
        modelId: c.modelId,
        group: c.group,
        blockVisuals: c.blockVisuals,
        isHero: false,
        onMounted: (wheelNodes: THREE.Object3D[], wheelRadius: number) => {
          c.wheelSpinNodes = wheelNodes;
          c.wheelRadius = wheelRadius;
        },
      })),
    ];
    let githubVehicles: { dispose: () => void } | null = null;
    let vehicleStartTimer = 0;
    let vehiclesStarted = false;
    const startVehicleReplacements = () => {
      if (disposed || vehiclesStarted) return;
      vehiclesStarted = true;
      window.clearTimeout(vehicleStartTimer);
      githubVehicles = replaceBlockVehiclesWithGitHubGlbs(
        vehicleTargets,
        maxAniso,
        enableShadows,
        (p) => {
          if (disposed) return;
          setVehiclesLoaded(p.loadedModels);
          setVehiclesReplaced(p.replacedInstances);
          setVehiclesFailed(p.failedModels.length);
        },
      );
    };
    // Si tous les modèles de véhicules sont déjà prêts (chargés pendant l'écran 1–100 %),
    // montage SYNCHRONE immédiat dès le premier frame.
    if (areAllVehicleTemplatesReady()) {
      startVehicleReplacements();
    } else {
      vehicleStartTimer = window.setTimeout(startVehicleReplacements, 0);
    }

    // Avatar 3D exact du joueur
    const playerGroup = new THREE.Group();
    playerGroup.position.set(PLAYER_SPAWN.x, 0.08, PLAYER_SPAWN.z);
    playerGroup.rotation.y = PLAYER_SPAWN.yaw;
    scene.add(playerGroup);

    let maleRig: MaleGlbRig | null = null;
    let maleMixer: THREE.AnimationMixer | null = null;
    let maleWalkAction: THREE.AnimationAction | null = null;
    let maleWalkData: RetargetedWalkData | null = null;
    let femaleRig: FemaleGlbRig | null = null;

    const charProfile = accountRef.current.character;
    const loadAvatarAttempt = () =>
      charProfile.gender === 'male'
        ? loadOfficialMaleGlbRig(maxAniso, enableShadows).then((rig) => {
            if (disposed) {
              rig.dispose();
              return;
            }
            applyMaleGlbProfile(rig, charProfile);
            updateMaleGaitAnimation(rig, 0, 0, 0, 0, charProfile.age);
            rig.root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.frustumCulled = false;
              }
            });
            playerGroup.add(rig.root);
            maleRig = rig;
            setSkeletonSource(rig.skeletonSource);

            // Charger et retargeter l'animation de marche depuis cameraman_walking.glb
            // sans jamais remplacer le modèle masculin principal
            loadAndRetargetCameramanWalk(rig)
              .then((retargeted) => {
                if (disposed || !maleRig) return;
                const mixer = new THREE.AnimationMixer(maleRig.model);
                const action = mixer.clipAction(retargeted.clip);
                action.loop = THREE.LoopRepeat;
                action.enabled = true;
                action.play();
                maleMixer = mixer;
                maleWalkAction = action;
                maleWalkData = retargeted;
                setWalkClipReady(true);
              })
              .catch((err: unknown) => {
                setWalkClipError(err instanceof Error ? err.message : String(err));
              });
          })
        : loadOfficialFemaleGlbRig(maxAniso, enableShadows).then((rig) => {
            if (disposed) {
              rig.dispose();
              return;
            }
            applyFemaleGlbProfile(rig, charProfile);
            rig.root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                obj.frustumCulled = false;
              }
            });
            playerGroup.add(rig.root);
            femaleRig = rig;
          });

    const avatarPromise = loadAvatarAttempt().catch(() => {
      if (disposed) return;
      // 1 nouvelle tentative automatique en cas d'erreur réseau transitoire
      return new Promise<void>((resolve) => window.setTimeout(resolve, 450)).then(() =>
        disposed ? undefined : loadAvatarAttempt(),
      );
    });

    avatarPromise
      .then(() => {
        if (!disposed) {
          setAvatarReady(true);
          renderer.shadowMap.needsUpdate = enableShadows;
          renderer.render(scene, camera);
        }
      })
      .catch(() => {
        if (!disposed) setAvatarReady(false);
      })
      .finally(() => {
        startVehicleReplacements();
      });

    // État physique temps réel
    const state = {
      px: PLAYER_SPAWN.x as number,
      pz: PLAYER_SPAWN.z as number,
      py: 0,
      pYaw: PLAYER_SPAWN.yaw as number,
      camYaw: 0, // derrière le joueur, regardant vers le Nord (-Z, Centre-Ville)
      camPitch: 0.24,
      recenterTimer: 0,
      activeVehicle: null as SportsCarRig | null,
      moveBlend: 0,
      sprintBlend: 0,
      crouchBlend: 0,
      jumpY: 0,
      jumpVel: 0,
      airBlend: 0,
      landImpact: 0,
      turnLean: 0,
      gaitPhase: 0,
      lastDistrictId: getDistrictAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z).id,
      lastNearbyId: null as string | null,
      lastAnimState: 'idle' as 'idle' | 'walk' | 'sprint' | 'jump' | 'crouch',
      lastSpeedKmh: -1,
      minimapTimer: 0,
      lastShadowX: PLAYER_SPAWN.x as number,
      lastShadowZ: PLAYER_SPAWN.z as number,
      shadowFrameTick: 0,
    };

    // Position initiale caméra TPS derrière le joueur (la Vice GT est visible à droite devant)
    camera.position.set(state.px + Math.sin(state.camYaw) * 6.5, 3.6, state.pz + Math.cos(state.camYaw) * 6.5);
    camera.lookAt(state.px, 1.5, state.pz);

    // Clavier
    const handleKeyDown = (e: KeyboardEvent) => {
      audio.unlock();
      const code = e.code;
      inputRef.current.keys.add(code);
      if (code === 'Space') {
        e.preventDefault();
        inputRef.current.pendingJump = true;
      }
      if (code === 'KeyX' && !e.repeat) {
        inputRef.current.crouchToggle = !inputRef.current.crouchToggle;
        setCrouchActive(inputRef.current.crouchToggle);
      }
      if (code === 'ControlLeft' || code === 'ControlRight') {
        setCrouchActive(true);
      }
      if (code === 'KeyE' || code === 'KeyF') {
        inputRef.current.pendingInteract = true;
      }
      if (code === 'KeyC' || code === 'KeyR') {
        inputRef.current.pendingRecenter = true;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        setSprintHeld(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      inputRef.current.keys.delete(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        setSprintHeld(false);
      }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
        setCrouchActive(inputRef.current.crouchToggle);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const findNearestVehicle = (): SportsCarRig | null => {
      let best: SportsCarRig | null = null;
      let bestDistSq = 7.4 * 7.4;
      for (const v of city.vehicles) {
        const dx = v.x - state.px;
        const dz = v.z - state.pz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          best = v;
        }
      }
      return best;
    };

    let lastTime = performance.now();
    const startTime = lastTime;
    let frameId = 0;

    const stepSimulation = (dt: number, elapsedSec: number) => {
      // Appliquer rotation caméra TPS manuelle
      if (Math.abs(camDeltaRef.current.yaw) > 0.0001 || Math.abs(camDeltaRef.current.pitch) > 0.0001) {
        state.recenterTimer = 0;
      }
      state.camYaw += camDeltaRef.current.yaw;
      state.camPitch = Math.max(0.08, Math.min(0.88, state.camPitch + camDeltaRef.current.pitch));
      camDeltaRef.current.yaw = 0;
      camDeltaRef.current.pitch = 0;

      // Recentrage caméra TPS (bouton dédié ou touche C/R)
      if (inputRef.current.pendingRecenter) {
        inputRef.current.pendingRecenter = false;
        state.recenterTimer = 0.7;
      }
      if (state.recenterTimer > 0) {
        state.recenterTimer = Math.max(0, state.recenterTimer - dt);
        const targetYaw = state.activeVehicle ? state.activeVehicle.yaw : state.pYaw + Math.PI;
        const yawDiff = Math.atan2(
          Math.sin(targetYaw - state.camYaw),
          Math.cos(targetYaw - state.camYaw),
        );
        state.camYaw += yawDiff * Math.min(1, dt * 10);
        state.camPitch = THREE.MathUtils.damp(state.camPitch, 0.24, 10, dt);
      }

      // Lectures entrées clavier (ZQSD + WASD + Flèches) + joystick tactile
      const keys = inputRef.current.keys;
      let forwardInput = -inputRef.current.joyY;
      let turnInput = inputRef.current.joyX;

      if (keys.has('KeyW') || keys.has('KeyZ') || keys.has('ArrowUp')) forwardInput += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) forwardInput -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) turnInput += 1;
      if (keys.has('KeyA') || keys.has('KeyQ') || keys.has('ArrowLeft')) turnInput -= 1;

      forwardInput = Math.max(-1, Math.min(1, forwardInput));
      turnInput = Math.max(-1, Math.min(1, turnInput));
      const sprint =
        inputRef.current.sprintBtn || keys.has('ShiftLeft') || keys.has('ShiftRight');

      // Traitement de l'action Interagir (Monter / Sortir du véhicule)
      if (inputRef.current.pendingInteract) {
        inputRef.current.pendingInteract = false;
        if (state.activeVehicle) {
          const v = state.activeVehicle;
          // Sortir côté conducteur gauche
          const exitX = v.x - Math.cos(v.yaw) * 2.5;
          const exitZ = v.z + Math.sin(v.yaw) * 2.5;
          const safe = resolveWorldMovement(v.x, v.z, exitX, exitZ, 0.7, colliders);
          state.px = safe.x;
          state.pz = safe.z;
          state.pYaw = v.yaw;
          state.activeVehicle = null;
          playerGroup.visible = true;
          v.speed *= 0.25;
          setInVehicle(false);
          setSpeedKmh(0);
        } else {
          const nearest = findNearestVehicle();
          if (nearest) {
            state.activeVehicle = nearest;
            state.camYaw = nearest.yaw;
            playerGroup.visible = false;
            setInVehicle(true);
            setNearbyVehicleLabel(null);
            state.lastNearbyId = null;
          }
        }
      }

      if (state.activeVehicle) {
        // --- MODE CONDUITE VÉHICULE ---
        const car = state.activeVehicle;
        const maxSpeed = sprint ? 38 : 26;
        const accel = sprint ? 26 : 18;

        if (Math.abs(forwardInput) > 0.05) {
          car.speed += forwardInput * accel * dt;
        } else {
          // Frein moteur progressif
          const drag = Math.exp(-3.2 * dt);
          car.speed *= drag;
          if (Math.abs(car.speed) < 0.15) car.speed = 0;
        }
        car.speed = Math.max(-12, Math.min(maxSpeed, car.speed));

        // Braquage progressif
        const targetSteer = -turnInput * 0.45;
        car.steerAngle = THREE.MathUtils.damp(car.steerAngle, targetSteer, 8, dt);

        if (Math.abs(car.speed) > 0.2) {
          const dirSign = car.speed >= 0 ? 1 : -1;
          const turnRate = 1.9 * (Math.min(1, Math.abs(car.speed) / 8));
          car.yaw += -turnInput * dirSign * turnRate * dt;
        }

        // Le nez du véhicule pointe vers -Z local
        const dx = -Math.sin(car.yaw) * car.speed * dt;
        const dz = -Math.cos(car.yaw) * car.speed * dt;
        const nextPos = resolveWorldMovement(car.x, car.z, car.x + dx, car.z + dz, 1.95, colliders);
        if (nextPos.collided) {
          car.speed *= 0.42;
        }
        car.x = nextPos.x;
        car.z = nextPos.z;
        const groundY = getGroundHeightAt(car.x, car.z);
        const aheadY = getGroundHeightAt(
          car.x - Math.sin(car.yaw) * 1.5,
          car.z - Math.cos(car.yaw) * 1.5,
        );
        const pitch = Math.atan2(aheadY - groundY, 1.5);

        car.group.position.set(car.x, groundY + 0.08, car.z);
        car.group.rotation.set(pitch, car.yaw, 0);

        // Rotation des roues (GLB centrées si montées, sinon fallback procédural)
        car.wheelSpin -= (car.speed * dt) / Math.max(0.18, car.wheelRadius);
        if (car.glbWheelNodes.length > 0) {
          for (const w of car.glbWheelNodes) {
            w.rotation.x = car.wheelSpin;
          }
        } else {
          for (const w of car.wheelMeshes) {
            w.rotation.x = car.wheelSpin;
          }
          for (const pivot of car.frontPivots) {
            pivot.rotation.y = car.steerAngle;
          }
        }

        // Joueur suit le véhicule
        state.px = car.x;
        state.pz = car.z;
        state.py = groundY;
        state.pYaw = car.yaw;

        // Auto-alignement doux de la caméra derrière le véhicule en mouvement
        if (inputRef.current.camPointerId === null && Math.abs(car.speed) > 1.5) {
          const diff = Math.atan2(
            Math.sin(car.yaw - state.camYaw),
            Math.cos(car.yaw - state.camYaw),
          );
          state.camYaw += diff * Math.min(1, dt * 3.2);
        }

        const kmh = Math.round(Math.abs(car.speed) * 3.6);
        if (kmh !== state.lastSpeedKmh) {
          state.lastSpeedKmh = kmh;
          setSpeedKmh(kmh);
        }

        // Caméra TPS voiture (distance + léger boost FOV)
        const camDist = 8.4 + Math.min(2.2, Math.abs(car.speed) * 0.06);
        const targetFov = 58 + Math.min(10, Math.abs(car.speed) * 0.28);
        const nextCarFov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
        if (Math.abs(nextCarFov - camera.fov) > 0.01) {
          camera.fov = nextCarFov;
          camera.updateProjectionMatrix();
        }

        _camDesired.set(
          car.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * camDist,
          groundY + 2.2 + Math.sin(state.camPitch) * camDist,
          car.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * camDist,
        );
        _camLookAt.set(car.x, groundY + 1.5, car.z);
      } else {
        // --- MODE À PIED ---
        const moveMag = Math.min(1, Math.hypot(turnInput, forwardInput));
        const crouchHeld =
          inputRef.current.crouchToggle || keys.has('ControlLeft') || keys.has('ControlRight');

        // Saut / gravité / amorti d'atterrissage
        if (inputRef.current.pendingJump) {
          inputRef.current.pendingJump = false;
          if (state.jumpY <= 0.02 && state.jumpVel <= 0.1) {
            state.jumpVel = 8.4;
            state.jumpY = 0.021;
            if (inputRef.current.crouchToggle) {
              inputRef.current.crouchToggle = false;
              setCrouchActive(false);
            }
          }
        }
        const wasAirborne = state.jumpY > 0.001 || state.jumpVel > 0;
        if (wasAirborne) {
          state.jumpVel -= 24 * dt;
          state.jumpY += state.jumpVel * dt;
          if (state.jumpY <= 0) {
            state.jumpY = 0;
            const impactStrength = THREE.MathUtils.clamp(Math.abs(state.jumpVel) / 10, 0.35, 1);
            state.jumpVel = 0;
            state.landImpact = Math.max(state.landImpact, impactStrength);
          }
        }
        state.landImpact = THREE.MathUtils.damp(state.landImpact, 0, 8.5, dt);
        const targetAir = state.jumpY > 0.02 ? 1 : 0;
        state.airBlend = THREE.MathUtils.damp(state.airBlend, targetAir, targetAir > 0 ? 14 : 16, dt);

        const targetCrouch = crouchHeld && targetAir === 0 ? 1 : 0;
        state.crouchBlend = THREE.MathUtils.damp(state.crouchBlend, targetCrouch, 11, dt);

        let targetMoveBlend = 0;
        let targetSprintBlend = 0;
        let targetTurnLean = 0;
        const walkSpeed =
          state.crouchBlend > 0.5 ? 2.9 : sprint && !crouchHeld ? 11.2 : 5.6;
        if (moveMag > 0.06) {
          _forwardVec.set(-Math.sin(state.camYaw), 0, -Math.cos(state.camYaw));
          _rightVec.set(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw));
          _moveDir
            .set(0, 0, 0)
            .addScaledVector(_forwardVec, forwardInput)
            .addScaledVector(_rightVec, turnInput);
          if (_moveDir.lengthSq() > 0.0001) {
            _moveDir.normalize();
            const next = resolveWorldMovement(
              state.px,
              state.pz,
              state.px + _moveDir.x * walkSpeed * moveMag * dt,
              state.pz + _moveDir.z * walkSpeed * moveMag * dt,
              0.6,
              colliders,
            );
            state.px = next.x;
            state.pz = next.z;
            const desiredYaw = Math.atan2(_moveDir.x, _moveDir.z);
            const yawDiff = Math.atan2(
              Math.sin(desiredYaw - state.pYaw),
              Math.cos(desiredYaw - state.pYaw),
            );
            state.pYaw += yawDiff * Math.min(1, dt * 11);
            targetTurnLean = THREE.MathUtils.clamp(yawDiff * 1.4, -1, 1) * moveMag;
          }
          targetMoveBlend = moveMag * (1 - state.crouchBlend * 0.45);
          targetSprintBlend = sprint && !crouchHeld ? moveMag : 0;
        }
        state.turnLean = THREE.MathUtils.damp(state.turnLean, targetTurnLean, 9, dt);

        // Transitions douces IDLE <-> WALK (cameraman_walking.glb) <-> SPRINT / JUMP / CROUCH
        const moveLambda = targetMoveBlend > state.moveBlend ? 12 : 14;
        state.moveBlend = THREE.MathUtils.damp(state.moveBlend, targetMoveBlend, moveLambda, dt);
        state.sprintBlend = THREE.MathUtils.damp(state.sprintBlend, targetSprintBlend, 9, dt);
        const cadence = THREE.MathUtils.lerp(7.6, 11.4, state.sprintBlend);
        if (state.moveBlend > 0.01 && state.airBlend < 0.5) {
          state.gaitPhase += dt * cadence * Math.max(0.35, state.moveBlend);
        }

        const nextAnimState: 'idle' | 'walk' | 'sprint' | 'jump' | 'crouch' =
          state.airBlend > 0.35
            ? 'jump'
            : state.crouchBlend > 0.45
              ? 'crouch'
              : state.moveBlend < 0.05
                ? 'idle'
                : state.sprintBlend > 0.45
                  ? 'sprint'
                  : 'walk';
        if (nextAnimState !== state.lastAnimState) {
          state.lastAnimState = nextAnimState;
          setAnimState(nextAnimState);
        }

        state.py = getGroundHeightAt(state.px, state.pz);
        playerGroup.position.set(state.px, state.py + 0.08 + state.jumpY, state.pz);
        playerGroup.rotation.y = state.pYaw;

        if (maleRig) {
          if (maleMixer && maleWalkAction && maleWalkData) {
            const actualHorizSpeed = walkSpeed * state.moveBlend;
            const timeScale = THREE.MathUtils.clamp(
              (actualHorizSpeed / Math.max(1, maleWalkData.naturalSpeedMps)) * 0.54,
              0.45,
              1.85,
            );
            const phase01 =
              maleWalkData.durationSec > 0
                ? maleWalkAction.time / maleWalkData.durationSec
                : 0;
            const bobY = sampleWalkBobY(maleWalkData.bobCurveY, phase01);
            updateMaleGlbWithWalkClip(
              maleRig,
              maleMixer,
              maleWalkAction,
              dt,
              timeScale,
              bobY,
              state.gaitPhase,
              elapsedSec,
              state.moveBlend,
              state.sprintBlend,
              accountRef.current.character.age,
            );
          } else {
            updateMaleGaitAnimation(
              maleRig,
              state.gaitPhase,
              elapsedSec,
              state.moveBlend,
              state.sprintBlend,
              accountRef.current.character.age,
            );
          }
          // Superpose les postures anatomiques : virage, accroupi, saut et atterrissage
          applyMaleBodyActionPose(maleRig, {
            crouchBlend: state.crouchBlend,
            airBlend: state.airBlend,
            verticalVel: state.jumpVel,
            landImpact: state.landImpact,
            turnLean: state.turnLean,
          });
        } else if (femaleRig) {
          updateFemaleGaitAnimation(
            femaleRig,
            state.gaitPhase,
            elapsedSec,
            state.moveBlend,
            state.sprintBlend,
          );
        }

        // Vérifier proximité d'un véhicule interactif
        const nearest = findNearestVehicle();
        const nearestId = nearest ? nearest.def.id : null;
        if (nearestId !== state.lastNearbyId) {
          state.lastNearbyId = nearestId;
          setNearbyVehicleLabel(nearest ? nearest.def.label : null);
        }

        // Caméra TPS joueur
        const nextWalkFov = THREE.MathUtils.damp(camera.fov, 58, 5, dt);
        if (Math.abs(nextWalkFov - camera.fov) > 0.01) {
          camera.fov = nextWalkFov;
          camera.updateProjectionMatrix();
        }
        const camDist = 7.2;
        const camFocusOffsetY = state.jumpY * 0.45 - state.crouchBlend * 0.25;
        _camDesired.set(
          state.px + Math.sin(state.camYaw) * Math.cos(state.camPitch) * camDist,
          state.py + 2.0 + camFocusOffsetY + Math.sin(state.camPitch) * camDist,
          state.pz + Math.cos(state.camYaw) * Math.cos(state.camPitch) * camDist,
        );
        _camLookAt.set(state.px, state.py + 1.35 + camFocusOffsetY, state.pz);
      }

      // Recul de sécurité de la caméra TPS devant les murs et enseignes
      const safeCam = computeSafeCameraPosition(
        _camLookAt.x,
        _camLookAt.y,
        _camLookAt.z,
        _camDesired.x,
        _camDesired.y,
        _camDesired.z,
        colliders,
        0.65,
      );
      _camDesired.set(safeCam.x, safeCam.y, safeCam.z);

      // Suivi dynamique du frustum d'ombres solaires + rafraîchissement économe (évite de re-dessiner l'ombre à chaque frame)
      if (sunLight.castShadow) {
        state.shadowFrameTick += 1;
        const sdx = state.px - state.lastShadowX;
        const sdz = state.pz - state.lastShadowZ;
        const movedFar = sdx * sdx + sdz * sdz > 6.25; // > 2.5 m
        const isMoving = Boolean(state.activeVehicle && Math.abs(state.activeVehicle.speed) > 0.3) || state.moveBlend > 0.1;
        if (movedFar || (isMoving && state.shadowFrameTick >= 4)) {
          state.lastShadowX = state.px;
          state.lastShadowZ = state.pz;
          state.shadowFrameTick = 0;
          sunLight.position.set(state.px + 95, state.py + 58, state.pz - 140);
          sunLight.target.position.set(state.px, state.py, state.pz);
          sunLight.target.updateMatrixWorld();
          renderer.shadowMap.needsUpdate = true;
        }
      }

      // Distance culling dynamique des bâtiments/props hors champ proche (se déclenche tous les 4m)
      githubCity.updateVisibility(state.px, state.pz);

      // Lissage exponentiel caméra TPS (réaction instantanée en cas d'obstacle)
      const camLambda = safeCam.blocked ? 22 : isSoftwareGl ? 18 : 9;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camDesired.x, camLambda, dt);
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        Math.max(state.py + 1.05, _camDesired.y),
        camLambda,
        dt,
      );
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camDesired.z, camLambda, dt);
      camera.lookAt(_camLookAt);

      // Mise à jour anneaux de repérage véhicules, grande roue, trafic et piétons
      city.ferrisWheelRotor.rotation.z = elapsedSec * 0.14;
      city.oceanTex.offset.y = elapsedSec * 0.015;
      city.oceanTex.offset.x = Math.sin(elapsedSec * 0.25) * 0.01;
      updateCityTraffic(city.trafficCars, dt, state.px, state.pz);
      city.pedestrians.update(dt);
      for (let i = 0; i < city.vehicles.length; i++) {
        const v = city.vehicles[i];
        const b = city.beaconMarkers[i];
        b.visible = state.activeVehicle !== v;
        b.position.set(v.x, getGroundHeightAt(v.x, v.z) + 0.145, v.z);
      }

      // Détection temps réel du quartier courant
      const dNow = getDistrictAt(state.px, state.pz);
      if (dNow.id !== state.lastDistrictId) {
        state.lastDistrictId = dNow.id;
        setDistrictName(dNow.name);
        setDistrictColor(dNow.color);
      }

      // Mise à jour audio urbain procédural (moteur, turbo, roulement, vent, quartiers animés)
      audio.update({
        dt,
        elapsedSec,
        inVehicle: Boolean(state.activeVehicle),
        speedAbs: state.activeVehicle ? Math.abs(state.activeVehicle.speed) : 0,
        turboActive: sprint && Boolean(state.activeVehicle),
        districtId: state.lastDistrictId,
      });

      // Rafraîchissement mini-carte (~15 Hz)
      state.minimapTimer += dt;
      if (state.minimapTimer >= 0.06 && minimapRef.current) {
        state.minimapTimer = 0;
        drawMinimap(
          minimapRef.current,
          state.px,
          state.pz,
          state.pYaw,
          buildings,
          reservedLots,
          city.vehicles,
          city.trafficCars,
          state.activeVehicle?.def.id ?? null,
        );
      }
    };

    // Rendu immédiat du premier frame + dessin initial de la mini-carte
    if (minimapRef.current) {
      drawMinimap(
        minimapRef.current,
        state.px,
        state.pz,
        state.pYaw,
        buildings,
        reservedLots,
        city.vehicles,
        city.trafficCars,
        null,
      );
    }
    stepSimulation(0.016, 0);
    renderer.render(scene, camera);

    const afterDraw = (cb: () => void) => {
      if (disposed || isContextLost) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl.isContextLost?.()) return;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || isContextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 40);
        }
      };
      frameId = window.setTimeout(poll, 8);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.06, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      if (!isContextLost) {
        stepSimulation(dt, (now - startTime) / 1000);
        renderer.render(scene, camera);
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    const handleResize = () => {
      if (disposed || isContextLost || !container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      observer.disconnect();
      audio.dispose();
      audioRef.current = null;
      if (maleMixer) {
        maleMixer.stopAllAction();
        if (maleRig) maleMixer.uncacheRoot(maleRig.model);
        maleMixer = null;
      }
      if (maleRig) maleRig.dispose();
      if (femaleRig) femaleRig.dispose();
      window.clearTimeout(vehicleStartTimer);
      githubVehicles?.dispose();
      githubCity.dispose();
      city.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const canInteract = inVehicle || nearbyVehicleLabel !== null;

  return (
    <main
      data-testid="stage-open-world"
      aria-label="Monde ouvert jouable VICE CITY"
      className="fixed inset-0 overflow-hidden bg-[#090d24] text-white select-none touch-none"
      style={
        settings.brightness !== 100
          ? { filter: `brightness(${Math.max(0.7, Math.min(1.3, settings.brightness / 100))})` }
          : undefined
      }
    >
      {/* Viewport 3D plein écran + zone de glissement pour orienter la caméra TPS */}
      <div
        ref={mountRef}
        data-testid="open-world-canvas"
        data-avatar-ready={avatarReady ? 'true' : 'false'}
        data-skeleton-source={skeletonSource}
        data-walk-clip={walkClipReady ? 'cameraman-glb' : 'fallback'}
        data-walk-error={walkClipError || undefined}
        data-anim-state={animState}
        data-city-assets-loaded={cityAssetsLoaded}
        data-city-assets-total={cityAssetsTotal}
        data-city-instances-loaded={cityInstancesLoaded}
        data-city-assets-failed={cityAssetsFailed}
        data-vehicles-loaded={vehiclesLoaded}
        data-vehicles-total={vehiclesTotal}
        data-vehicles-replaced={vehiclesReplaced}
        data-vehicles-failed={vehiclesFailed}
        onPointerDown={handleCameraPointerDown}
        onPointerMove={handleCameraPointerMove}
        onPointerUp={handleCameraPointerUp}
        onPointerCancel={handleCameraPointerUp}
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {contextLost && (
        <div
          role="alert"
          data-testid="webgl-context-lost"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#090d24]/90 px-6 text-center"
        >
          <p className="font-display text-sm sm:text-base tracking-[0.12em] uppercase text-white">
            Réinitialisation de l’affichage 3D…
          </p>
        </div>
      )}

      {/* HAUT GAUCHE : Mini-carte temps réel + badge profil/soldes conservés */}
      <div className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex items-start gap-2.5 sm:gap-3">
        <div className="rounded-xl overflow-hidden border border-[#38bdf8]/50 bg-[#080c18]/92 shadow-[0_10px_28px_rgba(0,0,0,0.65)] shrink-0">
          <canvas
            ref={minimapRef}
            data-testid="open-world-minimap"
            width={116}
            height={116}
            className="block w-[88px] h-[88px] sm:w-[116px] sm:h-[116px]"
          />
        </div>

        <div className="rounded-xl bg-[#0b0d18]/88 border border-white/15 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_8px_22px_rgba(0,0,0,0.55)] space-y-1">
          <p className="font-display font-bold text-xs sm:text-sm tracking-wide text-white leading-none">
            {account.character.name}
          </p>
          <p
            data-testid="open-world-level"
            className="font-mono-num text-[10px] sm:text-[11px] text-[#7dd3fc] uppercase tracking-wider"
          >
            Niveau {account.level}
          </p>
          <div className="flex items-center gap-2.5 pt-0.5 font-mono-num text-[11px] sm:text-xs">
            <span className="inline-flex items-center gap-1 text-[#fde68a]">
              <Coins className="w-3 h-3 text-[#fbbf24]" />
              <span data-testid="open-world-coins">{account.coins.toLocaleString('fr-FR')}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[#bae6fd]">
              <Gem className="w-3 h-3 text-[#38bdf8]" />
              <span data-testid="open-world-diamonds">
                {account.diamonds.toLocaleString('fr-FR')}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* HAUT CENTRE : Nom du quartier courant + compteur vitesse en voiture */}
      <div className="pointer-events-none absolute top-3 sm:top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1">
        <div
          data-testid="open-world-district"
          className="inline-flex items-center gap-2 px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-xl bg-[#0b0d18]/88 border border-white/15 shadow-[0_8px_22px_rgba(0,0,0,0.55)]"
        >
          <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" style={{ color: districtColor }} />
          <span className="font-display font-bold tracking-[0.14em] text-xs sm:text-sm uppercase text-white whitespace-nowrap">
            {districtName}
          </span>
        </div>

        {inVehicle && (
          <div
            data-testid="open-world-speed"
            className="font-mono-num font-bold text-xs sm:text-sm px-3 py-0.5 rounded-lg bg-[#0b0d18]/88 border border-[#f472b6]/45 text-[#f9a8d4]"
          >
            {speedKmh} km/h
          </div>
        )}

        {cityAssetsLoaded < cityAssetsTotal && (
          <div
            data-testid="open-world-city-loading"
            className="font-mono-num text-[10px] sm:text-[11px] tracking-wider uppercase px-2.5 py-0.5 rounded-lg bg-[#0b0d18]/85 border border-[#38bdf8]/35 text-[#bae6fd]"
          >
            Chargement ville {cityAssetsLoaded}/{cityAssetsTotal}
          </div>
        )}
      </div>

      {/* HAUT DROITE : Son (Mute), « Recentrer la caméra » et « Retour au lobby » */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          data-testid="open-world-audio-btn"
          onClick={toggleAudioMute}
          aria-pressed={audioMuted}
          title={audioMuted ? 'Activer le son' : 'Couper le son'}
          aria-label={audioMuted ? 'Activer le son' : 'Couper le son'}
          className={`inline-flex items-center justify-center w-[40px] h-[40px] sm:w-[44px] sm:h-[44px] rounded-xl bg-[#0b0d18]/88 hover:bg-[#191e30]/95 border transition-colors cursor-pointer shrink-0 shadow-[0_8px_22px_rgba(0,0,0,0.55)] ${
            audioMuted
              ? 'border-[#f472b6]/55 text-[#f9a8d4]'
              : 'border-white/15 hover:border-[#38bdf8]/60 text-[#7dd3fc]'
          }`}
        >
          {audioMuted ? (
            <VolumeX className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          ) : (
            <Volume2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          )}
        </button>

        <button
          type="button"
          data-testid="open-world-recenter-btn"
          onClick={() => {
            unlockAudio();
            inputRef.current.pendingRecenter = true;
          }}
          title="Recentrer la caméra (C)"
          aria-label="Recentrer la caméra"
          className="inline-flex items-center justify-center w-[40px] h-[40px] sm:w-[44px] sm:h-[44px] rounded-xl bg-[#0b0d18]/88 hover:bg-[#191e30]/95 border border-white/15 hover:border-[#38bdf8]/60 text-[#7dd3fc] transition-colors cursor-pointer shrink-0 shadow-[0_8px_22px_rgba(0,0,0,0.55)]"
        >
          <LocateFixed className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </button>

        <button
          type="button"
          data-testid="back-to-lobby-btn"
          onClick={onBackToLobby}
          aria-label="Retour au lobby"
          className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#0b0d18]/88 hover:bg-[#191e30]/95 border border-white/15 hover:border-[#38bdf8]/60 text-xs sm:text-sm font-display font-semibold tracking-[0.1em] text-white transition-colors cursor-pointer whitespace-nowrap shadow-[0_8px_22px_rgba(0,0,0,0.55)]"
        >
          <ArrowLeft className="w-4 h-4 text-[#38bdf8]" />
          <span>Retour au lobby</span>
        </button>
      </div>

      {/* BAS GAUCHE : Joystick tactile analogique */}
      <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 z-20 flex flex-col items-start gap-2">
        <div
          ref={joystickBaseRef}
          data-testid="open-world-joystick"
          onPointerDown={handleJoystickStart}
          onPointerMove={handleJoystickMove}
          onPointerUp={handleJoystickEnd}
          onPointerCancel={handleJoystickEnd}
          aria-label="Joystick de déplacement"
          className="relative w-[96px] h-[96px] sm:w-[116px] sm:h-[116px] rounded-full bg-[#0b0d18]/65 border-2 border-white/25 flex items-center justify-center touch-none cursor-pointer shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <div
            ref={joystickKnobRef}
            className="w-[40px] h-[40px] sm:w-[48px] sm:h-[48px] rounded-full bg-[#38bdf8]/80 border-2 border-white/80 shadow-[0_0_16px_rgba(56,189,248,0.65)] pointer-events-none"
          />
        </div>
        <p className="pointer-events-none hidden lg:block text-[10px] tracking-[0.12em] uppercase text-slate-200/80 bg-[#0b0d18]/75 px-2.5 py-1 rounded-md border border-white/10">
          ZQSD / WASD · Shift · Espace · X/Ctrl · E · C
        </p>
      </div>

      {/* BAS DROITE : Boutons Sauter, Accroupir, Sprint / Turbo + Interagir (Monter / Sortir) */}
      <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 flex items-end gap-2 sm:gap-3">
        {!inVehicle && (
          <>
            <button
              type="button"
              data-testid="open-world-crouch-btn"
              aria-pressed={crouchActive}
              onClick={() => {
                unlockAudio();
                const next = !inputRef.current.crouchToggle;
                inputRef.current.crouchToggle = next;
                setCrouchActive(next);
              }}
              className={`inline-flex flex-col items-center justify-center w-[58px] h-[58px] sm:w-[66px] sm:h-[66px] rounded-2xl border-2 text-[9px] sm:text-[10px] font-display font-bold tracking-wider uppercase transition-colors cursor-pointer touch-none shadow-[0_10px_24px_rgba(0,0,0,0.55)] ${
                crouchActive
                  ? 'bg-[#7c3aed]/90 border-[#c4b5fd] text-white'
                  : 'bg-[#0b0d18]/82 border-white/20 text-slate-100 hover:border-[#a78bfa]/60'
              }`}
            >
              <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5 text-[#c4b5fd]" />
              <span>Accroupi</span>
            </button>

            <button
              type="button"
              data-testid="open-world-jump-btn"
              onPointerDown={() => {
                unlockAudio();
                inputRef.current.pendingJump = true;
              }}
              className="inline-flex flex-col items-center justify-center w-[62px] h-[62px] sm:w-[70px] sm:h-[70px] rounded-2xl border-2 border-white/20 bg-[#0b0d18]/82 hover:border-[#38bdf8]/60 active:bg-[#0284c7]/90 active:border-[#7dd3fc] text-[9px] sm:text-[10px] font-display font-bold tracking-wider uppercase text-slate-100 transition-colors cursor-pointer touch-none shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
            >
              <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5 text-[#38bdf8]" />
              <span>Sauter</span>
            </button>
          </>
        )}

        <button
          type="button"
          data-testid="open-world-sprint-btn"
          onPointerDown={() => {
            unlockAudio();
            inputRef.current.sprintBtn = true;
            setSprintHeld(true);
          }}
          onPointerUp={() => {
            inputRef.current.sprintBtn = false;
            setSprintHeld(false);
          }}
          onPointerLeave={() => {
            inputRef.current.sprintBtn = false;
            setSprintHeld(false);
          }}
          onPointerCancel={() => {
            inputRef.current.sprintBtn = false;
            setSprintHeld(false);
          }}
          aria-pressed={sprintHeld}
          className={`inline-flex flex-col items-center justify-center w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] rounded-2xl border-2 text-[10px] sm:text-xs font-display font-bold tracking-wider uppercase transition-colors cursor-pointer touch-none shadow-[0_10px_24px_rgba(0,0,0,0.55)] ${
            sprintHeld
              ? 'bg-[#2563eb]/90 border-[#7dd3fc] text-white'
              : 'bg-[#0b0d18]/82 border-white/20 text-slate-100 hover:border-[#38bdf8]/60'
          }`}
        >
          <Zap className="w-5 h-5 mb-0.5 text-[#38bdf8]" />
          <span>{inVehicle ? 'Turbo' : 'Sprint'}</span>
        </button>

        <button
          type="button"
          data-testid="open-world-interact-btn"
          disabled={!canInteract}
          onClick={() => {
            unlockAudio();
            inputRef.current.pendingInteract = true;
          }}
          className={`inline-flex flex-col items-center justify-center w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] rounded-2xl border-2 text-[10px] sm:text-xs font-display font-bold tracking-wider uppercase transition-all cursor-pointer touch-none shadow-[0_10px_26px_rgba(0,0,0,0.6)] ${
            inVehicle
              ? 'bg-[#7c1c48]/92 border-[#f472b6] text-white'
              : nearbyVehicleLabel
                ? 'vice-enter-button border-white/45 text-white'
                : 'bg-[#0b0d18]/60 border-white/10 text-slate-500 cursor-not-allowed'
          }`}
        >
          <Car className="w-5 h-5 sm:w-6 sm:h-6 mb-0.5" />
          <span>{inVehicle ? 'Sortir' : nearbyVehicleLabel ? 'Monter' : 'Interagir'}</span>
        </button>
      </div>
    </main>
  );
}
