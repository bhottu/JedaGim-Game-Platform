import * as THREE from 'three';
import type { CameraMode, QualityMode, TimeOfDay } from '../types.ts';
import { ZONES } from '../config/zones.ts';
import { createNightSkyEnvMap, createStudioSkyEnvMap } from './ProceduralMaterials.ts';

export class SceneManager {
  public readonly canvas: HTMLCanvasElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly fillLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;

  private readonly envRTDay: THREE.WebGLRenderTarget;
  private readonly envRTNight: THREE.WebGLRenderTarget;

  private quality: QualityMode = 'auto';
  private baseFov = 60;
  private currentFov = 60;
  private shakeIntensity = 0;
  private shakeX = 0;
  private shakeY = 0;
  private lobbyAngle = 0;

  private readonly cSunA = new THREE.Color();
  private readonly cSunB = new THREE.Color();
  private readonly cHemiSkyA = new THREE.Color();
  private readonly cHemiSkyB = new THREE.Color();
  private readonly cHemiGroundA = new THREE.Color();
  private readonly cHemiGroundB = new THREE.Color();
  private readonly cFogA = new THREE.Color();
  private readonly cFogB = new THREE.Color();
  private readonly cNightSun = new THREE.Color('#a4cbff');
  private readonly cNightHemiSky = new THREE.Color('#2a488a');
  private readonly cNightHemiGround = new THREE.Color('#091124');
  private readonly cNightFog = new THREE.Color('#040a1c');
  private readonly cDayRim = new THREE.Color('#60d5ff');
  private readonly cNightRim = new THREE.Color('#38bdf8');
  private readonly cDayFill = new THREE.Color('#ffd1a6');
  private readonly cNightFill = new THREE.Color('#fb923c');
  private readonly targetPos = new THREE.Vector3();
  private readonly targetLook = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(ZONES[0].fogColor, 0.004);
    this.scene.fog = this.fog;

    // Dual IBL environments (bright sunset/daylight vs. cosmic moonlit night)
    this.envRTDay = createStudioSkyEnvMap(this.renderer);
    this.envRTNight = createNightSkyEnvMap(this.renderer);
    this.scene.environment = this.envRTDay.texture;
    this.scene.environmentIntensity = 0.9;

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 900);
    this.camera.position.set(0, 2.2, 11.2);

    this.hemiLight = new THREE.HemisphereLight(
      ZONES[0].hemiSky,
      ZONES[0].hemiGround,
      ZONES[0].hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(ZONES[0].sunColor, ZONES[0].sunIntensity);
    this.sunLight.position.set(18, 28, 16);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#60d5ff', 1.15);
    this.rimLight.position.set(-16, -6, -24);
    this.scene.add(this.rimLight);

    // Subtle warm back-fill so fabric seams and astronaut limbs pop against dark space & bright clouds
    this.fillLight = new THREE.DirectionalLight('#ffd1a6', 0.65);
    this.fillLight.position.set(10, -8, 18);
    this.scene.add(this.fillLight);

    this.applyQuality('auto');
    this.handleResize();
  }

  public applyQuality(mode: QualityMode) {
    this.quality = mode;
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768;
    const dpr = window.devicePixelRatio || 1;
    let targetDpr = 1;
    if (mode === 'low') {
      targetDpr = 1;
    } else if (mode === 'high') {
      targetDpr = Math.min(dpr, 2.0);
    } else {
      targetDpr = Math.min(dpr, isMobile ? 1.5 : 2.0);
    }
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  public getQualityMode(): QualityMode {
    return this.quality;
  }

  public handleResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Widen vertical FOV naturally on portrait phones so side lanes & UMKM billboards remain visible
    this.baseFov = aspect < 0.72 ? 78 : aspect < 1.0 ? 72 : 60;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public addShake(amount: number) {
    this.shakeIntensity = Math.min(1.6, this.shakeIntensity + amount);
  }

  public setTimeOfDay(mode: TimeOfDay) {
    if (mode === 'night') {
      this.scene.environment = this.envRTNight.texture;
      this.scene.environmentIntensity = 0.72;
    } else {
      this.scene.environment = this.envRTDay.texture;
      this.scene.environmentIntensity = 0.9;
    }
  }

  public updateLighting(progress01: number, nightFactor = 0) {
    const nf = Math.max(0, Math.min(1, nightFactor));
    const scaled = Math.max(0, Math.min(ZONES.length - 1, progress01 * (ZONES.length - 1)));
    const idx = Math.floor(scaled);
    const nextIdx = Math.min(ZONES.length - 1, idx + 1);
    const t = scaled - idx;
    const a = ZONES[idx];
    const b = ZONES[nextIdx];

    this.cSunA.set(a.sunColor);
    this.cSunB.set(b.sunColor);
    this.sunLight.color.lerpColors(this.cSunA, this.cSunB, t);
    this.sunLight.color.lerp(this.cNightSun, nf);
    const daySunInt = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t;
    this.sunLight.intensity = daySunInt * (1 - nf) + 1.55 * nf;

    this.cHemiSkyA.set(a.hemiSky);
    this.cHemiSkyB.set(b.hemiSky);
    this.hemiLight.color.lerpColors(this.cHemiSkyA, this.cHemiSkyB, t);
    this.hemiLight.color.lerp(this.cNightHemiSky, nf);

    this.cHemiGroundA.set(a.hemiGround);
    this.cHemiGroundB.set(b.hemiGround);
    this.hemiLight.groundColor.lerpColors(this.cHemiGroundA, this.cHemiGroundB, t);
    this.hemiLight.groundColor.lerp(this.cNightHemiGround, nf);
    const dayHemiInt = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * t;
    this.hemiLight.intensity = dayHemiInt * (1 - nf) + 0.78 * nf;

    this.rimLight.color.lerpColors(this.cDayRim, this.cNightRim, nf);
    this.rimLight.intensity = 1.15 * (1 - nf) + 1.85 * nf;

    this.fillLight.color.lerpColors(this.cDayFill, this.cNightFill, nf);
    this.fillLight.intensity = 0.65 * (1 - nf) + 0.85 * nf;

    this.cFogA.set(a.fogColor);
    this.cFogB.set(b.fogColor);
    this.fog.color.lerpColors(this.cFogA, this.cFogB, t);
    this.fog.color.lerp(this.cNightFog, nf);

    const dayDensity = 0.0044 * (1 - progress01 * 0.72) + 0.0012;
    this.fog.density = dayDensity * (1 - nf) + 0.0024 * nf;
  }

  public updateLobbyCamera(dt: number) {
    this.lobbyAngle += dt * 0.4;
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.85;
    const dist = isPortrait ? 7.2 : 7.5;
    const offsetY = isPortrait ? 1.45 : 1.05;

    // Swing smoothly between side-front 3/4 and rear 3/4 so both the glossy visor & titanium jetpack shine
    const swing = Math.sin(this.lobbyAngle) * 1.35 + 1.15;
    this.targetPos.set(
      Math.sin(swing) * dist,
      offsetY + Math.sin(this.lobbyAngle * 0.8) * 0.25,
      Math.cos(swing) * dist,
    );
    const alpha = 1 - Math.exp(-4.5 * dt);
    this.camera.position.lerp(this.targetPos, alpha);

    // Frame taller & wider rigs cleanly between top stats bar and bottom carousel card
    const lookY = isPortrait ? -0.3 : 0.05;
    this.targetLook.set(0, lookY, 0);
    this.camera.lookAt(this.targetLook);

    const desiredFov = isPortrait ? 58 : 48;
    this.currentFov += (desiredFov - this.currentFov) * alpha;
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.rotation.z *= Math.exp(-6 * dt);
  }

  public updateGameplayCamera(
    dt: number,
    playerX: number,
    playerY: number,
    playerRoll: number,
    speedRatio: number,
    cameraMode: CameraMode,
  ) {
    // Decay shake smoothly
    if (this.shakeIntensity > 0.005) {
      this.shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-8.5 * dt);
    } else {
      this.shakeIntensity = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    const alpha = 1 - Math.exp(-9.5 * dt);
    const fovBoost = Math.max(0, speedRatio) * 13;
    const desiredFov = this.baseFov + fovBoost + (cameraMode === 'first' ? 6 : 0);
    this.currentFov += (desiredFov - this.currentFov) * (1 - Math.exp(-7 * dt));
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (cameraMode === 'first') {
      this.targetPos.set(playerX + this.shakeX * 0.35, playerY + 0.38 + this.shakeY * 0.35, -0.5);
      this.camera.position.lerp(this.targetPos, 1 - Math.exp(-18 * dt));
      this.targetLook.set(playerX * 1.05, playerY * 0.95 + 0.2, -90);
      this.camera.lookAt(this.targetLook);
      this.camera.rotation.z = playerRoll * 0.28;
    } else {
      const chaseZ = this.camera.aspect < 0.85 ? 12.6 : 10.6;
      this.targetPos.set(
        playerX * 0.6 + this.shakeX,
        playerY * 0.56 + 1.55 + this.shakeY,
        chaseZ,
      );
      this.camera.position.lerp(this.targetPos, alpha);
      this.targetLook.set(playerX * 0.42, playerY * 0.42 - 0.1, -34);
      this.camera.lookAt(this.targetLook);
      this.camera.rotation.z += (playerRoll * 0.14 - this.camera.rotation.z) * (1 - Math.exp(-8 * dt));
    }
  }

  public updateFinishCamera(dt: number, elapsedFinish: number) {
    const angle = elapsedFinish * 0.5;
    this.targetPos.set(Math.sin(angle) * 9.5, 2.2 + Math.cos(angle * 0.7) * 1.2, 12.5);
    this.camera.position.lerp(this.targetPos, 1 - Math.exp(-2.8 * dt));
    this.targetLook.set(0, 0.2, -8);
    this.camera.lookAt(this.targetLook);
  }

  public render() {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.envRTDay.dispose();
    this.envRTNight.dispose();
    this.renderer.dispose();
  }
}
