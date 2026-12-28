import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  applyFemaleGlbProfile,
  loadOfficialFemaleGlbRig,
  updateFemaleGlbAnimation,
  type FemaleGlbRig,
} from '../three/femaleGlbAvatar';
import {
  applyMaleGlbProfile,
  loadOfficialMaleGlbRig,
  updateMaleGlbAnimation,
  type MaleGlbRig,
} from '../three/maleGlbAvatar';
import { createStudioTextures } from '../three/proceduralTextures';
import type { FinalizedCharacter } from '../utils/characterConfig';
import type { GameSettings } from '../utils/gameSettings';

interface MainMenuAvatarStageProps {
  character: FinalizedCharacter;
  settings: GameSettings;
  frameLift?: boolean;
}

let cachedIsSoftwareWebGLMenu: boolean | null = null;
function detectSoftwareWebGL(): boolean {
  if (cachedIsSoftwareWebGLMenu !== null) return cachedIsSoftwareWebGLMenu;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedIsSoftwareWebGLMenu = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareWebGLMenu = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedIsSoftwareWebGLMenu;
  } catch {
    cachedIsSoftwareWebGLMenu = true;
    return true;
  }
}

/**
 * Scène 3D transparente posant exactement l'avatar GLB créé au centre de l'esplanade
 * nocturne de VICE CITY, avec rotation tactile/souris 360° et respiration naturelle.
 */
export function MainMenuAvatarStage({
  character,
  settings,
  frameLift = false,
}: MainMenuAvatarStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const characterRef = useRef(character);
  const settingsRef = useRef(settings);
  const frameLiftRef = useRef(frameLift);
  const maleGlbRef = useRef<MaleGlbRig | null>(null);
  const femaleGlbRef = useRef<FemaleGlbRig | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  characterRef.current = character;
  settingsRef.current = settings;
  frameLiftRef.current = frameLift;

  // Applique les modifications (peau, taille, morphologie, âge) sans détruire le contexte WebGL
  useEffect(() => {
    if (maleGlbRef.current) {
      applyMaleGlbProfile(maleGlbRef.current, character);
      renderNowRef.current?.();
    } else if (femaleGlbRef.current) {
      applyFemaleGlbProfile(femaleGlbRef.current, character);
      renderNowRef.current?.();
    }
  }, [character]);

  // Mise à jour fluide des paramètres de commande et de résolution sans recréer le modèle
  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      const signX = settings.invertX ? -1 : 1;
      controls.rotateSpeed = 0.85 * settings.cameraSensitivity * signX;
    }
    const renderer = rendererRef.current;
    const container = mountRef.current;
    if (renderer && container) {
      const isSoftware = detectSoftwareWebGL();
      const baseDpr =
        isSoftware || settings.graphicsQuality === 'low'
          ? 1
          : settings.graphicsQuality === 'medium'
            ? Math.min(window.devicePixelRatio, 1.5)
            : Math.min(window.devicePixelRatio, 2);
      const nextPixelRatio = Math.max(0.65, baseDpr * settings.resolutionScale);
      const nextW = Math.max(200, container.clientWidth);
      const nextH = Math.max(200, container.clientHeight);
      if (Math.abs(renderer.getPixelRatio() - nextPixelRatio) > 0.01) {
        renderer.setPixelRatio(nextPixelRatio);
        renderer.setSize(nextW, nextH);
        renderNowRef.current?.();
      }
    }
  }, [
    settings.cameraSensitivity,
    settings.invertX,
    settings.graphicsQuality,
    settings.resolutionScale,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(200, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    const isShort = height < 460;
    const quality = settingsRef.current.graphicsQuality;
    const enableShadows = !isSoftwareGl && quality !== 'low';

    const scene = new THREE.Scene();

    const heightRatio =
      characterRef.current.heightCm / (characterRef.current.gender === 'male' ? 182 : 170);
    const computeFraming = (h: number) => {
      const short = h < 480;
      const liftOffset = frameLiftRef.current ? -0.34 : 0;
      return {
        dist: frameLiftRef.current ? (short ? 5.1 : 5.05) : short ? 4.4 : 4.35,
        targetY: (short ? 1.02 : 1.04) * heightRatio + liftOffset,
        camY: (short ? 1.2 : 1.22) * heightRatio + liftOffset,
      };
    };
    const initFraming = computeFraming(height);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, initFraming.camY, initFraming.dist);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && quality !== 'low',
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0x000000, 0);

    const baseDpr =
      isSoftwareGl || quality === 'low'
        ? 1
        : quality === 'medium'
          ? Math.min(window.devicePixelRatio, 1.5)
          : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(Math.max(0.65, baseDpr * settingsRef.current.resolutionScale));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = enableShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    let disposed = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) {
        setLoadError('Le contexte graphique WebGL a été interrompu.');
        setModelReady(false);
      }
    };
    const handleContextRestored = () => {
      if (!disposed) {
        setLoadError(null);
        setRetryToken((t) => t + 1);
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const maxAniso = quality === 'low' ? 1 : renderer.capabilities.getMaxAnisotropy();
    const textures = createStudioTextures(maxAniso);

    const isMale = characterRef.current.gender === 'male';
    const hemi = new THREE.HemisphereLight('#b5c9f5', '#0e0b1a', isMale ? 0.62 : 0.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff4eb', isMale ? 1.65 : 1.18);
    keyLight.position.set(2.2, 3.8, 3.6);
    keyLight.castShadow = enableShadows;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2;
      keyLight.shadow.camera.right = 2;
      keyLight.shadow.camera.top = 2.8;
      keyLight.shadow.camera.bottom = -0.4;
    }
    scene.add(keyLight);

    // Rim lights alignés sur l'horizon néon bleu/violet/rose de la baie
    const violetRim = new THREE.DirectionalLight('#a855f7', 1.35);
    violetRim.position.set(-3.2, 2.2, -1.9);
    scene.add(violetRim);

    const blueRim = new THREE.DirectionalLight('#38bdf8', 1.25);
    blueRim.position.set(3.2, 2.0, -1.7);
    scene.add(blueRim);

    const pinkBack = new THREE.DirectionalLight('#ff3e9d', 0.52);
    pinkBack.position.set(0, 1.4, -3.5);
    scene.add(pinkBack);

    const faceFill = new THREE.PointLight('#dce7ff', isMale ? 0.78 : 0.22, 6, 2);
    faceFill.position.set(-0.9, 1.82, 2.5);
    scene.add(faceFill);

    // Ombre de contact douce + fin anneau lumineux au sol sur l'esplanade
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.76, 40),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.76,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.002;
    scene.add(shadowDisc);

    const floorGlowOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.585, 64),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: quality === 'low' ? 0.35 : 0.62,
        side: THREE.DoubleSide,
      }),
    );
    floorGlowOuter.rotation.x = -Math.PI / 2;
    floorGlowOuter.position.y = 0.004;
    scene.add(floorGlowOuter);

    const floorGlowInner = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.435, 64),
      new THREE.MeshBasicMaterial({
        color: '#a855f7',
        transparent: true,
        opacity: quality === 'low' ? 0.25 : 0.48,
        side: THREE.DoubleSide,
      }),
    );
    floorGlowInner.rotation.x = -Math.PI / 2;
    floorGlowInner.position.y = 0.005;
    scene.add(floorGlowInner);

    // Contrôles caméra 360° fluides (sans gêner la silhouette centrale)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, initFraming.targetY, 0);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 1.65;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    const signX = settingsRef.current.invertX ? -1 : 1;
    controls.rotateSpeed = 0.85 * settingsRef.current.cameraSensitivity * signX;
    controls.update();
    controlsRef.current = controls;

    const startTime = performance.now();
    let frameId = 0;

    const renderNow = () => {
      if (disposed) return;
      const elapsedSec = (performance.now() - startTime) / 1000;
      if (maleGlbRef.current) {
        updateMaleGlbAnimation(maleGlbRef.current, elapsedSec, characterRef.current.age);
      } else if (femaleGlbRef.current) {
        updateFemaleGlbAnimation(femaleGlbRef.current, elapsedSec);
      }
      controls.update();
      renderer.render(scene, camera);
    };
    renderNowRef.current = renderNow;

    setModelReady(false);
    setLoadError(null);

    const loadPromise = isMale
      ? loadOfficialMaleGlbRig(maxAniso, enableShadows).then((glbRig) => {
          if (disposed) {
            glbRig.dispose();
            return;
          }
          applyMaleGlbProfile(glbRig, characterRef.current);
          scene.add(glbRig.root);
          maleGlbRef.current = glbRig;
        })
      : loadOfficialFemaleGlbRig(maxAniso, enableShadows).then((glbRig) => {
          if (disposed) {
            glbRig.dispose();
            return;
          }
          applyFemaleGlbProfile(glbRig, characterRef.current);
          scene.add(glbRig.root);
          femaleGlbRef.current = glbRig;
        });

    loadPromise
      .then(() => {
        if (disposed) return;
        setModelReady(true);
        renderNow();
      })
      .catch((err) => {
        if (disposed) return;
        setLoadError(
          err instanceof Error ? err.message : 'Impossible de charger votre avatar 3D.',
        );
        setModelReady(false);
      });

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      renderNow();
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      const f = computeFraming(h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      controls.target.set(0, f.targetY, 0);
      camera.position.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, f.dist)));
      camera.position.y = f.camY;
      renderer.setSize(w, h);
      renderNow();
    };

    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    renderNow();
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      observer.disconnect();
      controls.dispose();
      if (maleGlbRef.current) {
        maleGlbRef.current.dispose();
        maleGlbRef.current = null;
      }
      if (femaleGlbRef.current) {
        femaleGlbRef.current.dispose();
        femaleGlbRef.current = null;
      }
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      controlsRef.current = null;
      renderNowRef.current = null;
    };
  }, [character.gender, frameLift, retryToken]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        data-testid="main-menu-avatar-stage"
        data-gender={character.gender}
        data-skin-tone={character.skinToneId}
        data-loaded={modelReady ? 'true' : 'false'}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      />

      {!modelReady && !loadError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#38bdf8]/30 border-t-[#a855f7] animate-spin" />
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="font-display font-semibold text-sm text-white">
            Impossible de charger votre avatar 3D
          </p>
          <button
            type="button"
            onClick={() => setRetryToken((t) => t + 1)}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-black/75 border border-[#38bdf8]/50 hover:bg-black cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}
    </div>
  );
}
