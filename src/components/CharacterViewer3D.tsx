import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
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
import type { CharacterProfile } from '../utils/characterConfig';

interface CharacterViewer3DProps {
  profile: CharacterProfile;
  compact?: boolean;
}

let cachedIsSoftwareWebGL: boolean | null = null;
function detectSoftwareWebGL(): boolean {
  if (cachedIsSoftwareWebGL !== null) return cachedIsSoftwareWebGL;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedIsSoftwareWebGL = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareWebGL = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedIsSoftwareWebGL;
  } catch {
    cachedIsSoftwareWebGL = true;
    return true;
  }
}

/**
 * Studio 3D temps réel VICE CITY (fond noir et gris métallique, éclairage 3 points + néons violet/bleu).
 * Affiche le personnage complet de la tête aux pieds avec rotation 360° fluide.
 */
export function CharacterViewer3D({ profile, compact = false }: CharacterViewer3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<CharacterProfile>(profile);
  const maleGlbRef = useRef<MaleGlbRig | null>(null);
  const femaleGlbRef = useRef<FemaleGlbRig | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [loadProgress, setLoadProgress] = useState<number | null>(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);

  profileRef.current = profile;

  // Mise à jour immédiate de l'avatar sans jamais détruire ni recréer le canvas WebGL
  useEffect(() => {
    if (maleGlbRef.current) {
      applyMaleGlbProfile(maleGlbRef.current, profile);
      requestRenderRef.current?.();
    } else if (femaleGlbRef.current) {
      applyFemaleGlbProfile(femaleGlbRef.current, profile);
      requestRenderRef.current?.();
    }
  }, [profile]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(200, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0e14');
    scene.fog = new THREE.Fog('#0c0e14', 6.5, 16);

    const isShortViewport = height < 460;
    const baseDist = isShortViewport ? 4.65 : compact ? 4.15 : 4.05;
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, isShortViewport ? 1.12 : 1.18, baseDist);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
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

    // Environnement PBR de studio (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createStudioTextures(maxAniso);

    // Éclairage studio 3 points + accents néon violet / bleu électrique
    const isMaleScene = profileRef.current.gender === 'male';
    const hemi = new THREE.HemisphereLight('#bfd0f5', '#111218', isMaleScene ? 0.65 : 0.48);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff5ea', isMaleScene ? 1.85 : 1.25);
    keyLight.position.set(2.4, 4.0, 3.6);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.2;
      keyLight.shadow.camera.right = 2.2;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -0.5;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    // Rim lights VICE CITY : violet à gauche, bleu électrique à droite
    const violetRim = new THREE.DirectionalLight('#a855f7', 1.15);
    violetRim.position.set(-3.2, 2.2, -1.8);
    scene.add(violetRim);

    const blueRim = new THREE.DirectionalLight('#38bdf8', 1.05);
    blueRim.position.set(3.2, 2.0, -1.6);
    scene.add(blueRim);

    const faceFill = new THREE.PointLight('#dce7ff', isMaleScene ? 0.9 : 0.25, 6, 2);
    faceFill.position.set(-0.9, 1.85, 2.5);
    scene.add(faceFill);

    // Sol noir & gris métallique + podium circulaire
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({
        color: '#626675',
        map: textures.metalFloorAlbedo,
        roughnessMap: textures.metalFloorRoughness,
        roughness: 0.86,
        metalness: 0.24,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.09;
    floor.receiveShadow = true;
    scene.add(floor);

    const podiumBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.98, 0.09, 48),
      new THREE.MeshStandardMaterial({
        color: '#171920',
        roughness: 0.56,
        metalness: 0.48,
      }),
    );
    podiumBase.position.y = -0.045;
    podiumBase.receiveShadow = true;
    scene.add(podiumBase);

    const podiumRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.011, 12, 64),
      new THREE.MeshStandardMaterial({
        color: '#8b2cf5',
        emissive: '#6d28d9',
        emissiveIntensity: 1.9,
        roughness: 0.25,
        metalness: 0.5,
      }),
    );
    podiumRing.rotation.x = Math.PI / 2;
    podiumRing.position.y = -0.005;
    scene.add(podiumRing);

    const outerAccentRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.006, 8, 64),
      new THREE.MeshStandardMaterial({
        color: '#00b4ff',
        emissive: '#0284c7',
        emissiveIntensity: 1.3,
        roughness: 0.3,
      }),
    );
    outerAccentRing.rotation.x = Math.PI / 2;
    outerAccentRing.position.y = -0.082;
    scene.add(outerAccentRing);

    // Contact shadow directement sous les bottes
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 32),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.003;
    scene.add(shadowDisc);

    // Décor mural studio sombre en arc pour cadrer la rotation 360°
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#151820',
      roughness: 0.85,
      metalness: 0.28,
      side: THREE.BackSide,
    });
    const studioWall = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 6.2, 48, 1, true), wallMat);
    studioWall.position.y = 2.95;
    scene.add(studioWall);

    // Colonnes architecturales discrètes autour du studio
    const pillarGeo = new THREE.BoxGeometry(0.28, 5.8, 0.14);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#20242f',
      roughness: 0.55,
      metalness: 0.65,
    });
    const ledStripGeo = new THREE.BoxGeometry(0.025, 3.6, 0.04);
    const violetLedMat = new THREE.MeshBasicMaterial({ color: '#8b2cf5' });
    const blueLedMat = new THREE.MeshBasicMaterial({ color: '#00b4ff' });

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.sin(angle) * 6.45;
      const pz = Math.cos(angle) * 6.45;
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 2.8, pz);
      pillar.lookAt(0, 2.8, 0);
      scene.add(pillar);

      if (i % 2 === 0 || i === 1) {
        const strip = new THREE.Mesh(ledStripGeo, i % 2 === 0 ? violetLedMat : blueLedMat);
        strip.position.set(px * 0.985, 2.3, pz * 0.985);
        strip.lookAt(0, 2.3, 0);
        scene.add(strip);
      }
    }

    // Avatar : modèles GLB officiels chargés via GLTFLoader (aucun modèle de remplacement)
    const isMale = profileRef.current.gender === 'male';

    setModelReady(false);
    setLoadError(null);
    setLoadProgress(0);

    if (isMale) {
      loadOfficialMaleGlbRig(maxAniso, !isSoftwareGl, (fraction) => {
        if (disposed) return;
        setLoadProgress(fraction === null ? null : Math.round(fraction * 100));
      })
        .then((glbRig) => {
          if (disposed) {
            glbRig.dispose();
            return;
          }
          applyMaleGlbProfile(glbRig, profileRef.current);
          scene.add(glbRig.root);
          maleGlbRef.current = glbRig;
          setModelReady(true);
          setLoadProgress(100);
          requestRenderRef.current?.();
        })
        .catch((err) => {
          if (disposed) return;
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Impossible de charger le modèle 3D officiel.',
          );
          setModelReady(false);
        });
    } else {
      loadOfficialFemaleGlbRig(maxAniso, !isSoftwareGl, (fraction) => {
        if (disposed) return;
        setLoadProgress(fraction === null ? null : Math.round(fraction * 100));
      })
        .then((glbRig) => {
          if (disposed) {
            glbRig.dispose();
            return;
          }
          applyFemaleGlbProfile(glbRig, profileRef.current);
          scene.add(glbRig.root);
          femaleGlbRef.current = glbRig;
          setModelReady(true);
          setLoadProgress(100);
          requestRenderRef.current?.();
        })
        .catch((err) => {
          if (disposed) return;
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Impossible de charger le modèle 3D féminin officiel.',
          );
          setModelReady(false);
        });
    }

    // OrbitControls — Rotation 360° complète et zoom fluide (tête aux pieds jusqu'au portrait rapproché)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, isShortViewport ? 0.84 : 0.95, 0);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 1.18;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = 0.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.95;
    controls.update();
    controlsRef.current = controls;

    // Pré-compilation shader (sur GPU uniquement)
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    const startTime = performance.now();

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
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = () => {
      if (disposed) return;
      const elapsedSec = (performance.now() - startTime) / 1000;
      if (maleGlbRef.current) {
        updateMaleGlbAnimation(maleGlbRef.current, elapsedSec, profileRef.current.age);
      } else if (femaleGlbRef.current) {
        updateFemaleGlbAnimation(femaleGlbRef.current, elapsedSec);
      }
      // Recadrage intelligent en hauteur selon la taille réelle du personnage
      const dist = camera.position.distanceTo(controls.target);
      const heightRatio =
        profileRef.current.heightCm / (profileRef.current.gender === 'male' ? 182 : 170);
      const baseTargetY = (isShortViewport ? 0.84 : 0.95) * heightRatio;
      const closeTargetY = 1.54 * heightRatio;
      const closeFactor = THREE.MathUtils.clamp((2.85 - dist) / (2.85 - 1.18), 0, 1);
      const desiredTargetY = THREE.MathUtils.lerp(baseTargetY, closeTargetY, closeFactor);
      controls.target.y = THREE.MathUtils.lerp(controls.target.y, desiredTargetY, isSoftwareGl ? 1 : 0.14);

      controls.update();
      renderer.render(scene, camera);

      const az = Math.round(((controls.getAzimuthalAngle() * 180) / Math.PI + 360) % 360);
      container.dataset.azimuth = String(az);
      container.dataset.zoom = dist.toFixed(2);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    // Permet de forcer une mise à jour visuelle immédiate sur contrôle ou fin de chargement GLB
    requestRenderRef.current = () => {
      if (disposed) return;
      const elapsedSec = (performance.now() - startTime) / 1000;
      if (maleGlbRef.current) {
        updateMaleGlbAnimation(maleGlbRef.current, elapsedSec, profileRef.current.age);
      } else if (femaleGlbRef.current) {
        updateFemaleGlbAnimation(femaleGlbRef.current, elapsedSec);
      }
      controls.update();
      renderer.render(scene, camera);
    };

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const observer = new ResizeObserver(handleResize);
    observer.observe(container);

    // Démarrage de la boucle
    renderer.render(scene, camera);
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
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      controlsRef.current = null;
      requestRenderRef.current = null;
    };
  }, [profile.gender, compact, retryToken]);

  const rotateBy = (deltaRad: number) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const obj = controls.object;
    const offset = obj.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), deltaRad);
    obj.position.copy(controls.target).add(offset);
    controls.update();
    requestRenderRef.current?.();
  };

  const zoomBy = (factor: number) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const obj = controls.object;
    const offset = obj.position.clone().sub(controls.target);
    const nextDist = THREE.MathUtils.clamp(
      offset.length() * factor,
      controls.minDistance,
      controls.maxDistance,
    );
    offset.setLength(nextDist);
    obj.position.copy(controls.target).add(offset);
    const h = mountRef.current?.clientHeight ?? 900;
    const heightRatio =
      profileRef.current.heightCm / (profileRef.current.gender === 'male' ? 182 : 170);
    const baseTargetY = (h < 460 ? 0.84 : 0.95) * heightRatio;
    const closeFactor = THREE.MathUtils.clamp((2.85 - nextDist) / (2.85 - 1.18), 0, 1);
    controls.target.y = THREE.MathUtils.lerp(baseTargetY, 1.54 * heightRatio, closeFactor);
    controls.update();
    requestRenderRef.current?.();
  };

  const resetFront = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    const h = mountRef.current?.clientHeight ?? 900;
    const isShort = h < 460;
    const heightRatio =
      profileRef.current.heightCm / (profileRef.current.gender === 'male' ? 182 : 170);
    controls.target.set(0, (isShort ? 0.84 : 0.98) * heightRatio, 0);
    controls.object.position.set(
      0,
      (isShort ? 1.12 : 1.18) * heightRatio,
      isShort ? 4.65 : compact ? 4.15 : 4.05,
    );
    controls.update();
    requestRenderRef.current?.();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0c0e14]">
      <div
        ref={mountRef}
        data-testid="avatar-canvas-wrap"
        data-gender={profile.gender}
        data-source="glb"
        data-loaded={modelReady ? 'true' : 'false'}
        data-height={profile.heightCm}
        data-build={profile.buildId}
        data-hair={profile.hairStyleId}
        data-skin-tone={profile.skinToneId}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      />

      {/* État de chargement du modèle GLB officiel (aucun personnage de remplacement affiché) */}
      {!modelReady && !loadError && (
        <div
          data-testid="glb-loading-overlay"
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-6 bg-[#0c0e14]/75"
        >
          <p className="font-display font-semibold tracking-[0.14em] text-xs sm:text-sm text-slate-100 uppercase">
            Chargement du modèle 3D officiel
          </p>
          <div className="w-48 sm:w-60 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${loadProgress !== null ? Math.max(8, loadProgress) : 45}%`,
                backgroundImage: 'linear-gradient(90deg, #00b4ff 0%, #8b2cf5 100%)',
              }}
            />
          </div>
          {loadProgress !== null && (
            <span className="font-mono-num text-xs text-[#7dd3fc]">{loadProgress}%</span>
          )}
        </div>
      )}

      {/* État d'erreur réseau avec bouton de relance */}
      {loadError && (
        <div
          role="alert"
          data-testid="glb-error-overlay"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#0c0e14]/92"
        >
          <p className="font-display font-semibold tracking-wider text-sm text-white">
            {loadError.includes('WebGL')
              ? 'Contexte graphique interrompu'
              : 'Impossible de charger le modèle 3D GLB'}
          </p>
          <p className="max-w-sm text-xs text-slate-400">{loadError}</p>
          <button
            type="button"
            onClick={() => setRetryToken((t) => t + 1)}
            className="mt-1 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#1e2638] hover:bg-[#2a344c] border border-[#38bdf8]/45 transition-colors cursor-pointer"
          >
            Réessayer le chargement
          </button>
        </div>
      )}

      {/* Contrôles discrets de rotation 360° et de zoom */}
      <div className="absolute bottom-1 sm:bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-0.5 sm:gap-1.5 px-1.5 py-0.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-black/75 border border-white/15">
        <button
          type="button"
          data-testid="zoom-out-btn"
          onClick={() => zoomBy(1.22)}
          aria-label="Dézoomer l’avatar"
          className="inline-flex items-center justify-center w-7 h-7 sm:w-9 sm:h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-[#38bdf8] transition-colors cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="rotate-left-btn"
          onClick={() => rotateBy(-Math.PI / 4)}
          aria-label="Pivoter l’avatar vers la gauche"
          className="inline-flex items-center justify-center w-7 h-7 sm:w-9 sm:h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-[#38bdf8] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="reset-view-btn"
          onClick={resetFront}
          aria-label="Replacer la caméra de face"
          className="px-1.5 sm:px-3 h-7 sm:h-9 rounded-lg text-[10px] sm:text-xs font-medium tracking-wider text-slate-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          360° · FACE
        </button>

        <button
          type="button"
          data-testid="rotate-right-btn"
          onClick={() => rotateBy(Math.PI / 4)}
          aria-label="Pivoter l’avatar vers la droite"
          className="inline-flex items-center justify-center w-7 h-7 sm:w-9 sm:h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-[#a855f7] transition-colors cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          data-testid="zoom-in-btn"
          onClick={() => zoomBy(0.8)}
          aria-label="Zoomer sur l’avatar"
          className="inline-flex items-center justify-center w-7 h-7 sm:w-9 sm:h-9 rounded-lg text-slate-200 hover:bg-white/10 hover:text-[#a855f7] transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
      </div>
    </div>
  );
}
