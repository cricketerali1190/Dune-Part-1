import * as THREE from 'three';

export interface ProceduralTextureSet {
  sandColor: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  basaltColor: THREE.CanvasTexture;
  metalColor: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  fabricColor: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  clothBump: THREE.CanvasTexture;
  sparkGlow: THREE.CanvasTexture;
  spiceGlow: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates sharp procedural PBR surface maps (wind-rippled sand, brutalist sandstone concrete,
 * basalt rock strata, weathered harvester steel, stillsuit weave, spice glow & shadow sprites).
 * Zero external files or AI-generated photos.
 */
export function createProceduralTextures(maxAnisotropy: number, quality: 'low' | 'medium' | 'high'): ProceduralTextureSet {
  const size = quality === 'low' ? 128 : quality === 'medium' ? 256 : 512;

  // 1. Wind-rippled Arrakis sand albedo + bump
  const [sandC, sandCtx] = makeCanvas(size);
  const [sandBC, sandBCtx] = makeCanvas(size);
  const sandImg = sandCtx.createImageData(size, size);
  const sandBImg = sandBCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const ripple =
        Math.sin(v * 14 + Math.sin(u * 3) * 0.7) * 0.5 +
        Math.sin(v * 28 + u * 2 + 1.1) * 0.25 +
        Math.sin(u * 6 - v * 4) * 0.15;
      const grain = (Math.random() - 0.5) * 0.22;
      const val = Math.max(0, Math.min(1, 0.5 + ripple * 0.26 + grain));

      const idx = (y * size + x) * 4;
      sandImg.data[idx] = Math.round(192 + val * 42);
      sandImg.data[idx + 1] = Math.round(138 + val * 36);
      sandImg.data[idx + 2] = Math.round(84 + val * 28);
      sandImg.data[idx + 3] = 255;

      const b = Math.round(val * 255);
      sandBImg.data[idx] = b;
      sandBImg.data[idx + 1] = b;
      sandBImg.data[idx + 2] = b;
      sandBImg.data[idx + 3] = 255;
    }
  }
  sandCtx.putImageData(sandImg, 0, 0);
  sandBCtx.putImageData(sandBImg, 0, 0);

  // 2. Arrakeen brutalist sandstone-concrete slabs + carved panels
  const [stoneC, stoneCtx] = makeCanvas(size);
  const [stoneBC, stoneBCtx] = makeCanvas(size);
  stoneCtx.fillStyle = '#b49e80';
  stoneCtx.fillRect(0, 0, size, size);
  stoneBCtx.fillStyle = '#808080';
  stoneBCtx.fillRect(0, 0, size, size);

  const slabStep = size / 4;
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const shade = 158 + Math.floor(Math.random() * 24);
      stoneCtx.fillStyle = `rgb(${shade + 16}, ${shade - 4}, ${shade - 28})`;
      stoneCtx.fillRect(gx * slabStep + 2, gy * slabStep + 2, slabStep - 4, slabStep - 4);
      stoneBCtx.fillStyle = `rgb(${120 + Math.floor(Math.random() * 35)}, ${120 + Math.floor(Math.random() * 35)}, ${120 + Math.floor(Math.random() * 35)})`;
      stoneBCtx.fillRect(gx * slabStep + 2, gy * slabStep + 2, slabStep - 4, slabStep - 4);
    }
  }
  // Dust streaking & panel seams
  stoneCtx.strokeStyle = 'rgba(72,54,36,0.45)';
  stoneCtx.lineWidth = Math.max(1, size / 180);
  stoneBCtx.strokeStyle = '#1f1f1f';
  stoneBCtx.lineWidth = Math.max(2, size / 120);
  for (let i = 0; i <= 4; i++) {
    const p = i * slabStep;
    stoneCtx.beginPath(); stoneCtx.moveTo(0, p); stoneCtx.lineTo(size, p); stoneCtx.stroke();
    stoneCtx.beginPath(); stoneCtx.moveTo(p, 0); stoneCtx.lineTo(p, size); stoneCtx.stroke();
    stoneBCtx.beginPath(); stoneBCtx.moveTo(0, p); stoneBCtx.lineTo(size, p); stoneBCtx.stroke();
    stoneBCtx.beginPath(); stoneBCtx.moveTo(p, 0); stoneBCtx.lineTo(p, size); stoneBCtx.stroke();
  }
  // Subtle geometric grit
  for (let i = 0; i < size * 4; i++) {
    const rx = Math.random() * size;
    const ry = Math.random() * size;
    stoneCtx.fillStyle = Math.random() > 0.5 ? 'rgba(240,210,165,0.08)' : 'rgba(65,45,30,0.08)';
    stoneCtx.fillRect(rx, ry, 2, 2);
  }

  // 3. Dark desert basalt rock strata
  const [rockC, rockCtx] = makeCanvas(size);
  rockCtx.fillStyle = '#4e4138';
  rockCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 3) {
    const band = Math.sin(y * 0.14) * 14 + (Math.random() - 0.5) * 18;
    const r = Math.max(38, Math.min(130, 86 + band));
    const g = Math.max(30, Math.min(115, 70 + band * 0.85));
    const b = Math.max(24, Math.min(98, 56 + band * 0.7));
    rockCtx.fillStyle = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    rockCtx.fillRect(0, y, size, 3);
  }
  for (let i = 0; i < size * 3; i++) {
    const rx = Math.random() * size;
    const ry = Math.random() * size;
    rockCtx.fillStyle = Math.random() > 0.4 ? 'rgba(182,135,88,0.09)' : 'rgba(20,16,14,0.18)';
    rockCtx.fillRect(rx, ry, 4, 2);
  }

  // 4. Weathered industrial steel (ornithopters & spice harvesters)
  const [metalC, metalCtx] = makeCanvas(size);
  const [metalBC, metalBCtx] = makeCanvas(size);
  metalCtx.fillStyle = '#5a534c';
  metalCtx.fillRect(0, 0, size, size);
  metalBCtx.fillStyle = '#808080';
  metalBCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 2; i++) {
    const y = Math.random() * size;
    metalCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,220,180,0.05)' : 'rgba(20,16,14,0.09)';
    metalCtx.fillRect(0, y, size, 1);
  }
  metalCtx.strokeStyle = 'rgba(25,20,18,0.5)';
  metalCtx.lineWidth = Math.max(1, size / 160);
  metalBCtx.strokeStyle = '#303030';
  metalBCtx.lineWidth = 2;
  const mStep = size / 4;
  for (let i = 1; i < 4; i++) {
    metalCtx.strokeRect(i * mStep, 0, mStep, size);
    metalBCtx.strokeRect(i * mStep, 0, mStep, size);
  }
  // Rivets
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      metalBCtx.fillStyle = '#dedede';
      metalBCtx.beginPath();
      metalBCtx.arc(gx * mStep + 8, gy * mStep + 8, Math.max(1.5, size / 140), 0, Math.PI * 2);
      metalBCtx.fill();
    }
  }

  // 5. Stillsuit woven technical cloth + micro-weave bump
  const [fabC, fabCtx] = makeCanvas(128);
  const [clothBC, clothBCtx] = makeCanvas(128);
  fabCtx.fillStyle = '#2d3133';
  fabCtx.fillRect(0, 0, 128, 128);
  clothBCtx.fillStyle = '#808080';
  clothBCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const high = (x + y) % 8 === 0;
      fabCtx.fillStyle = high ? '#3d4347' : '#24282b';
      fabCtx.fillRect(x, y, 3, 3);
      clothBCtx.fillStyle = high ? '#b8b8b8' : '#585858';
      clothBCtx.fillRect(x, y, 3, 3);
    }
  }

  // 5b. Subtle human skin micro-pore bump map
  const [skinBC, skinBCtx] = makeCanvas(128);
  const skinImg = skinBCtx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const u = (x / 128) * Math.PI * 2;
      const v = (y / 128) * Math.PI * 2;
      const pore = Math.sin(u * 26) * Math.cos(v * 26) * 0.25 + (Math.random() - 0.5) * 0.45;
      const val = Math.round(Math.max(80, Math.min(180, 128 + pore * 42)));
      const idx = (y * 128 + x) * 4;
      skinImg.data[idx] = val;
      skinImg.data[idx + 1] = val;
      skinImg.data[idx + 2] = val;
      skinImg.data[idx + 3] = 255;
    }
  }
  skinBCtx.putImageData(skinImg, 0, 0);

  // 5c. Crisp star spark sprite for blade clashes & Holtzman parries
  const [sparkC, sparkCtx] = makeCanvas(64);
  const spGrad = sparkCtx.createRadialGradient(32, 32, 1, 32, 32, 28);
  spGrad.addColorStop(0, 'rgba(255, 255, 240, 1)');
  spGrad.addColorStop(0.22, 'rgba(255, 206, 110, 0.92)');
  spGrad.addColorStop(0.55, 'rgba(255, 130, 38, 0.42)');
  spGrad.addColorStop(1, 'rgba(255, 80, 10, 0)');
  sparkCtx.fillStyle = spGrad;
  sparkCtx.fillRect(0, 0, 64, 64);

  // 6. Soft radial glow (spice cloud)
  const [spiceC, spiceCtx] = makeCanvas(128);
  const sg = spiceCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  sg.addColorStop(0, 'rgba(255, 198, 92, 0.95)');
  sg.addColorStop(0.45, 'rgba(232, 130, 34, 0.5)');
  sg.addColorStop(1, 'rgba(180, 72, 18, 0)');
  spiceCtx.fillStyle = sg;
  spiceCtx.fillRect(0, 0, 128, 128);

  // 7. Soft sand particle sprite
  const [partC, partCtx] = makeCanvas(64);
  const pg = partCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pg.addColorStop(0, 'rgba(248, 214, 162, 0.95)');
  pg.addColorStop(0.6, 'rgba(218, 166, 108, 0.45)');
  pg.addColorStop(1, 'rgba(200, 145, 92, 0)');
  partCtx.fillStyle = pg;
  partCtx.fillRect(0, 0, 64, 64);

  // 8. Soft contact shadow decal
  const [shC, shCtx] = makeCanvas(128);
  const shg = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shg.addColorStop(0, 'rgba(32, 20, 10, 0.55)');
  shg.addColorStop(0.6, 'rgba(32, 20, 10, 0.22)');
  shg.addColorStop(1, 'rgba(32, 20, 10, 0)');
  shCtx.fillStyle = shg;
  shCtx.fillRect(0, 0, 128, 128);

  const sandColor = configureTexture(sandC, 26, 26, true, maxAnisotropy);
  const sandBump = configureTexture(sandBC, 26, 26, false, maxAnisotropy);
  const stoneColor = configureTexture(stoneC, 2, 3, true, maxAnisotropy);
  const stoneBump = configureTexture(stoneBC, 2, 3, false, maxAnisotropy);
  const basaltColor = configureTexture(rockC, 2, 2, true, maxAnisotropy);
  const metalColor = configureTexture(metalC, 2, 2, true, maxAnisotropy);
  const metalBump = configureTexture(metalBC, 2, 2, false, maxAnisotropy);
  const fabricColor = configureTexture(fabC, 3, 3, true, maxAnisotropy);
  const skinBump = configureTexture(skinBC, 3, 3, false, maxAnisotropy);
  const clothBump = configureTexture(clothBC, 4, 4, false, maxAnisotropy);
  const sparkGlow = configureTexture(sparkC, 1, 1, true, maxAnisotropy);
  sparkGlow.wrapS = sparkGlow.wrapT = THREE.ClampToEdgeWrapping;
  const spiceGlow = configureTexture(spiceC, 1, 1, true, maxAnisotropy);
  spiceGlow.wrapS = spiceGlow.wrapT = THREE.ClampToEdgeWrapping;
  const softParticle = configureTexture(partC, 1, 1, true, maxAnisotropy);
  softParticle.wrapS = softParticle.wrapT = THREE.ClampToEdgeWrapping;
  const contactShadow = configureTexture(shC, 1, 1, true, maxAnisotropy);
  contactShadow.wrapS = contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return {
    sandColor,
    sandBump,
    stoneColor,
    stoneBump,
    basaltColor,
    metalColor,
    metalBump,
    fabricColor,
    skinBump,
    clothBump,
    sparkGlow,
    spiceGlow,
    softParticle,
    contactShadow,
    dispose() {
      [
        sandColor,
        sandBump,
        stoneColor,
        stoneBump,
        basaltColor,
        metalColor,
        metalBump,
        fabricColor,
        skinBump,
        clothBump,
        sparkGlow,
        spiceGlow,
        softParticle,
        contactShadow,
      ].forEach((t) => t.dispose());
    },
  };
}
