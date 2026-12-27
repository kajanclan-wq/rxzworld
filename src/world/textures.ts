/**
 * Procedural PS1/PS2-inspired canvas textures with calibrated PBR roughness.
 * Zero external image requests; guaranteed offline & zero-404.
 */

import * as THREE from 'three';

export interface ProceduralTextureSet {
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  timberPlasterMap: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  thatchMap: THREE.CanvasTexture;
  shingleMap: THREE.CanvasTexture;
  roadMap: THREE.CanvasTexture;
  shadowDiscMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seeded(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, anisotropy);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Medieval weathered stone masonry (matches modular castle walls sheet)
  const [stoneC, sCtx] = makeCanvas(256, 256);
  const [stoneBC, sbCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#5d5c55';
  sCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#404040';
  sbCtx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 26;
    const cols = 5;
    const colW = 256 / cols;
    for (let c = -1; c <= cols; c++) {
      const seed = r * 31 + c * 17;
      const x = c * colW + offset + 2;
      const y = r * rowH + 2;
      const w = colW - 4 + (seeded(seed) - 0.5) * 4;
      const h = rowH - 4;
      const lum = 132 + (seeded(seed + 5) - 0.5) * 32;
      const moss = seeded(seed + 11) > 0.72 ? 12 : 0;
      const warm = (seeded(seed + 23) - 0.5) * 14;
      sCtx.fillStyle = `rgb(${Math.round(lum + warm - moss * 0.4)}, ${Math.round(lum + moss)}, ${Math.round(lum - warm * 0.5 - moss * 0.5)})`;
      sCtx.fillRect(x, y, w, h);

      // Subtle bevel highlight/shadow
      sCtx.fillStyle = 'rgba(255,250,235,0.14)';
      sCtx.fillRect(x, y, w, 3);
      sCtx.fillStyle = 'rgba(30,28,22,0.24)';
      sCtx.fillRect(x, y + h - 3, w, 3);

      const bumpLum = 165 + (seeded(seed + 9) - 0.5) * 50;
      sbCtx.fillStyle = `rgb(${bumpLum},${bumpLum},${bumpLum})`;
      sbCtx.fillRect(x, y, w, h);
    }
  }
  // Surface grain
  for (let i = 0; i < 650; i++) {
    const gx = seeded(i * 3) * 256;
    const gy = seeded(i * 7 + 1) * 256;
    sCtx.fillStyle = seeded(i) > 0.5 ? 'rgba(255,255,245,0.06)' : 'rgba(20,18,14,0.09)';
    sCtx.fillRect(gx, gy, 3, 3);
  }

  // 2. Timber-framed plaster cottage wall
  const [tpC, tpCtx] = makeCanvas(256, 256);
  tpCtx.fillStyle = '#c8beaa';
  tpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    tpCtx.fillStyle = seeded(i * 11) > 0.5 ? 'rgba(130,115,90,0.09)' : 'rgba(250,242,224,0.1)';
    tpCtx.fillRect(seeded(i * 2) * 256, seeded(i * 5) * 256, 6, 4);
  }
  tpCtx.fillStyle = '#5a432c';
  tpCtx.fillRect(0, 0, 256, 18);
  tpCtx.fillRect(0, 238, 256, 18);
  tpCtx.fillRect(0, 118, 256, 16);
  tpCtx.fillRect(0, 0, 18, 256);
  tpCtx.fillRect(238, 0, 18, 256);
  tpCtx.fillRect(119, 0, 16, 256);
  // Diagonal braces
  tpCtx.strokeStyle = '#533d28';
  tpCtx.lineWidth = 12;
  tpCtx.beginPath();
  tpCtx.moveTo(14, 14);
  tpCtx.lineTo(122, 122);
  tpCtx.moveTo(242, 14);
  tpCtx.lineTo(132, 122);
  tpCtx.stroke();

  // 3. Weathered wood planks (carts, barns, scaffolding)
  const [wC, wCtx] = makeCanvas(256, 256);
  const [wbC, wbCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#6f5133';
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#909090';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const py = p * 32;
    const tone = (seeded(p * 13) - 0.5) * 24;
    wCtx.fillStyle = `rgb(${112 + tone}, ${82 + tone * 0.8}, ${52 + tone * 0.6})`;
    wCtx.fillRect(0, py + 1, 256, 30);
    wCtx.fillStyle = 'rgba(32,20,10,0.45)';
    wCtx.fillRect(0, py, 256, 2);
    wbCtx.fillStyle = '#303030';
    wbCtx.fillRect(0, py, 256, 2);
    for (let g = 0; g < 10; g++) {
      wCtx.fillStyle = seeded(p * 20 + g) > 0.5 ? 'rgba(40,26,14,0.16)' : 'rgba(200,165,120,0.08)';
      wCtx.fillRect(0, py + 3 + g * 2.8, 256, 1.5);
    }
  }

  // 4. Golden straw thatch roof
  const [thC, thCtx] = makeCanvas(256, 256);
  thCtx.fillStyle = '#a89256';
  thCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = seeded(i * 3.3) * 256;
    const y = seeded(i * 7.1) * 256;
    const lum = seeded(i * 11.7) * 44 - 20;
    thCtx.fillStyle = `rgb(${168 + lum}, ${144 + lum}, ${82 + lum * 0.6})`;
    thCtx.fillRect(x, y, 3, 18 + seeded(i) * 14);
  }
  for (let y = 0; y < 256; y += 36) {
    thCtx.fillStyle = 'rgba(65,50,24,0.28)';
    thCtx.fillRect(0, y, 256, 4);
  }

  // 5. Mossy slate/wood shingle roof
  const [shC, shCtx] = makeCanvas(256, 256);
  shCtx.fillStyle = '#4f5542';
  shCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 8; c++) {
      const s = r * 17 + c * 31;
      const x = c * 32 + (r % 2) * 16 - 16;
      const y = r * 26;
      const moss = seeded(s) > 0.55;
      shCtx.fillStyle = moss
        ? `rgb(${78 + Math.round(seeded(s + 2) * 26)}, ${96 + Math.round(seeded(s + 3) * 22)}, ${62})`
        : `rgb(${94 + Math.round(seeded(s + 4) * 26)}, ${86 + Math.round(seeded(s + 5) * 20)}, ${68})`;
      shCtx.fillRect(x + 1, y + 1, 30, 24);
      shCtx.fillStyle = 'rgba(20,22,16,0.34)';
      shCtx.fillRect(x, y + 23, 32, 3);
    }
  }

  // 6. Packed earth dirt road
  const [rdC, rdCtx] = makeCanvas(128, 128);
  rdCtx.fillStyle = '#8b7756';
  rdCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const x = seeded(i * 4.1) * 128;
    const y = seeded(i * 9.3) * 128;
    rdCtx.fillStyle = seeded(i) > 0.45 ? 'rgba(110,92,62,0.28)' : 'rgba(165,148,112,0.22)';
    rdCtx.fillRect(x, y, 4 + seeded(i + 2) * 5, 3 + seeded(i + 3) * 4);
  }
  // Subtle wheel ruts
  rdCtx.fillStyle = 'rgba(72,58,38,0.22)';
  rdCtx.fillRect(28, 0, 14, 128);
  rdCtx.fillRect(86, 0, 14, 128);

  // 7. Soft radial contact shadow disc
  const [sdC, sdCtx] = makeCanvas(128, 128);
  const grad = sdCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(14,16,12,0.58)');
  grad.addColorStop(0.55, 'rgba(14,16,12,0.24)');
  grad.addColorStop(1, 'rgba(14,16,12,0)');
  sdCtx.fillStyle = grad;
  sdCtx.fillRect(0, 0, 128, 128);

  const stoneMap = finalizeTexture(stoneC, true, maxAnisotropy, 2, 1.5);
  const stoneBump = finalizeTexture(stoneBC, false, maxAnisotropy, 2, 1.5);
  const timberPlasterMap = finalizeTexture(tpC, true, maxAnisotropy, 1, 1);
  const woodMap = finalizeTexture(wC, true, maxAnisotropy, 1, 1);
  const woodBump = finalizeTexture(wbC, false, maxAnisotropy, 1, 1);
  const thatchMap = finalizeTexture(thC, true, maxAnisotropy, 2, 1);
  const shingleMap = finalizeTexture(shC, true, maxAnisotropy, 2, 1.5);
  const roadMap = finalizeTexture(rdC, true, maxAnisotropy, 1, 6);
  const shadowDiscMap = finalizeTexture(sdC, true, maxAnisotropy, 1, 1);
  shadowDiscMap.wrapS = THREE.ClampToEdgeWrapping;
  shadowDiscMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    stoneMap,
    stoneBump,
    timberPlasterMap,
    woodMap,
    woodBump,
    thatchMap,
    shingleMap,
    roadMap,
    shadowDiscMap,
    dispose: () => {
      stoneMap.dispose();
      stoneBump.dispose();
      timberPlasterMap.dispose();
      woodMap.dispose();
      woodBump.dispose();
      thatchMap.dispose();
      shingleMap.dispose();
      roadMap.dispose();
      shadowDiscMap.dispose();
    },
  };
}
