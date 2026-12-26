import * as THREE from 'three';
import {
  createCloudAtlasTexture,
  createEarthMaps,
  createMoonTexture,
} from './ProceduralMaterials.ts';

function createSoftHaloTexture(innerColor: string, midColor: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.32, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface PuffOffset {
  ox: number;
  oy: number;
  oz: number;
}

interface CloudCluster {
  x: number;
  y: number;
  z: number;
  speedMul: number;
  puffs: PuffOffset[];
}

interface StarData {
  x: number;
  y: number;
  z: number;
  size: number;
}

const CLUSTER_COUNT = 32;
const PUFFS_PER_CLUSTER = 5;
const TOTAL_PUFFS = CLUSTER_COUNT * PUFFS_PER_CLUSTER;

export class AtmosphereSky {
  public readonly group = new THREE.Group();
  private readonly skyMat: THREE.ShaderMaterial;

  // Celestial bodies (Day Sun + Night Cratered Moon)
  private readonly sunGroup = new THREE.Group();
  private readonly sunDiscMat: THREE.MeshBasicMaterial;
  private readonly sunGlowMat: THREE.SpriteMaterial;
  private readonly moonGroup = new THREE.Group();
  private readonly moonMat: THREE.MeshStandardMaterial;
  private readonly moonGlowMat: THREE.SpriteMaterial;

  // Photorealistic 4-layer tilted Earth
  private readonly earthGroup = new THREE.Group();
  private readonly earthTiltGroup = new THREE.Group();
  private readonly earthMesh: THREE.Mesh;
  private readonly earthMat: THREE.ShaderMaterial;
  private readonly earthCloudMesh: THREE.Mesh;
  private readonly earthCloudMat: THREE.MeshBasicMaterial;
  private readonly atmosphereMat: THREE.ShaderMaterial;
  private readonly auroraMesh: THREE.Mesh;
  private readonly auroraMat: THREE.ShaderMaterial;

  // Volumetric single-draw-call instanced cloud billboard system (8-tile atlas x mirror flips)
  private readonly cloudMesh: THREE.Mesh;
  private readonly cloudGeo: THREE.InstancedBufferGeometry;
  private readonly cloudMat: THREE.ShaderMaterial;
  private readonly cloudOffsets: Float32Array;
  private readonly cloudScales: Float32Array;
  private readonly cloudTints: Float32Array;
  private readonly cloudMetas: Float32Array;
  private readonly cloudOffsetAttr: THREE.InstancedBufferAttribute;
  private readonly cloudScaleAttr: THREE.InstancedBufferAttribute;
  private readonly cloudTintAttr: THREE.InstancedBufferAttribute;
  private readonly cloudMetaAttr: THREE.InstancedBufferAttribute;
  private readonly clusters: CloudCluster[] = [];

  private readonly starMesh: THREE.InstancedMesh;
  private readonly starMat: THREE.MeshBasicMaterial;
  private readonly stars: StarData[] = [];
  private readonly dummy = new THREE.Object3D();

  // Day/Night cloud tint interpolation colors
  private readonly cSunDayLow = new THREE.Color('#fff5e6');
  private readonly cSunDayHigh = new THREE.Color('#f4f9ff');
  private readonly cSunNight = new THREE.Color('#7ca3d4');
  private readonly cShadDayLow = new THREE.Color('#6c8db8');
  private readonly cShadDayHigh = new THREE.Color('#527db3');
  private readonly cShadNight = new THREE.Color('#111c3a');
  private readonly cSunOut = new THREE.Color();
  private readonly cShadOut = new THREE.Color();
  private readonly cAtmoDay = new THREE.Color('#3bbcff');
  private readonly cAtmoNight = new THREE.Color('#1e64e8');
  private readonly cCloudShellDay = new THREE.Color('#f8fbff');
  private readonly cCloudShellNight = new THREE.Color('#5e7da8');

  private time = 0;
  private mistSmoothed = 0;

  constructor(scene: THREE.Scene) {
    // 1. Sky Dome GLSL Shader (Crisp Bright Daytime Ascent <-> Starry Milky Way Night Sky)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uProgress: { value: 0.0 },
        uTime: { value: 0.0 },
        uNightFactor: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uTime;
        uniform float uNightFactor;
        varying vec3 vWorldDir;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash2(i);
          float b = hash2(i + vec2(1.0, 0.0));
          float c = hash2(i + vec2(0.0, 1.0));
          float d = hash2(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm3(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            v += a * noise2(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        vec3 mix4(vec3 c0, vec3 c1, vec3 c2, vec3 c3, float p) {
          if (p < 0.333) return mix(c0, c1, p / 0.333);
          if (p < 0.666) return mix(c1, c2, (p - 0.333) / 0.333);
          return mix(c2, c3, (p - 0.666) / 0.334);
        }

        void main() {
          float p = clamp(uProgress, 0.0, 1.0);
          float nf = clamp(uNightFactor, 0.0, 1.0);
          float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);

          // DAY SKY: crisp bright azure-blue sky -> deep cobalt stratosphere -> obsidian orbit
          vec3 dTop = mix4(
            vec3(0.067, 0.235, 0.541),
            vec3(0.025, 0.095, 0.30),
            vec3(0.009, 0.024, 0.085),
            vec3(0.004, 0.009, 0.028),
            p
          );
          vec3 dMid = mix4(
            vec3(0.204, 0.510, 0.878),
            vec3(0.085, 0.26, 0.58),
            vec3(0.032, 0.11, 0.29),
            vec3(0.015, 0.038, 0.11),
            p
          );
          vec3 dHor = mix4(
            vec3(0.722, 0.863, 1.0),
            vec3(0.32, 0.68, 0.98),
            vec3(0.11, 0.44, 0.82),
            vec3(0.045, 0.22, 0.48),
            p
          );
          vec3 dayCol = mix(dHor, dMid, smoothstep(0.26, 0.64, h));
          dayCol = mix(dayCol, dTop, smoothstep(0.56, 0.96, h));

          // Soft sunlit golden warmth around daytime solar vector
          vec3 sunDir = normalize(vec3(0.34, 0.28, -0.9));
          float sunGlow = pow(max(dot(vWorldDir, sunDir), 0.0), 6.0) * (1.0 - smoothstep(0.42, 0.85, p));
          dayCol += vec3(0.32, 0.22, 0.09) * sunGlow;

          // Subtle daytime wispy cirrus clouds near horizon
          float cloudBand = smoothstep(0.34, 0.46, h) * (1.0 - smoothstep(0.52, 0.64, h));
          float wispFade = 1.0 - smoothstep(0.28, 0.56, p);
          if (cloudBand * wispFade * (1.0 - nf) > 0.01) {
            vec2 uvWisp = vec2(vWorldDir.x / (0.35 + abs(vWorldDir.z)), vWorldDir.y * 5.0);
            float n = fbm3(uvWisp * 2.2 + vec2(uTime * 0.016, uTime * 0.006));
            float wispMask = smoothstep(0.45, 0.84, n) * cloudBand * wispFade;
            dayCol = mix(dayCol, vec3(0.95, 0.97, 1.0), wispMask * 0.42);
          }

          // NIGHT SKY: deep starry midnight navy from 0 m + angled Milky Way galactic band!
          vec3 nTop = vec3(0.008, 0.020, 0.071);
          vec3 nMid = vec3(0.024, 0.067, 0.169);
          vec3 nHor = mix(vec3(0.063, 0.141, 0.322), vec3(0.028, 0.092, 0.24), p);
          vec3 nightCol = mix(nHor, nMid, smoothstep(0.24, 0.60, h));
          nightCol = mix(nightCol, nTop, smoothstep(0.55, 0.94, h));

          // Angled Milky Way dust & star-cluster wash across upper sky
          float mwCoord = vWorldDir.y * 0.72 + vWorldDir.x * 0.58 - 0.18;
          float mwBand = exp(-pow(mwCoord * 3.6, 2.0));
          float mwNoise = fbm3(vec2(vWorldDir.x * 4.2 - vWorldDir.y * 2.6, vWorldDir.z * 3.8 + 1.5));
          float mwDust = smoothstep(0.28, 0.78, mwNoise);
          vec3 mwCol = mix(vec3(0.11, 0.18, 0.38), vec3(0.32, 0.25, 0.52), mwDust);
          nightCol += mwCol * mwBand * (0.28 + mwDust * 0.42) * smoothstep(0.25, 0.65, h);

          // Blend cosmic nebula subtly at high orbit
          float neb = sin(vWorldDir.x * 3.1 + 1.2) * cos(vWorldDir.z * 2.7 - 0.8 + uTime * 0.01);
          float nebMask = max(0.0, neb) * max(nf * 0.65, smoothstep(0.45, 0.95, p));
          nightCol += vec3(0.09, 0.04, 0.22) * nebMask * 0.42;
          dayCol += vec3(0.06, 0.025, 0.15) * max(0.0, neb) * smoothstep(0.55, 0.95, p) * 0.32;

          vec3 col = mix(dayCol, nightCol, nf);

          // Soft atmospheric cyan limb glow peeking along horizon
          float limb = exp(-pow((h - 0.42) * 5.4, 2.0));
          float limbStrength = mix(0.22, 0.54, max(nf * 0.55, smoothstep(0.2, 0.85, p)));
          col += mix(vec3(0.35, 0.72, 1.0), vec3(0.12, 0.48, 0.92), nf) * limb * limbStrength;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 20), this.skyMat);
    this.group.add(skyDome);

    // 2A. Daytime Sun Disc + Soft Radial Corona Glow
    this.sunDiscMat = new THREE.MeshBasicMaterial({
      color: '#fff9e8',
      transparent: true,
      opacity: 1,
      fog: false,
    });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(18, 20, 14), this.sunDiscMat);
    this.sunGroup.add(sunDisc);

    this.sunGlowMat = new THREE.SpriteMaterial({
      map: createSoftHaloTexture('rgba(255,250,230,0.92)', 'rgba(255,205,130,0.34)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0.9,
    });
    const sunGlow = new THREE.Sprite(this.sunGlowMat);
    sunGlow.scale.set(115, 115, 1);
    this.sunGroup.add(sunGlow);
    this.sunGroup.position.set(112, 92, -340);
    this.group.add(this.sunGroup);

    // 2B. Nighttime Cratered Moon + Soft Silver Halo
    this.moonMat = new THREE.MeshStandardMaterial({
      map: createMoonTexture(),
      roughness: 0.92,
      metalness: 0.0,
      emissive: '#dbeafe',
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    const moonSphere = new THREE.Mesh(new THREE.SphereGeometry(18, 28, 20), this.moonMat);
    this.moonGroup.add(moonSphere);

    this.moonGlowMat = new THREE.SpriteMaterial({
      map: createSoftHaloTexture('rgba(219,234,254,0.65)', 'rgba(148,197,255,0.22)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      opacity: 0,
    });
    const moonGlow = new THREE.Sprite(this.moonGlowMat);
    moonGlow.scale.set(82, 82, 1);
    this.moonGroup.add(moonGlow);
    this.moonGroup.position.set(-108, 92, -330);
    this.moonGroup.visible = false;
    this.group.add(this.moonGroup);

    // 3. Photorealistic 4-Layer Tilted Earth ("Blue Marble" + Clouds + Rayleigh Halo + Aurora)
    // Tilt X = -PI/2 keeps BOTH polar UV seams hidden far off-screen so pure equatorial oceans,
    // fractal continents, swirling clouds & coastal city lights glide smoothly across the horizon!
    const earthMaps = createEarthMaps();
    this.earthTiltGroup.rotation.set(-Math.PI / 2, 0, 0.22);
    this.earthGroup.add(this.earthTiltGroup);

    this.earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: earthMaps.dayMap },
        uNightMap: { value: earthMaps.nightMap },
        uLandMask: { value: earthMaps.landMaskMap },
        uSunDir: { value: new THREE.Vector3(0.45, 0.58, 0.68).normalize() },
        uNightFactor: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalWorld;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDayMap;
        uniform sampler2D uNightMap;
        uniform sampler2D uLandMask;
        uniform vec3 uSunDir;
        uniform float uNightFactor;

        varying vec2 vUv;
        varying vec3 vNormalWorld;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          vec3 N = normalize(vNormalWorld);
          vec3 NV = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          vec3 L = normalize(uSunDir);

          vec3 dayCol = texture2D(uDayMap, vUv).rgb;
          vec3 cityCol = texture2D(uNightMap, vUv).rgb;
          float waterMask = texture2D(uLandMask, vUv).r;

          float nf = clamp(uNightFactor, 0.0, 1.0);

          // Soft terminator wrap illumination in Day vs deep moonlit globe in Night
          float ndl = dot(N, L);
          float dayLight = smoothstep(-0.22, 0.65, ndl);
          vec3 litDay = dayCol * (0.28 + 0.92 * dayLight);

          // Glittering ocean specular sun-glint strictly on water (uLandMask)
          vec3 H = normalize(L + normalize(vec3(0.0, 0.25, 1.0)));
          float spec = pow(max(dot(N, H), 0.0), 42.0) * waterMask * smoothstep(0.0, 0.4, ndl);
          litDay += vec3(0.92, 0.96, 1.0) * spec * 0.55;

          // Subtle coastal city lights peeking near day terminator
          litDay += cityCol * (1.0 - smoothstep(-0.25, 0.16, ndl)) * 0.9;

          // Dramatic Night globe: deep moonlit silhouette + radiant golden megacity constellations!
          vec3 litNight = dayCol * vec3(0.11, 0.18, 0.34) + cityCol * 2.45;

          vec3 surf = mix(litDay, litNight, nf);

          // Rayleigh atmospheric Fresnel scattering wrapping across the surface horizon limb
          float fresnel = pow(clamp(1.0 - max(dot(NV, V), 0.0), 0.0, 1.0), 3.1);
          vec3 rayleighCol = mix(vec3(0.24, 0.68, 1.0), vec3(0.14, 0.48, 0.95), nf);
          surf += rayleighCol * fresnel * mix(0.85, 0.92, nf);

          gl_FragColor = vec4(surf, 1.0);
        }
      `,
    });

    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(172, 64, 42), this.earthMat);
    this.earthTiltGroup.add(this.earthMesh);

    // Layer 2: Elevated drifting transparent weather-system cloud shell
    this.earthCloudMat = new THREE.MeshBasicMaterial({
      map: earthMaps.cloudMap,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      fog: false,
      color: '#f8fbff',
    });
    this.earthCloudMesh = new THREE.Mesh(new THREE.SphereGeometry(174.4, 56, 36), this.earthCloudMat);
    this.earthTiltGroup.add(this.earthCloudMesh);

    // Layer 3: Outer Rayleigh atmospheric limb glow
    this.atmosphereMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uOpacity: { value: 0.55 },
        uColor: { value: new THREE.Color('#3bbcff') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float rim = pow(clamp(0.74 - dot(normalize(vNormal), normalize(vViewPos)), 0.0, 1.0), 2.5);
          gl_FragColor = vec4(uColor, rim * uOpacity);
        }
      `,
    });
    const atmoHalo = new THREE.Mesh(new THREE.SphereGeometry(183, 48, 32), this.atmosphereMat);
    this.earthGroup.add(atmoHalo);

    // Layer 4: Animated Aurora Borealis Curtain along upper Earth limb (Mode Malam showcase!)
    this.auroraMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave = sin(uv.x * 18.0 + uTime * 0.9) * 2.2 + cos(uv.x * 9.0 - uTime * 0.55) * 1.6;
          pos.z += wave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float x = vUv.x;
          float y = vUv.y;
          float curtain = 0.5 + 0.5 * sin(x * 32.0 + uTime * 1.2 + sin(x * 11.0 - uTime * 0.6) * 2.0);
          float shimmer = 0.65 + 0.35 * sin(x * 58.0 - uTime * 2.1);
          float vFade = smoothstep(0.0, 0.25, y) * (1.0 - smoothstep(0.45, 1.0, y));
          float hFade = smoothstep(0.0, 0.16, x) * (1.0 - smoothstep(0.84, 1.0, x));

          vec3 col = mix(vec3(0.18, 0.94, 0.76), vec3(0.62, 0.36, 1.0), smoothstep(0.24, 0.86, y));
          float a = curtain * shimmer * vFade * hFade * uOpacity * 1.05;
          gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        }
      `,
    });
    const auroraGeo = new THREE.CylinderGeometry(182, 182, 34, 64, 1, true, -0.82, 1.64);
    auroraGeo.rotateY(Math.PI);
    auroraGeo.rotateX(0.24);
    this.auroraMesh = new THREE.Mesh(auroraGeo, this.auroraMat);
    this.auroraMesh.position.set(0, 162, 54);
    this.auroraMesh.visible = false;
    this.earthGroup.add(this.auroraMesh);

    this.earthGroup.position.set(0, -198, -182);
    this.group.add(this.earthGroup);

    // 4. Multi-Archetype Soft Volumetric Cloud Atlas (Single GPU Draw Call, 16 silhouettes!)
    const basePlane = new THREE.PlaneGeometry(1, 1);
    this.cloudGeo = new THREE.InstancedBufferGeometry();
    this.cloudGeo.index = basePlane.index;
    this.cloudGeo.attributes.position = basePlane.attributes.position;
    this.cloudGeo.attributes.uv = basePlane.attributes.uv;
    this.cloudGeo.instanceCount = TOTAL_PUFFS;

    this.cloudOffsets = new Float32Array(TOTAL_PUFFS * 3);
    this.cloudScales = new Float32Array(TOTAL_PUFFS * 2);
    this.cloudTints = new Float32Array(TOTAL_PUFFS * 3);
    this.cloudMetas = new Float32Array(TOTAL_PUFFS * 4);

    for (let cIdx = 0; cIdx < CLUSTER_COUNT; cIdx++) {
      const puffs: PuffOffset[] = [];
      for (let p = 0; p < PUFFS_PER_CLUSTER; p++) {
        puffs.push({ ox: 0, oy: 0, oz: 0 });
      }
      this.clusters.push({
        x: 0,
        y: 0,
        z: 0,
        speedMul: 0.5 + Math.random() * 0.4,
        puffs,
      });
      this.populateCluster(cIdx, true);
    }

    this.cloudOffsetAttr = new THREE.InstancedBufferAttribute(this.cloudOffsets, 3);
    this.cloudOffsetAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudScaleAttr = new THREE.InstancedBufferAttribute(this.cloudScales, 2);
    this.cloudScaleAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudTintAttr = new THREE.InstancedBufferAttribute(this.cloudTints, 3);
    this.cloudTintAttr.setUsage(THREE.DynamicDrawUsage);
    this.cloudMetaAttr = new THREE.InstancedBufferAttribute(this.cloudMetas, 4);
    this.cloudMetaAttr.setUsage(THREE.DynamicDrawUsage);

    this.cloudGeo.setAttribute('aOffset', this.cloudOffsetAttr);
    this.cloudGeo.setAttribute('aScale', this.cloudScaleAttr);
    this.cloudGeo.setAttribute('aTint', this.cloudTintAttr);
    this.cloudGeo.setAttribute('aMeta', this.cloudMetaAttr);
    basePlane.dispose();

    const cloudAtlas = createCloudAtlasTexture();
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uCloudMap: { value: cloudAtlas },
        uTime: { value: 0 },
        uGlobalAlpha: { value: 0.88 },
        uSunTint: { value: new THREE.Color('#fff5e6') },
        uShadowTint: { value: new THREE.Color('#6c8db8') },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset;
        attribute vec2 aScale;
        attribute vec3 aTint;
        attribute vec4 aMeta;

        uniform float uTime;

        varying vec2 vUv;
        varying vec3 vTint;
        varying float vShade;
        varying float vAlpha;

        void main() {
          float tile = floor(aMeta.z + 0.5);
          float col = mod(tile, 4.0);
          float row = floor(tile / 4.0);
          float flip = aMeta.w < 0.0 ? -1.0 : 1.0;
          float localU = flip < 0.0 ? (1.0 - uv.x) : uv.x;
          vUv = (vec2(col, row) + mix(vec2(0.018), vec2(0.982), vec2(localU, uv.y))) / vec2(4.0, 2.0);

          vTint = aTint;
          vShade = aMeta.y;

          vec4 mvCenter = modelViewMatrix * vec4(aOffset, 1.0);
          float camDist = -mvCenter.z;

          float nearFade = smoothstep(3.5, 25.0, camDist);
          float farFade = 1.0 - smoothstep(185.0, 292.0, camDist);
          vAlpha = nearFade * farFade * abs(aMeta.w);

          float ang = aMeta.x + uTime * 0.025;
          float cs = cos(ang);
          float sn = sin(ang);
          vec2 local = position.xy * aScale;
          vec2 rotated = vec2(local.x * cs - local.y * sn, local.x * sn + local.y * cs);

          mvCenter.xy += rotated;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uCloudMap;
        uniform float uGlobalAlpha;
        uniform vec3 uSunTint;
        uniform vec3 uShadowTint;

        varying vec2 vUv;
        varying vec3 vTint;
        varying float vShade;
        varying float vAlpha;

        void main() {
          vec4 tex = texture2D(uCloudMap, vUv);
          float a = tex.a * vAlpha * uGlobalAlpha;
          if (a < 0.01) discard;

          float lightMix = clamp(vShade * 0.55 + tex.r * 0.52, 0.0, 1.0);
          vec3 litCol = mix(uShadowTint, uSunTint, lightMix) * vTint;
          gl_FragColor = vec4(litCol, a);
        }
      `,
    });

    this.cloudMesh = new THREE.Mesh(this.cloudGeo, this.cloudMat);
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.renderOrder = 2;
    this.group.add(this.cloudMesh);

    // 5. Pooled Instanced Starfield (bright immediately from 0 m in Mode Malam!)
    const starCount = 1050;
    const starGeo = new THREE.OctahedronGeometry(0.46, 0);
    this.starMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starMesh = new THREE.InstancedMesh(starGeo, this.starMat, starCount);
    this.starMesh.frustumCulled = false;

    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fef08a'),
      new THREE.Color('#c4b5fd'),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 180 + Math.random() * 220;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const s: StarData = {
        x: r * Math.sin(phi) * Math.cos(theta),
        y: r * Math.cos(phi),
        z: -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 40,
        size: 0.35 + Math.random() * 1.35,
      };
      this.stars.push(s);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.scale.setScalar(s.size);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.starMesh.setMatrixAt(i, this.dummy.matrix);
      this.starMesh.setColorAt(i, palette[i % palette.length]);
    }
    this.starMesh.instanceMatrix.needsUpdate = true;
    if (this.starMesh.instanceColor) this.starMesh.instanceColor.needsUpdate = true;
    this.group.add(this.starMesh);

    scene.add(this.group);
  }

  private populateCluster(cIdx: number, initialSpawn: boolean) {
    const cl = this.clusters[cIdx];
    const isNear = cIdx % 5 === 0;
    const side = Math.random() > 0.5 ? 1 : -1;
    cl.x = isNear ? (Math.random() - 0.5) * 16 : side * (11.5 + Math.random() * 44);
    cl.y = isNear ? (Math.random() - 0.5) * 11 : (Math.random() - 0.5) * 32 - 3;
    cl.z = initialSpawn ? -Math.random() * 285 + 22 : -275 - Math.random() * 40;
    cl.speedMul = 0.48 + Math.random() * 0.42;

    // 5 distinct cloud cluster archetypes so clouds never look identical!
    const archetype = (initialSpawn ? cIdx % 5 : Math.floor(Math.random() * 5));
    const clusterTint = 0.9 + Math.random() * 0.14;
    const warmShift = (Math.random() - 0.5) * 0.06;

    const baseCursor = cIdx * PUFFS_PER_CLUSTER;
    for (let p = 0; p < PUFFS_PER_CLUSTER; p++) {
      const idx = baseCursor + p;
      const pf = cl.puffs[p];
      let w = 0;
      let h = 0;
      let shade = 0.6;
      let rot = 0;
      let tile = 0;
      let opacity = 0.9;

      if (archetype === 0) {
        // Archetype 0: Towering Cumulus (5 puffs: flat base + rising cauliflower domes)
        const isBase = p < 2;
        pf.ox = isBase ? (p === 0 ? -4.2 : 4.0) + (Math.random() - 0.5) * 1.8 : (p - 3) * 3.1 + (Math.random() - 0.5) * 2.0;
        pf.oy = isBase ? -1.8 - Math.random() * 0.9 : 1.4 + (p - 2) * 0.95 + Math.random() * 1.2;
        pf.oz = (Math.random() - 0.5) * 4.5;
        w = isBase ? 17 + Math.random() * 7 : 12 + Math.random() * 7.5;
        h = isBase ? 7.5 + Math.random() * 3.0 : 11 + Math.random() * 5.2;
        shade = isBase ? 0.12 + Math.random() * 0.18 : 0.72 + Math.random() * 0.28;
        rot = (Math.random() - 0.5) * 0.18;
        tile = isBase ? (Math.random() < 0.5 ? 1 : 5) : [0, 3, 7][Math.floor(Math.random() * 3)];
        opacity = isBase ? 0.95 : 0.88;
      } else if (archetype === 1) {
        // Archetype 1: Long Flat Stratocumulus Bank (4 horizontal layered puffs)
        if (p < 4) {
          pf.ox = (p - 1.5) * 6.4 + (Math.random() - 0.5) * 2.2;
          pf.oy = (p % 2 === 0 ? -0.9 : 0.55) + (Math.random() - 0.5) * 0.8;
          pf.oz = (Math.random() - 0.5) * 3.5;
          w = 20 + Math.random() * 10;
          h = 5.5 + Math.random() * 3.0;
          shade = p % 2 === 0 ? 0.22 + Math.random() * 0.16 : 0.65 + Math.random() * 0.25;
          rot = (Math.random() - 0.5) * 0.09;
          tile = [1, 5, 3][Math.floor(Math.random() * 3)];
          opacity = 0.86;
        }
      } else if (archetype === 2) {
        // Archetype 2: Wind-Swept Cirrus Streaks (2-3 airy translucent ribbons)
        const count = 2 + (cIdx % 2);
        if (p < count) {
          pf.ox = (p - 0.7) * 8.5 + (Math.random() - 0.5) * 3.0;
          pf.oy = (Math.random() - 0.5) * 3.4;
          pf.oz = (Math.random() - 0.5) * 5.0;
          w = 18 + Math.random() * 11;
          h = 4.6 + Math.random() * 2.6;
          shade = 0.78 + Math.random() * 0.22;
          rot = (Math.random() - 0.5) * 0.34;
          tile = Math.random() < 0.5 ? 2 : 6;
          opacity = 0.54 + Math.random() * 0.18;
        }
      } else if (archetype === 3) {
        // Archetype 3: Lopsided Medium Cumulus (3 asymmetric puffs)
        if (p < 3) {
          pf.ox = (p - 1) * 4.4 + (Math.random() - 0.5) * 2.4;
          pf.oy = p === 0 ? 1.1 : -0.4 + (Math.random() - 0.5) * 1.4;
          pf.oz = (Math.random() - 0.5) * 4.0;
          w = 11 + Math.random() * 8;
          h = 7 + Math.random() * 6;
          shade = p === 0 ? 0.76 + Math.random() * 0.2 : 0.34 + Math.random() * 0.32;
          rot = (Math.random() - 0.5) * 0.24;
          tile = [0, 3, 7, 4][Math.floor(Math.random() * 4)];
          opacity = 0.84;
        }
      } else {
        // Archetype 4: Small Scattered Fluffy Tufts (1-2 standalone tufts)
        const count = 1 + (Math.random() < 0.55 ? 1 : 0);
        if (p < count) {
          pf.ox = (p === 0 ? 0 : (Math.random() - 0.5) * 8.0);
          pf.oy = (Math.random() - 0.5) * 2.4;
          pf.oz = (Math.random() - 0.5) * 3.0;
          w = 7.2 + Math.random() * 5.8;
          h = 4.6 + Math.random() * 3.4;
          shade = 0.62 + Math.random() * 0.35;
          rot = (Math.random() - 0.5) * 0.52;
          tile = [4, 6, 2][Math.floor(Math.random() * 3)];
          opacity = 0.72 + Math.random() * 0.18;
        }
      }

      const flipSign = Math.random() < 0.5 ? 1 : -1;
      this.cloudOffsets[idx * 3] = cl.x + pf.ox;
      this.cloudOffsets[idx * 3 + 1] = cl.y + pf.oy;
      this.cloudOffsets[idx * 3 + 2] = cl.z + pf.oz;
      this.cloudScales[idx * 2] = w;
      this.cloudScales[idx * 2 + 1] = h;
      this.cloudTints[idx * 3] = Math.min(1.06, clusterTint + warmShift);
      this.cloudTints[idx * 3 + 1] = Math.min(1.04, clusterTint);
      this.cloudTints[idx * 3 + 2] = Math.min(1.08, clusterTint - warmShift * 0.6);
      this.cloudMetas[idx * 4] = rot;
      this.cloudMetas[idx * 4 + 1] = shade;
      this.cloudMetas[idx * 4 + 2] = tile;
      this.cloudMetas[idx * 4 + 3] = flipSign * opacity;
    }
  }

  public update(
    dt: number,
    progress01: number,
    speed: number,
    playerX = 0,
    playerY = 0,
    nightFactor = 0,
  ): number {
    this.time += dt;
    const nf = Math.max(0, Math.min(1, nightFactor));

    this.skyMat.uniforms.uProgress.value = progress01;
    this.skyMat.uniforms.uTime.value = this.time;
    this.skyMat.uniforms.uNightFactor.value = nf;

    // Cross-fade Sun (Day) <-> Cratered Moon (Night)
    this.sunGroup.position.y = 92 + progress01 * 42 - nf * 18;
    this.sunGroup.position.x = 112 - progress01 * 28;
    const sunAlpha = Math.max(0, 1 - nf * 1.25);
    this.sunGroup.visible = sunAlpha > 0.02;
    this.sunDiscMat.opacity = sunAlpha;
    this.sunGlowMat.opacity = sunAlpha * 0.9;

    const moonAlpha = Math.max(0, Math.min(1, (nf - 0.1) / 0.85));
    this.moonGroup.visible = moonAlpha > 0.02;
    this.moonMat.opacity = moonAlpha;
    this.moonGlowMat.opacity = moonAlpha * 0.95;
    this.moonGroup.position.y = 88 + progress01 * 34;

    // Photorealistic tilted Earth rotation & drifting weather cloud shell
    this.earthMesh.rotation.y += dt * 0.026;
    this.earthCloudMesh.rotation.y += dt * 0.04;
    this.earthMat.uniforms.uNightFactor.value = nf;

    this.earthCloudMat.color.lerpColors(this.cCloudShellDay, this.cCloudShellNight, nf);
    this.earthCloudMat.opacity = 0.86 * (1 - nf) + 0.42 * nf;

    const earthReveal = Math.max(0, Math.min(1, (progress01 - 0.04) / 0.96));
    this.earthGroup.position.y = -198 + earthReveal * 36;
    this.earthGroup.position.z = -182 - earthReveal * 28;

    this.atmosphereMat.uniforms.uColor.value.lerpColors(this.cAtmoDay, this.cAtmoNight, nf);
    this.atmosphereMat.uniforms.uOpacity.value = 0.34 + earthReveal * 0.52 + nf * 0.18;

    // Animated Aurora Borealis Curtain glows in Mode Malam
    this.auroraMesh.visible = nf > 0.05;
    if (this.auroraMesh.visible) {
      this.auroraMat.uniforms.uTime.value = this.time;
      this.auroraMat.uniforms.uOpacity.value = nf * (0.48 + earthReveal * 0.48);
    }

    // Volumetric soft cloud clusters fade smoothly above Stratosfer
    const cloudFade = Math.max(0, 1 - Math.max(0, (progress01 - 0.36) / 0.24));
    this.cloudMesh.visible = cloudFade > 0.015;
    let targetMist = 0;

    if (this.cloudMesh.visible) {
      const tintT = Math.min(1, progress01 * 2.5);
      this.cSunOut.lerpColors(this.cSunDayLow, this.cSunDayHigh, tintT).lerp(this.cSunNight, nf);
      this.cShadOut.lerpColors(this.cShadDayLow, this.cShadDayHigh, tintT).lerp(this.cShadNight, nf);
      this.cloudMat.uniforms.uTime.value = this.time;
      this.cloudMat.uniforms.uGlobalAlpha.value = cloudFade * (0.88 - nf * 0.16);
      this.cloudMat.uniforms.uSunTint.value.copy(this.cSunOut);
      this.cloudMat.uniforms.uShadowTint.value.copy(this.cShadOut);

      let cursor = 0;
      let anyMorphed = false;
      for (let i = 0; i < this.clusters.length; i++) {
        const cl = this.clusters[i];
        cl.z += speed * cl.speedMul * dt;
        if (cl.z > 32) {
          this.populateCluster(i, false);
          anyMorphed = true;
        }

        if (cl.z > -16 && cl.z < 12) {
          const distXY = Math.hypot(cl.x - playerX, cl.y - playerY);
          if (distXY < 13.5) {
            const m = (1 - distXY / 13.5) * cloudFade;
            if (m > targetMist) targetMist = m;
          }
        }

        for (let p = 0; p < cl.puffs.length; p++) {
          const pf = cl.puffs[p];
          this.cloudOffsets[cursor * 3] = cl.x + pf.ox;
          this.cloudOffsets[cursor * 3 + 1] = cl.y + pf.oy;
          this.cloudOffsets[cursor * 3 + 2] = cl.z + pf.oz;
          cursor += 1;
        }
      }
      this.cloudOffsetAttr.needsUpdate = true;
      if (anyMorphed) {
        this.cloudScaleAttr.needsUpdate = true;
        this.cloudTintAttr.needsUpdate = true;
        this.cloudMetaAttr.needsUpdate = true;
      }
    }

    this.mistSmoothed += (targetMist - this.mistSmoothed) * (1 - Math.exp(-5.5 * dt));

    // Stars immediately illuminate Mode Malam from 0 m!
    const altitudeStarAlpha = Math.max(0, Math.min(1, (progress01 - 0.26) / 0.38));
    const starAlpha = Math.max(nf * 0.94, altitudeStarAlpha);
    this.starMesh.visible = starAlpha > 0.02;
    if (this.starMesh.visible) {
      this.starMat.opacity = starAlpha;
      this.starMesh.rotation.z = this.time * 0.008;
    }

    return this.mistSmoothed;
  }

  public dispose() {
    this.skyMat.dispose();
    this.sunDiscMat.dispose();
    this.sunGlowMat.dispose();
    this.moonMat.dispose();
    this.moonGlowMat.dispose();
    this.earthMat.dispose();
    this.earthCloudMat.dispose();
    this.atmosphereMat.dispose();
    this.auroraMat.dispose();
    this.cloudGeo.dispose();
    this.cloudMat.dispose();
    this.starMat.dispose();
  }
}
