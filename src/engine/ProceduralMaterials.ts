import * as THREE from 'three';

export interface TexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface MetalTexturePair {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface EarthTextureBundle {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  landMaskMap: THREE.CanvasTexture;
}

let cachedSuitMaps: TexturePair | null = null;
let cachedMetalMaps: MetalTexturePair | null = null;
let cachedAsteroidMaps: TexturePair | null = null;
let cachedSolarMap: THREE.CanvasTexture | null = null;
let cachedCloudPuff: THREE.CanvasTexture | null = null;
let cachedCloudAtlas: THREE.CanvasTexture | null = null;
let cachedEarthMaps: EarthTextureBundle | null = null;
let cachedMoonMap: THREE.CanvasTexture | null = null;

function hash2D(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + i * 19.3);
    norm += amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return val / norm;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates a lightweight sunset-to-orbit studio environment map via PMREMGenerator
 * so helmet visors, brushed metal jetpacks, capsules, and solar wings reflect real light.
 */
export function createStudioSkyEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 ground = vec3(0.35, 0.16, 0.08);
        vec3 horizon = vec3(1.0, 0.62, 0.34);
        vec3 mid = vec3(0.18, 0.38, 0.72);
        vec3 zenith = vec3(0.06, 0.14, 0.34);

        vec3 col = mix(ground, horizon, smoothstep(0.15, 0.46, h));
        col = mix(col, mid, smoothstep(0.45, 0.68, h));
        col = mix(col, zenith, smoothstep(0.68, 1.0, h));

        // Bright solar reflection disc
        vec3 sunDir = normalize(vec3(0.55, 0.42, -0.72));
        float sun = pow(max(dot(vDir, sunDir), 0.0), 48.0);
        col += vec3(3.2, 2.5, 1.8) * sun;

        // Cool cyan secondary rim reflection
        vec3 rimDir = normalize(vec3(-0.75, 0.18, 0.62));
        float rim = pow(max(dot(vDir, rimDir), 0.0), 10.0);
        col += vec3(0.28, 0.78, 1.15) * rim * 0.9;

        // Subtle warm bounce glow from sunlit clouds below
        vec3 bounceDir = normalize(vec3(0.1, -0.85, 0.4));
        float bounce = pow(max(dot(vDir, bounceDir), 0.0), 4.0);
        col += vec3(0.55, 0.32, 0.18) * bounce * 0.55;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  const rt = pmrem.fromScene(envScene, 0.035);
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return rt;
}

/**
 * Aerospace quilted suit fabric albedo + bump textures.
 */
export function createSuitFabricMaps(): TexturePair {
  if (cachedSuitMaps) return cachedSuitMaps;

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#edf2f7';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // Subtle woven micro-grain
  const cImg = cCtx.getImageData(0, 0, size, size);
  const bImg = bCtx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const weave = ((x + y) % 4 < 2 ? 4 : -4) + (hash2D(x, y, 7.1) - 0.5) * 8;
      cImg.data[idx] = Math.max(0, Math.min(255, 236 + weave * 0.7));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, 241 + weave * 0.7));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, 246 + weave * 0.6));
      cImg.data[idx + 3] = 255;

      const bVal = Math.max(0, Math.min(255, 148 + weave * 3.0));
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Quilted aerospace seam lines & ribs
  cCtx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
  cCtx.lineWidth = 2;
  bCtx.strokeStyle = '#3c3c3c';
  bCtx.lineWidth = 3;
  for (let i = 0; i <= size; i += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, i);
    cCtx.lineTo(size, i);
    cCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, i);
    bCtx.lineTo(size, i);
    bCtx.stroke();

    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i, size);
    cCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i, size);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  cachedSuitMaps = { map, bumpMap };
  return cachedSuitMaps;
}

/**
 * Horizontal brushed titanium/aluminum bump + roughness maps with subtle panel seams & micro-rivets.
 */
export function createBrushedMetalMaps(): MetalTexturePair {
  if (cachedMetalMaps) return cachedMetalMaps;

  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#525252';
  rCtx.fillRect(0, 0, size, size);

  // Horizontal brushed scratches
  for (let y = 0; y < size; y++) {
    const streak = (hash2D(0, y, 3.7) - 0.5) * 32;
    const bv = Math.round(Math.max(40, Math.min(220, 128 + streak)));
    const rv = Math.round(Math.max(42, Math.min(130, 82 + streak * 0.7)));
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 1);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);
  }

  // Subtle aerospace panel seam lines
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 2;
  rCtx.strokeStyle = '#999999';
  rCtx.lineWidth = 2;
  for (const pos of [64, 192]) {
    bCtx.beginPath();
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
    rCtx.beginPath();
    rCtx.moveTo(0, pos);
    rCtx.lineTo(size, pos);
    rCtx.stroke();
  }

  // Micro-rivets along seams
  for (const py of [56, 72, 184, 200]) {
    for (let px = 16; px < size; px += 32) {
      bCtx.fillStyle = '#b4b4b4';
      bCtx.beginPath();
      bCtx.arc(px, py, 2.2, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  cachedMetalMaps = { bumpMap, roughnessMap };
  return cachedMetalMaps;
}

/**
 * Basalt asteroid albedo + crater bump textures.
 */
export function createAsteroidMaps(): TexturePair {
  if (cachedAsteroidMaps) return cachedAsteroidMaps;

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = fbm2D(x * 0.045, y * 0.045, 4, 13.4);
      const speck = (hash2D(x, y, 9.2) - 0.5) * 26;
      const shade = 74 + n * 78 + speck;
      cImg.data[idx] = Math.max(25, Math.min(210, shade * 1.03));
      cImg.data[idx + 1] = Math.max(25, Math.min(205, shade * 0.99));
      cImg.data[idx + 2] = Math.max(28, Math.min(200, shade * 0.95));
      cImg.data[idx + 3] = 255;

      const b = Math.max(0, Math.min(255, 65 + n * 165));
      bImg.data[idx] = b;
      bImg.data[idx + 1] = b;
      bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Realistic craters with shadowed floor and raised sunlit rim
  for (let i = 0; i < 16; i++) {
    const cx = 18 + hash2D(i, 1, 5.1) * (size - 36);
    const cy = 18 + hash2D(i, 2, 5.1) * (size - 36);
    const r = 8 + hash2D(i, 3, 5.1) * 18;

    const rimGrad = cCtx.createRadialGradient(cx, cy, r * 0.65, cx, cy, r * 1.15);
    rimGrad.addColorStop(0, 'rgba(30, 34, 42, 0.72)');
    rimGrad.addColorStop(0.68, 'rgba(42, 46, 56, 0.45)');
    rimGrad.addColorStop(0.88, 'rgba(175, 178, 184, 0.42)');
    rimGrad.addColorStop(1, 'rgba(100, 104, 110, 0)');
    cCtx.fillStyle = rimGrad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    cCtx.fill();

    const bGrad = bCtx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.15);
    bGrad.addColorStop(0, 'rgba(20, 20, 20, 0.9)');
    bGrad.addColorStop(0.75, 'rgba(55, 55, 55, 0.5)');
    bGrad.addColorStop(0.9, 'rgba(235, 235, 235, 0.65)');
    bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  cachedAsteroidMaps = { map, bumpMap };
  return cachedAsteroidMaps;
}

/**
 * Deep photovoltaic blue cell grid with crisp metallic silver busbars for satellite wings.
 */
export function createSolarPanelTexture(): THREE.CanvasTexture {
  if (cachedSolarMap) return cachedSolarMap;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0a2559');
  grad.addColorStop(0.5, '#123e8a');
  grad.addColorStop(1, '#081b40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle cell tint variation
  const cols = 8;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tint = hash2D(c, r, 41.2);
      ctx.fillStyle = `rgba(56, 189, 248, ${(tint * 0.14).toFixed(3)})`;
      ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      // Thin vertical silicon busbars
      ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
      ctx.fillRect(c * cw + cw * 0.33, r * ch + 2, 1, ch - 4);
      ctx.fillRect(c * cw + cw * 0.66, r * ch + 2, 1, ch - 4);
    }
  }

  // Silver frame grid
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
  ctx.lineWidth = 3;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, size);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * ch);
    ctx.lineTo(size, r * ch);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cachedSolarMap = tex;
  return tex;
}

/**
 * Generates a 512x512 organic soft cumulus cloud puff using 4-octave FBM noise
 * with baked directional top-right sunlit shading and smooth radial fade to exact alpha 0.
 */
export function createCloudPuffTexture(): THREE.CanvasTexture {
  if (cachedCloudPuff) return cachedCloudPuff;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Sub-lobes create authentic billowing cumulus silhouettes instead of round cotton balls
  const lobes: Array<[number, number, number]> = [
    [0.0, -0.02, 0.42],
    [-0.22, 0.04, 0.3],
    [0.24, 0.02, 0.31],
    [-0.08, -0.2, 0.28],
    [0.14, -0.17, 0.26],
  ];

  for (let py = 0; py < size; py++) {
    const ny = py / size - 0.5;
    for (let px = 0; px < size; px++) {
      const nx = px / size - 0.5;
      const distEdge = Math.hypot(nx, ny);

      // Guaranteed fade to zero well inside border so no quad edge ever shows
      const borderMask = 1 - smoothstep(0.32, 0.485, distEdge);
      if (borderMask <= 0.001) {
        const idx = (py * size + px) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 0;
        continue;
      }

      let baseMask = 0;
      for (const [lx, ly, lr] of lobes) {
        const d = Math.hypot(nx - lx, (ny - ly) * 1.18) / lr;
        const lobeVal = 1 - smoothstep(0.28, 1.0, d);
        if (lobeVal > baseMask) baseMask = lobeVal;
      }

      const n = fbm2D(nx * 6.8 + 4.2, ny * 6.8 + 1.9, 4, 27.3);
      const fine = fbm2D(nx * 14.0 + 9.1, ny * 14.0 + 3.7, 3, 61.9);

      const density = baseMask * (0.58 + n * 0.62) + (fine - 0.5) * 0.22;
      const alpha = smoothstep(0.22, 0.88, density) * borderMask;

      // Encode soft directional cumulus self-lighting into RGB:
      // upper-right sunlit crown = bright white, lower-left base = soft shaded grey-blue
      const heightShade = smoothstep(0.34, -0.3, ny + nx * -0.18 + (n - 0.5) * 0.22);
      const lit = Math.max(0.28, Math.min(1.0, 0.36 + heightShade * 0.64 + (fine - 0.5) * 0.08));

      const idx = (py * size + px) * 4;
      const r = Math.round(lit * 255);
      const g = Math.round((lit * 0.99) * 255);
      const b = Math.round((0.94 + lit * 0.06) * 255);
      data[idx] = Math.min(255, r);
      data[idx + 1] = Math.min(255, g);
      data[idx + 2] = Math.min(255, b);
      data[idx + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  cachedCloudPuff = tex;
  return tex;
}

/**
 * Custom volumetric GLSL plasma jet exhaust shader with flowing noise streaks and soft Fresnel falloff.
 * Expects geometry oriented along +Z with uv.y = 0 at nozzle exit and uv.y = 1 at plume tip.
 */
export function createPlasmaFlameMaterial(
  coreColor = '#ffffff',
  midColor = '#38bdf8',
  outerColor = '#1d4ed8',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.65 },
      uCoreColor: { value: new THREE.Color(coreColor) },
      uMidColor: { value: new THREE.Color(midColor) },
      uOuterColor: { value: new THREE.Color(outerColor) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float tail = smoothstep(0.08, 1.0, uv.y);
        float flutter = sin(uTime * 38.0 + uv.y * 12.0 + pos.x * 8.0) * 0.045 * tail * (0.6 + uIntensity);
        float flutterY = cos(uTime * 42.0 + uv.y * 10.0 + pos.y * 7.0) * 0.045 * tail * (0.6 + uIntensity);
        pos.x += flutter;
        pos.y += flutterY;

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        float y = clamp(vUv.y, 0.0, 1.0);
        // Flowing shock-diamond & plasma noise streaks moving from nozzle (+Z tip)
        float n1 = noise(vec2(vUv.x * 6.0, y * 5.0 - uTime * 19.0));
        float n2 = noise(vec2(vUv.x * 12.0 + 2.3, y * 9.0 - uTime * 27.0));
        float streak = mix(n1, n2, 0.45);

        // Soft Mach shock diamonds near nozzle root
        float diamonds = 0.72 + 0.28 * sin(y * 22.0 - uTime * 34.0);

        // Soft radial Fresnel so cone edges never look hard
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edgeSoft = pow(clamp(ndotv, 0.0, 1.0), 1.35);

        float lengthFade = (1.0 - smoothstep(0.18, 1.0, y)) * smoothstep(0.0, 0.06, y);
        float coreMask = (1.0 - smoothstep(0.0, 0.48, y)) * pow(clamp(ndotv, 0.0, 1.0), 2.1);

        vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.15, 0.85, (1.0 - y) * 0.75 + streak * 0.45));
        col = mix(col, uCoreColor, clamp(coreMask * (0.9 + uIntensity * 0.4), 0.0, 1.0));

        float alpha = lengthFade * edgeSoft * (0.55 + streak * 0.65) * diamonds * (0.55 + uIntensity * 0.65);
        gl_FragColor = vec4(col * (1.1 + uIntensity * 0.6), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Generates a night-tuned PMREM studio environment map so visors, titanium jetpacks,
 * and capsules gleam dramatically under moonlight, cyan starlight, and warm thruster bounce.
 */
export function createNightSkyEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 deep = vec3(0.015, 0.03, 0.09);
        vec3 horizon = vec3(0.06, 0.14, 0.34);
        vec3 zenith = vec3(0.01, 0.025, 0.075);

        vec3 col = mix(deep, horizon, smoothstep(0.18, 0.48, h));
        col = mix(col, zenith, smoothstep(0.52, 1.0, h));

        // Crisp silver-white moonlight specular reflection
        vec3 moonDir = normalize(vec3(-0.48, 0.52, -0.7));
        float moon = pow(max(dot(vDir, moonDir), 0.0), 56.0);
        col += vec3(2.4, 2.7, 3.2) * moon;

        // Vibrant cyan starlight/aurora rim glow
        vec3 rimDir = normalize(vec3(0.75, 0.25, 0.62));
        float rim = pow(max(dot(vDir, rimDir), 0.0), 10.0);
        col += vec3(0.22, 0.85, 1.2) * rim * 0.95;

        // Subtle warm city-light & thruster bounce from below
        vec3 bounceDir = normalize(vec3(0.0, -0.88, 0.35));
        float bounce = pow(max(dot(vDir, bounceDir), 0.0), 4.0);
        col += vec3(0.52, 0.32, 0.14) * bounce * 0.55;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  const rt = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();
  return rt;
}

/**
 * Generates photorealistic NASA "Blue Marble"-inspired procedural Earth maps (768x384):
 * - dayMap: domain-warped fractal continents, bathymetric oceans, deserts, alpine snow, baked hill-shading
 * - nightMap: land-only coastal megacity golden lights & road webs (ZERO ocean lights!)
 * - landMaskMap: water = 255 (specular glint), land = 0 (matte terrain)
 * - cloudMap: transparent Coriolis-swirled atmospheric weather systems
 */
export function createEarthMaps(): EarthTextureBundle {
  if (cachedEarthMaps) return cachedEarthMaps;

  const w = 768;
  const h = 384;

  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dayCtx = dayCanvas.getContext('2d')!;
  const dayImg = dayCtx.createImageData(w, h);

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nightCtx = nightCanvas.getContext('2d')!;
  const nightImg = nightCtx.createImageData(w, h);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext('2d')!;
  const maskImg = maskCtx.createImageData(w, h);

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = w;
  cloudCanvas.height = h;
  const cloudCtx = cloudCanvas.getContext('2d')!;
  const cloudImg = cloudCtx.createImageData(w, h);

  // First pass: elevation & moisture fields for slope hill-shading and biome blending
  const elevField = new Float32Array(w * h);
  const moistField = new Float32Array(w * h);
  const cloudField = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = Math.abs(v - 0.5) * 2; // 0 equator .. 1 poles
    const ny = v * 3.8 + 1.2;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const angle = u * Math.PI * 2;
      const nx = Math.cos(angle) * 1.9 + 4.5;
      const nz = Math.sin(angle) * 1.9 + 4.5;

      // Domain-warping creates authentic fractal coastlines, bays & mountain spines (no ovals!)
      const wx = fbm2D(nx + 1.7, nz + ny * 0.6, 3, 11.1) * 1.45;
      const wy = fbm2D(nx - 2.3, nz + ny * 0.8 + 5.2, 3, 29.7) * 1.45;

      const base = fbm2D(nx + wx * 0.85, nz + wy * 0.85 + ny * 0.42, 4, 3.1);
      const ridge = 1 - Math.abs(fbm2D(nx * 2.2 + wx * 0.5, nz * 2.2 + ny * 0.9, 3, 19.4) * 2 - 1);
      const elev = base * 0.8 + ridge * 0.2 - lat * lat * 0.06;

      const moist = fbm2D(nx * 1.3 + 7.4, nz * 1.3 + ny * 1.1, 3, 47.2);

      // Coriolis swirl-warped weather cloud layer
      const swirl = Math.sin(v * Math.PI * 5.0) * 0.65;
      const cWarp = fbm2D(nx * 1.2 + swirl, nz * 1.2 + ny * 1.4, 3, 73.1) * 1.35;
      const cVal = fbm2D(nx * 2.1 + cWarp, nz * 2.1 + ny * 1.9 - cWarp * 0.5, 4, 91.5);

      const pIdx = y * w + x;
      elevField[pIdx] = elev;
      moistField[pIdx] = moist;
      cloudField[pIdx] = cVal;
    }
  }

  const SEA = 0.505;
  const dData = dayImg.data;
  const nData = nightImg.data;
  const mData = maskImg.data;
  const cData = cloudImg.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = Math.abs(v - 0.5) * 2;
    const yPrev = Math.max(0, y - 1);
    const yNext = Math.min(h - 1, y + 1);

    for (let x = 0; x < w; x++) {
      const xPrev = (x - 1 + w) % w;
      const xNext = (x + 1) % w;
      const pIdx = y * w + x;
      const px = pIdx * 4;
      const elev = elevField[pIdx];
      const moist = moistField[pIdx];

      // Local elevation gradient for realistic topographic hill-shading
      const gx = elevField[y * w + xNext] - elevField[y * w + xPrev];
      const gy = elevField[yNext * w + x] - elevField[yPrev * w + x];
      const hill = Math.max(0.72, Math.min(1.28, 1.0 + (-gx * 3.8 - gy * 2.8)));

      let r = 0;
      let g = 0;
      let b = 0;
      let waterMask = 0;
      let nr = 0;
      let ng = 0;
      let nb = 0;

      if (elev < SEA) {
        // Deep realistic NASA Blue Marble ocean bathymetry
        waterMask = 255;
        const depth = Math.max(0, Math.min(1, elev / SEA));
        if (depth > 0.91) {
          // Subtle coastal turquoise shelf
          const t = (depth - 0.91) / 0.09;
          r = 11 + t * 14;
          g = 52 + t * 48;
          b = 102 + t * 42;
        } else {
          const t = depth / 0.91;
          r = 4 + t * 7;
          g = 19 + t * 30;
          b = 43 + t * 54;
        }
        // Subtle polar sea-ice fringe only at extreme latitudes
        if (lat > 0.87 - moist * 0.05) {
          const iceT = smoothstep(0.82, 0.92, lat + moist * 0.05);
          r = r * (1 - iceT) + 215 * iceT;
          g = g * (1 - iceT) + 228 * iceT;
          b = b * (1 - iceT) + 240 * iceT;
          waterMask = Math.round(255 * (1 - iceT));
        }
      } else {
        // Matte continental terrain with biome variation
        waterMask = 0;
        const hLand = Math.max(0, Math.min(1, (elev - SEA) / 0.28));

        if (lat > 0.82 - moist * 0.06) {
          r = 216;
          g = 228;
          b = 238;
        } else if (hLand > 0.72) {
          // Alpine snow & high ridges
          const snow = smoothstep(0.72, 0.92, hLand);
          r = (99 * (1 - snow) + 222 * snow) * hill;
          g = (93 * (1 - snow) + 228 * snow) * hill;
          b = (84 * (1 - snow) + 236 * snow) * hill;
        } else if (hLand > 0.52) {
          // Rugged rocky mountain slopes
          const mT = (hLand - 0.52) / 0.2;
          r = (78 + mT * 24) * hill;
          g = (84 + mT * 12) * hill;
          b = (64 + mT * 22) * hill;
        } else {
          // Blend muted tropical/temperate forest & subtropical desert ochre
          const subtropical = Math.exp(-Math.pow((lat - 0.34) / 0.19, 2));
          const aridity = Math.max(0, Math.min(1, (0.62 - moist) * 2.1 * subtropical + (0.45 - moist) * 1.1));
          const forestR = 28 + hLand * 26;
          const forestG = 68 + hLand * 32;
          const forestB = 40 + hLand * 18;
          const desertR = 162 + hLand * 34;
          const desertG = 138 + hLand * 28;
          const desertB = 98 + hLand * 24;
          r = (forestR * (1 - aridity) + desertR * aridity) * hill;
          g = (forestG * (1 - aridity) + desertG * aridity) * hill;
          b = (forestB * (1 - aridity) + desertB * aridity) * hill;
        }

        // Land-only golden coastal megacity constellations (strictly NO ocean lights!)
        if (elev < 0.72 && lat < 0.74) {
          const coastBoost = elev < 0.59 ? 1.85 : 0.95;
          const cluster = fbm2D(x * 0.048, y * 0.048, 3, 131.4);
          const web = Math.pow(
            Math.max(0, 1 - Math.abs(fbm2D(x * 0.16 + 3.2, y * 0.16 + 1.1, 2, 177.8) * 2 - 1) * 4.5),
            1.8,
          );
          const sparkle = hash2D(x, y, 203.9);
          const pop = Math.max(0, cluster - 0.36) * coastBoost;

          if (pop > 0.06) {
            let intensity = 0;
            if (sparkle > 0.91 - pop * 0.18) {
              // Bright golden megacity core hub
              intensity = Math.min(1.0, (0.78 + sparkle * 0.45) * pop * 2.4);
            } else if (web > 0.16 && sparkle > 0.45) {
              // Delicate warm inter-city road web glow
              intensity = Math.min(0.76, web * pop * 1.4);
            }
            if (intensity > 0.01) {
              nr = Math.round(Math.min(255, 255 * intensity));
              ng = Math.round(Math.min(255, (158 + intensity * 72) * intensity));
              nb = Math.round(Math.min(255, (56 + intensity * 68) * intensity));
            }
          }
        }
      }

      dData[px] = Math.round(Math.max(0, Math.min(255, r)));
      dData[px + 1] = Math.round(Math.max(0, Math.min(255, g)));
      dData[px + 2] = Math.round(Math.max(0, Math.min(255, b)));
      dData[px + 3] = 255;

      nData[px] = nr;
      nData[px + 1] = ng;
      nData[px + 2] = nb;
      nData[px + 3] = 255;

      mData[px] = waterMask;
      mData[px + 1] = waterMask;
      mData[px + 2] = waterMask;
      mData[px + 3] = 255;

      // Dedicated weather-system transparent cloud shell
      const cRaw = cloudField[pIdx];
      const cAlpha = smoothstep(0.5, 0.86, cRaw);
      cData[px] = 248;
      cData[px + 1] = 251;
      cData[px + 2] = 255;
      cData[px + 3] = Math.round(cAlpha * 245);
    }
  }

  dayCtx.putImageData(dayImg, 0, 0);
  nightCtx.putImageData(nightImg, 0, 0);
  maskCtx.putImageData(maskImg, 0, 0);
  cloudCtx.putImageData(cloudImg, 0, 0);

  const finalize = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  };

  cachedEarthMaps = {
    dayMap: finalize(dayCanvas, true),
    nightMap: finalize(nightCanvas, true),
    cloudMap: finalize(cloudCanvas, true),
    landMaskMap: finalize(maskCanvas, false),
  };
  return cachedEarthMaps;
}

/**
 * Generates a realistic silver-grey lunar regolith texture with dark maria & craters for Night Mode.
 */
export function createMoonTexture(): THREE.CanvasTexture {
  if (cachedMoonMap) return cachedMoonMap;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const maria = fbm2D(x * 0.022, y * 0.022, 4, 83.2);
      const grain = (hash2D(x, y, 5.5) - 0.5) * 18;
      const base = maria < 0.48 ? 116 + maria * 75 : 178 + (maria - 0.48) * 90;
      const v = Math.max(70, Math.min(242, base + grain));
      img.data[idx] = Math.round(v * 0.98);
      img.data[idx + 1] = Math.round(v * 0.99);
      img.data[idx + 2] = Math.round(Math.min(255, v * 1.03));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let i = 0; i < 20; i++) {
    const cx = 14 + hash2D(i, 1, 17.3) * (size - 28);
    const cy = 14 + hash2D(i, 2, 17.3) * (size - 28);
    const r = 6 + hash2D(i, 3, 17.3) * 18;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.15);
    grad.addColorStop(0, 'rgba(95, 100, 112, 0.55)');
    grad.addColorStop(0.75, 'rgba(130, 136, 148, 0.25)');
    grad.addColorStop(0.92, 'rgba(235, 240, 248, 0.48)');
    grad.addColorStop(1, 'rgba(180, 185, 195, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedMoonMap = tex;
  return tex;
}

/**
 * Generates a 1024x512 procedural cloud atlas (4x2 = 8 distinct 256x256 cloud silhouettes):
 *   0: Towering Cumulus Crown   1: Flat Stratocumulus Shelf
 *   2: Swept Cirrus Streak      3: Left-Heavy Billow
 *   4: Broken Fluffy Tuft       5: Broad Anvil Crown
 *   6: S-Curved Jet-Stream Wisp 7: Twin-Peak Cumulus
 * Every tile fades cleanly to alpha 0 inside a generous border so mipmaps never bleed.
 */
export function createCloudAtlasTexture(): THREE.CanvasTexture {
  if (cachedCloudAtlas) return cachedCloudAtlas;

  const cols = 4;
  const rows = 2;
  const tileSize = 256;
  const w = cols * tileSize;
  const h = rows * tileSize;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  interface LobeDef {
    x: number;
    y: number;
    rx: number;
    ry: number;
    rot?: number;
  }
  interface TileSpec {
    lobes: LobeDef[];
    seed: number;
    noiseScale: number;
    fineScale: number;
    densityMin: number;
    densityMax: number;
    peakAlpha: number;
    contrast: number;
    flatBottomY?: number;
    shear?: number;
  }

  const specs: TileSpec[] = [
    // 0: Towering Cumulus Crown
    {
      lobes: [
        { x: 0.0, y: 0.14, rx: 0.34, ry: 0.16 },
        { x: -0.14, y: -0.02, rx: 0.24, ry: 0.24 },
        { x: 0.12, y: -0.06, rx: 0.23, ry: 0.25 },
        { x: -0.02, y: -0.22, rx: 0.19, ry: 0.21 },
        { x: 0.22, y: 0.1, rx: 0.19, ry: 0.14 },
      ],
      seed: 11.7,
      noiseScale: 7.2,
      fineScale: 15.0,
      densityMin: 0.24,
      densityMax: 0.84,
      peakAlpha: 1.0,
      contrast: 0.72,
      flatBottomY: 0.26,
    },
    // 1: Flat Stratocumulus Shelf
    {
      lobes: [
        { x: -0.24, y: 0.08, rx: 0.23, ry: 0.13 },
        { x: 0.0, y: 0.04, rx: 0.29, ry: 0.16 },
        { x: 0.23, y: 0.07, rx: 0.22, ry: 0.13 },
        { x: -0.12, y: -0.04, rx: 0.2, ry: 0.13 },
        { x: 0.11, y: -0.03, rx: 0.18, ry: 0.12 },
      ],
      seed: 23.4,
      noiseScale: 6.4,
      fineScale: 14.0,
      densityMin: 0.2,
      densityMax: 0.78,
      peakAlpha: 0.96,
      contrast: 0.65,
      flatBottomY: 0.18,
    },
    // 2: Swept Cirrus Streak (diagonal feathery ribbon)
    {
      lobes: [
        { x: -0.26, y: 0.09, rx: 0.24, ry: 0.095, rot: -0.24 },
        { x: -0.02, y: 0.01, rx: 0.29, ry: 0.11, rot: -0.22 },
        { x: 0.24, y: -0.08, rx: 0.22, ry: 0.085, rot: -0.2 },
      ],
      seed: 37.9,
      noiseScale: 9.8,
      fineScale: 21.0,
      densityMin: 0.34,
      densityMax: 0.92,
      peakAlpha: 0.74,
      contrast: 0.42,
      shear: 0.55,
    },
    // 3: Left-Heavy Billow tapering right
    {
      lobes: [
        { x: -0.18, y: -0.12, rx: 0.23, ry: 0.24 },
        { x: -0.14, y: 0.1, rx: 0.27, ry: 0.17 },
        { x: 0.05, y: 0.05, rx: 0.24, ry: 0.16 },
        { x: 0.24, y: 0.08, rx: 0.2, ry: 0.11 },
      ],
      seed: 49.1,
      noiseScale: 7.0,
      fineScale: 15.5,
      densityMin: 0.24,
      densityMax: 0.85,
      peakAlpha: 0.98,
      contrast: 0.68,
      flatBottomY: 0.25,
    },
    // 4: Broken Fluffy Tuft (irregular small porous cloud)
    {
      lobes: [
        { x: -0.16, y: 0.04, rx: 0.19, ry: 0.17 },
        { x: 0.04, y: -0.08, rx: 0.2, ry: 0.19 },
        { x: 0.19, y: 0.07, rx: 0.17, ry: 0.15 },
      ],
      seed: 61.3,
      noiseScale: 8.6,
      fineScale: 18.0,
      densityMin: 0.3,
      densityMax: 0.9,
      peakAlpha: 0.88,
      contrast: 0.56,
    },
    // 5: Broad Anvil Crown (dramatic flat base + wide top overhang)
    {
      lobes: [
        { x: -0.26, y: -0.11, rx: 0.22, ry: 0.14 },
        { x: 0.0, y: -0.15, rx: 0.28, ry: 0.17 },
        { x: 0.25, y: -0.1, rx: 0.22, ry: 0.14 },
        { x: -0.06, y: 0.09, rx: 0.26, ry: 0.17 },
        { x: 0.12, y: 0.12, rx: 0.24, ry: 0.15 },
      ],
      seed: 73.8,
      noiseScale: 6.2,
      fineScale: 14.5,
      densityMin: 0.22,
      densityMax: 0.82,
      peakAlpha: 1.0,
      contrast: 0.84,
      flatBottomY: 0.24,
    },
    // 6: S-Curved Jet-Stream Wisp
    {
      lobes: [
        { x: -0.27, y: 0.08, rx: 0.21, ry: 0.085, rot: 0.18 },
        { x: -0.06, y: 0.0, rx: 0.24, ry: 0.09, rot: -0.18 },
        { x: 0.15, y: -0.05, rx: 0.23, ry: 0.085, rot: 0.14 },
        { x: 0.3, y: 0.02, rx: 0.14, ry: 0.065, rot: 0.22 },
      ],
      seed: 88.2,
      noiseScale: 10.8,
      fineScale: 23.0,
      densityMin: 0.36,
      densityMax: 0.94,
      peakAlpha: 0.72,
      contrast: 0.38,
      shear: 0.7,
    },
    // 7: Twin-Peak Cumulus
    {
      lobes: [
        { x: -0.21, y: -0.14, rx: 0.19, ry: 0.22 },
        { x: 0.19, y: -0.1, rx: 0.18, ry: 0.2 },
        { x: -0.14, y: 0.09, rx: 0.24, ry: 0.16 },
        { x: 0.14, y: 0.1, rx: 0.24, ry: 0.16 },
        { x: 0.0, y: 0.08, rx: 0.2, ry: 0.14 },
      ],
      seed: 104.5,
      noiseScale: 7.5,
      fineScale: 16.0,
      densityMin: 0.25,
      densityMax: 0.85,
      peakAlpha: 0.98,
      contrast: 0.7,
      flatBottomY: 0.24,
    },
  ];

  for (let tileIdx = 0; tileIdx < specs.length; tileIdx++) {
    const spec = specs[tileIdx];
    const col = tileIdx % cols;
    const row = Math.floor(tileIdx / cols);
    const ox = col * tileSize;
    const oy = row * tileSize;

    for (let ly = 0; ly < tileSize; ly++) {
      const ny = ly / tileSize - 0.5;
      const edgeY = Math.min(ly, tileSize - 1 - ly);
      const maskY = smoothstep(10, 32, edgeY);

      for (let lx = 0; lx < tileSize; lx++) {
        const nx = lx / tileSize - 0.5;
        const edgeX = Math.min(lx, tileSize - 1 - lx);
        const maskX = smoothstep(10, 32, edgeX);
        const edgeMask = maskX * maskY;

        const pxIdx = ((oy + ly) * w + (ox + lx)) * 4;
        if (edgeMask <= 0.001) {
          data[pxIdx] = 255;
          data[pxIdx + 1] = 255;
          data[pxIdx + 2] = 255;
          data[pxIdx + 3] = 0;
          continue;
        }

        let baseMask = 0;
        for (const lobe of spec.lobes) {
          let dx = nx - lobe.x;
          let dy = ny - lobe.y;
          if (lobe.rot) {
            const cs = Math.cos(lobe.rot);
            const sn = Math.sin(lobe.rot);
            const rx = dx * cs - dy * sn;
            const ry = dx * sn + dy * cs;
            dx = rx;
            dy = ry;
          }
          const d = Math.hypot(dx / lobe.rx, dy / lobe.ry);
          const lv = 1 - smoothstep(0.24, 1.0, d);
          if (lv > baseMask) baseMask = lv;
        }

        // Optional flat underside cut for authentic stratocumulus / cumulus shelves
        if (spec.flatBottomY !== undefined) {
          baseMask *= 1 - smoothstep(spec.flatBottomY - 0.14, spec.flatBottomY + 0.05, ny);
        }

        const nX = nx * spec.noiseScale + (spec.shear ? ny * spec.shear * 4.5 : 0);
        const nY = ny * spec.noiseScale;
        const n = fbm2D(nX + 3.1, nY + 1.7, 4, spec.seed);
        const fine = fbm2D(nX * (spec.fineScale / spec.noiseScale) + 8.3, nY * (spec.fineScale / spec.noiseScale) + 2.9, 3, spec.seed + 19.7);

        const density = baseMask * (0.56 + n * 0.65) + (fine - 0.5) * 0.24;
        const alpha = smoothstep(spec.densityMin, spec.densityMax, density) * edgeMask * spec.peakAlpha;

        // Sunlit top (ly=0 -> ny=-0.5) vs shaded base (ly=255 -> ny=+0.5)
        const heightShade = smoothstep(0.32, -0.28, ny + nx * -0.14 + (n - 0.5) * 0.22);
        const minLit = 1.0 - spec.contrast * 0.72;
        const lit = Math.max(minLit, Math.min(1.0, minLit + heightShade * (1.0 - minLit) + (fine - 0.5) * 0.08));

        data[pxIdx] = Math.round(lit * 255);
        data[pxIdx + 1] = Math.round(lit * 0.99 * 255);
        data[pxIdx + 2] = Math.round((0.94 + lit * 0.06) * 255);
        data[pxIdx + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  cachedCloudAtlas = tex;
  return tex;
}
