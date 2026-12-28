import * as THREE from 'three';

export interface StudioTextures {
  leatherBump: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  metalFloorAlbedo: THREE.CanvasTexture;
  metalFloorRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  hairBump: THREE.CanvasTexture;
  denimAlbedo: THREE.CanvasTexture;
  denimBump: THREE.CanvasTexture;
  fleeceBump: THREE.CanvasTexture;
  afroBump: THREE.CanvasTexture;
  zipperTeethMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createStudioTextures(maxAnisotropy: number): StudioTextures {
  const rand = seededRand(4207);

  // 1. Leather grain bump map (bomber / biker jacket)
  const [leatherCanvas, lCtx] = makeCanvas(256);
  lCtx.fillStyle = '#808080';
  lCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1 + rand() * 2.2;
    const v = 96 + Math.floor(rand() * 68);
    lCtx.fillStyle = `rgb(${v},${v},${v})`;
    lCtx.beginPath();
    lCtx.arc(x, y, r, 0, Math.PI * 2);
    lCtx.fill();
  }
  const leatherBump = new THREE.CanvasTexture(leatherCanvas);
  leatherBump.wrapS = leatherBump.wrapT = THREE.RepeatWrapping;
  leatherBump.repeat.set(3, 3);
  leatherBump.anisotropy = maxAnisotropy;

  // 2. Fabric twill weave bump map (trousers / tee)
  const [fabricCanvas, fCtx] = makeCanvas(128);
  fCtx.fillStyle = '#707070';
  fCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const diag = ((x + y) / 2) % 2 === 0;
      const v = diag ? 148 : 96;
      fCtx.fillStyle = `rgb(${v},${v},${v})`;
      fCtx.fillRect(x, y, 2, 1);
    }
  }
  const fabricBump = new THREE.CanvasTexture(fabricCanvas);
  fabricBump.wrapS = fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.repeat.set(6, 6);
  fabricBump.anisotropy = maxAnisotropy;

  // 3. Subtle skin micro-grain bump map
  const [skinCanvas, sCtx] = makeCanvas(128);
  sCtx.fillStyle = '#808080';
  sCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const v = 114 + Math.floor(rand() * 28);
    sCtx.fillStyle = `rgb(${v},${v},${v})`;
    sCtx.fillRect(rand() * 128, rand() * 128, 1.5, 1.5);
  }
  const skinBump = new THREE.CanvasTexture(skinCanvas);
  skinBump.wrapS = skinBump.wrapT = THREE.RepeatWrapping;
  skinBump.repeat.set(2, 2);

  // 4. Hair strand bump map
  const [hairCanvas, hCtx] = makeCanvas(256);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const v = 80 + Math.floor(rand() * 110);
    hCtx.fillStyle = `rgb(${v},${v},${v})`;
    hCtx.fillRect(x, 0, 1.5, 256);
  }
  const hairBump = new THREE.CanvasTexture(hairCanvas);
  hairBump.wrapS = hairBump.wrapT = THREE.RepeatWrapping;
  hairBump.repeat.set(2, 1);
  hairBump.anisotropy = maxAnisotropy;

  // 5. Brushed dark metallic studio floor albedo + roughness
  const [floorCanvas, flCtx] = makeCanvas(512);
  flCtx.fillStyle = '#181a20';
  flCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const band = Math.floor(20 + rand() * 12);
    flCtx.fillStyle = `rgb(${band},${band + 2},${band + 6})`;
    flCtx.fillRect(0, y, 512, 1);
  }
  flCtx.strokeStyle = 'rgba(255,255,255,0.04)';
  flCtx.lineWidth = 2;
  for (let g = 0; g < 512; g += 128) {
    flCtx.beginPath();
    flCtx.moveTo(g, 0);
    flCtx.lineTo(g, 512);
    flCtx.stroke();
    flCtx.beginPath();
    flCtx.moveTo(0, g);
    flCtx.lineTo(512, g);
    flCtx.stroke();
  }
  const metalFloorAlbedo = new THREE.CanvasTexture(floorCanvas);
  metalFloorAlbedo.colorSpace = THREE.SRGBColorSpace;
  metalFloorAlbedo.wrapS = metalFloorAlbedo.wrapT = THREE.RepeatWrapping;
  metalFloorAlbedo.repeat.set(4, 4);
  metalFloorAlbedo.anisotropy = maxAnisotropy;

  const [roughCanvas, rCtx] = makeCanvas(256);
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const v = 78 + Math.floor(rand() * 72);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(0, rand() * 256, 256, 1 + rand() * 2);
  }
  const metalFloorRoughness = new THREE.CanvasTexture(roughCanvas);
  metalFloorRoughness.wrapS = metalFloorRoughness.wrapT = THREE.RepeatWrapping;
  metalFloorRoughness.repeat.set(4, 4);

  // 6. Soft radial contact shadow under boots
  const [shadowCanvas, shCtx] = makeCanvas(256);
  const grad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 7. Authentic dark indigo stonewashed denim (organic mottling, zero vertical pinstripes)
  const [denimCanvas, dCtx] = makeCanvas(512);
  dCtx.fillStyle = '#0e2245';
  dCtx.fillRect(0, 0, 512, 512);
  // Large soft mottled indigo stonewash patches
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 40;
    const g = dCtx.createRadialGradient(x, y, 2, x, y, r);
    if (rand() > 0.42) {
      g.addColorStop(0, 'rgba(38, 76, 138, 0.24)');
      g.addColorStop(1, 'rgba(14, 34, 69, 0)');
    } else {
      g.addColorStop(0, 'rgba(5, 13, 30, 0.28)');
      g.addColorStop(1, 'rgba(14, 34, 69, 0)');
    }
    dCtx.fillStyle = g;
    dCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine diagonal denim twill grain + white weft flecks
  for (let i = 0; i < 24000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const bright = rand() > 0.48;
    dCtx.fillStyle = bright ? 'rgba(84, 128, 198, 0.14)' : 'rgba(6, 14, 32, 0.2)';
    dCtx.fillRect(x, y, 1.8, 1.8);
  }
  for (let i = 0; i < 4000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    dCtx.fillStyle = 'rgba(140, 175, 228, 0.08)';
    dCtx.fillRect(x, y, 2.2, 1.1);
  }
  const denimAlbedo = new THREE.CanvasTexture(denimCanvas);
  denimAlbedo.colorSpace = THREE.SRGBColorSpace;
  denimAlbedo.wrapS = denimAlbedo.wrapT = THREE.RepeatWrapping;
  denimAlbedo.repeat.set(1.6, 2.2);
  denimAlbedo.anisotropy = maxAnisotropy;

  const [denimBumpCanvas, dbCtx] = makeCanvas(256);
  dbCtx.fillStyle = '#7c7c7c';
  dbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const diag = ((x + y) / 2) % 3 === 0;
      const noise = Math.floor(rand() * 24) - 12;
      const v = Math.min(255, Math.max(0, (diag ? 156 : 102) + noise));
      dbCtx.fillStyle = `rgb(${v},${v},${v})`;
      dbCtx.fillRect(x, y, 2, 2);
    }
  }
  const denimBump = new THREE.CanvasTexture(denimBumpCanvas);
  denimBump.wrapS = denimBump.wrapT = THREE.RepeatWrapping;
  denimBump.repeat.set(4, 5);
  denimBump.anisotropy = maxAnisotropy;

  // 8. Soft brushed cotton fleece bump (black zip hoodie)
  const [fleeceCanvas, fcCtx] = makeCanvas(256);
  fcCtx.fillStyle = '#808080';
  fcCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8500; i++) {
    const v = 98 + Math.floor(rand() * 62);
    fcCtx.fillStyle = `rgb(${v},${v},${v})`;
    fcCtx.fillRect(rand() * 256, rand() * 256, 1.8, 1.8);
  }
  const fleeceBump = new THREE.CanvasTexture(fleeceCanvas);
  fleeceBump.wrapS = fleeceBump.wrapT = THREE.RepeatWrapping;
  fleeceBump.repeat.set(4, 4);
  fleeceBump.anisotropy = maxAnisotropy;

  // 9. Dense coiled curly afro bump
  const [afroCanvas, afCtx] = makeCanvas(256);
  afCtx.fillStyle = '#383838';
  afCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 2 + rand() * 4.5;
    afCtx.strokeStyle = `rgb(${110 + Math.floor(rand() * 115)},${110 + Math.floor(rand() * 115)},${110 + Math.floor(rand() * 115)})`;
    afCtx.lineWidth = 1.6;
    afCtx.beginPath();
    afCtx.arc(x, y, r, rand() * Math.PI, rand() * Math.PI + Math.PI * 1.35);
    afCtx.stroke();
  }
  const afroBump = new THREE.CanvasTexture(afroCanvas);
  afroBump.wrapS = afroBump.wrapT = THREE.RepeatWrapping;
  afroBump.repeat.set(3, 3);
  afroBump.anisotropy = maxAnisotropy;

  // 10. Metallic silver zipper teeth strip
  const [zipCanvas, zCtx] = makeCanvas(64);
  zCtx.fillStyle = '#181a20';
  zCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4) {
    zCtx.fillStyle = '#dce2ec';
    zCtx.fillRect(10, y, 44, 2.2);
    zCtx.fillStyle = '#6d7584';
    zCtx.fillRect(10, y + 2.2, 44, 0.8);
  }
  const zipperTeethMap = new THREE.CanvasTexture(zipCanvas);
  zipperTeethMap.colorSpace = THREE.SRGBColorSpace;
  zipperTeethMap.wrapS = zipperTeethMap.wrapT = THREE.RepeatWrapping;
  zipperTeethMap.repeat.set(1, 20);
  zipperTeethMap.anisotropy = maxAnisotropy;

  return {
    leatherBump,
    fabricBump,
    skinBump,
    metalFloorAlbedo,
    metalFloorRoughness,
    contactShadow,
    hairBump,
    denimAlbedo,
    denimBump,
    fleeceBump,
    afroBump,
    zipperTeethMap,
    dispose: () => {
      leatherBump.dispose();
      fabricBump.dispose();
      skinBump.dispose();
      metalFloorAlbedo.dispose();
      metalFloorRoughness.dispose();
      contactShadow.dispose();
      hairBump.dispose();
      denimAlbedo.dispose();
      denimBump.dispose();
      fleeceBump.dispose();
      afroBump.dispose();
      zipperTeethMap.dispose();
    },
  };
}
