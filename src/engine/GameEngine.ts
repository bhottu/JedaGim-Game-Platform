import {
  CAPSULE_BONUS,
  GRAZE_BASE_BONUS,
  HIT_PENALTY,
  MAX_COMBO,
  SCORE_DRAIN_PER_SEC,
  STARTING_SCORE,
  STORM_DRAIN_PER_SEC,
  TARGET_ALTITUDE,
  TOTAL_CAPSULES,
  UMKM_SUPPLY_BONUS,
  getZoneAtAltitude,
} from '../config/zones.ts';
import { VEHICLE_MAP } from '../config/vehicles.ts';
import type {
  GamePhase,
  GameSettings,
  HudCallout,
  HudSnapshot,
  LivePilot,
  ProximityAlert,
  RunResult,
  UmkmAd,
  VehicleId,
} from '../types.ts';
import { SceneManager } from './SceneManager.ts';
import { AtmosphereSky } from './AtmosphereSky.ts';
import { createPlayerRig, type PlayerRig } from './PlayerMeshFactory.ts';
import { ParticleSystem } from './ParticleSystem.ts';
import { UmkmWorldManager } from './UmkmWorldManager.ts';
import { ObstaclePool } from './ObstaclePool.ts';
import { InputManager } from './InputManager.ts';
import { AudioEngine } from '../audio/AudioEngine.ts';
import { NetworkClient } from '../network/NetworkClient.ts';

const FIXED_DT = 1 / 120;
const BOUNDS_X = 7.8;
const BOUNDS_Y = 4.4;

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFinish: (result: RunResult) => void;
  onPauseChange: (paused: boolean) => void;
  onSettingsChange: (settings: GameSettings) => void;
}

export class GameEngine {
  private readonly sceneMgr: SceneManager;
  private readonly sky: AtmosphereSky;
  private readonly particles: ParticleSystem;
  private readonly umkmWorld: UmkmWorldManager;
  private readonly obstacles: ObstaclePool;
  private readonly input: InputManager;
  private readonly audio: AudioEngine;
  private readonly net: NetworkClient;
  private readonly callbacks: EngineCallbacks;

  private playerRig: PlayerRig;
  private vehicleId: VehicleId = 'jetpack-rakitan';
  private nickname = 'Pilot Nusantara';
  private settings: GameSettings;

  private phase: GamePhase = 'lobby';
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private hudTimer = 0;
  private liveSyncTimer = 0;
  private impressionTimer = 0;
  private finishElapsed = 0;
  private totalTime = 0;

  // Player kinematic & scoring state
  private px = 0;
  private py = 0;
  private roll = 0;
  private pitch = 0;
  private barrelRollTimer = 0;
  private speed = 140;
  private altitude = 0;
  private elapsedMs = 0;
  private score = STARTING_SCORE;
  private grazeBonus = 0;
  private capsuleBonus = 0;
  private umkmSupplyBonus = 0;
  private penalties = 0;
  private combo = 1;
  private comboTimer = 0;
  private maxCombo = 1;
  private grazeCount = 0;
  private hitCount = 0;
  private capsules = 0;
  private boostEnergy = 100;
  private boostTimer = 0;
  private invulnTimer = 0;
  private inStorm = false;
  private cloudMist = 0;
  private nightFactor = 0;
  private shockwaveTimer = 0;
  private currentZoneIdx = 0;
  private sessionId: string | null = null;

  // Live pilots & alerts
  private pilots: LivePilot[] = [];
  private onlineCount = 8;
  private lastAheadPilotId = '';
  private alertSeq = 1;
  private activeCallout: HudCallout | null = null;
  private calloutTimer = 0;
  private activeProximity: ProximityAlert | null = null;
  private proximityTimer = 0;
  private proximityCooldown = 3.0;

  constructor(
    canvas: HTMLCanvasElement,
    initialSettings: GameSettings,
    net: NetworkClient,
    callbacks: EngineCallbacks,
  ) {
    this.settings = { ...initialSettings };
    this.net = net;
    this.callbacks = callbacks;

    this.sceneMgr = new SceneManager(canvas);
    this.sceneMgr.applyQuality(this.settings.quality);
    this.nightFactor = this.settings.timeOfDay === 'night' ? 1 : 0;
    this.sceneMgr.setTimeOfDay(this.settings.timeOfDay);

    this.sky = new AtmosphereSky(this.sceneMgr.scene);
    this.particles = new ParticleSystem(this.sceneMgr.scene);
    this.umkmWorld = new UmkmWorldManager(this.sceneMgr.scene);
    this.obstacles = new ObstaclePool(this.sceneMgr.scene);
    this.input = new InputManager(canvas);
    this.input.setConfig(this.settings.touchMode, this.settings.sensitivity);
    this.audio = new AudioEngine();
    this.audio.setEnabled(this.settings.sound, this.settings.music);

    this.playerRig = createPlayerRig(this.vehicleId);
    this.sceneMgr.scene.add(this.playerRig.root);

    window.addEventListener('resize', this.onResize);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public setUmkmAds(ads: UmkmAd[]) {
    this.umkmWorld.setAds(ads);
  }

  public setLivePilots(pilots: LivePilot[], onlineCount: number) {
    this.pilots = pilots;
    this.onlineCount = onlineCount;
  }

  public setVehicle(id: VehicleId) {
    if (this.vehicleId === id) return;
    this.vehicleId = id;
    this.sceneMgr.scene.remove(this.playerRig.root);
    this.playerRig.dispose();
    this.playerRig = createPlayerRig(id);
    this.sceneMgr.scene.add(this.playerRig.root);
    this.playerRig.root.position.set(this.px, this.py, 0);
  }

  public setNickname(name: string) {
    const cleaned = name.trim().slice(0, 18);
    this.nickname = cleaned.length >= 2 ? cleaned : 'Pilot Nusantara';
  }

  public applySettings(next: Partial<GameSettings>) {
    const prevTime = this.settings.timeOfDay;
    this.settings = { ...this.settings, ...next };
    this.sceneMgr.applyQuality(this.settings.quality);
    if (this.settings.timeOfDay !== prevTime) {
      this.sceneMgr.setTimeOfDay(this.settings.timeOfDay);
    }
    this.input.setConfig(this.settings.touchMode, this.settings.sensitivity);
    this.audio.setEnabled(this.settings.sound, this.settings.music);
    this.playerRig.root.visible = !(this.phase === 'playing' && this.settings.camera === 'first');
    this.callbacks.onSettingsChange(this.settings);
  }

  public triggerBoostFromUI() {
    this.audio.unlock();
    this.input.triggerBoost();
  }

  public setJoystick(x: number, y: number) {
    this.input.setJoystick(x, y);
  }

  public async startRun(nickname: string, vehicleId: VehicleId) {
    this.audio.unlock();
    this.setNickname(nickname);
    this.setVehicle(vehicleId);

    const spec = VEHICLE_MAP[this.vehicleId];
    this.phase = 'playing';
    this.px = 0;
    this.py = 0;
    this.roll = 0;
    this.pitch = 0;
    this.barrelRollTimer = 0;
    this.speed = spec.physics.cruiseSpeed * 0.72;
    this.altitude = 0;
    this.elapsedMs = 0;
    this.score = STARTING_SCORE;
    this.grazeBonus = 0;
    this.capsuleBonus = 0;
    this.umkmSupplyBonus = 0;
    this.penalties = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.grazeCount = 0;
    this.hitCount = 0;
    this.capsules = 0;
    this.boostEnergy = 100;
    this.boostTimer = 0;
    this.invulnTimer = 0;
    this.inStorm = false;
    this.cloudMist = 0;
    this.shockwaveTimer = 0;
    this.currentZoneIdx = 0;
    this.activeCallout = null;
    this.activeProximity = null;
    this.proximityCooldown = 2.8;
    this.lastAheadPilotId = '';
    this.finishElapsed = 0;

    this.obstacles.resetRun();
    this.umkmWorld.resetRun();
    this.playerRig.root.position.set(0, 0, 0);
    this.playerRig.root.visible = this.settings.camera !== 'first';
    this.playerRig.visual.rotation.set(0, 0, 0);
    this.playerRig.shieldRing.visible = false;

    this.showCallout('LEPAS LANDAS! MENUJU ORBIT!', 'zone');
    this.audio.playZoneChange();
    this.callbacks.onPauseChange(false);

    this.net.sendJoin(this.nickname, this.vehicleId);
    this.sessionId = await this.net.startSession(this.nickname, this.vehicleId);
  }

  public togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.updateContinuous(false, 0, false, this.altitude / TARGET_ALTITUDE);
      this.callbacks.onPauseChange(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.callbacks.onPauseChange(false);
    }
  }

  public returnToLobby() {
    this.phase = 'lobby';
    this.px = 0;
    this.py = 0;
    this.altitude = 0;
    this.obstacles.resetRun();
    this.umkmWorld.resetRun();
    this.playerRig.root.position.set(0, 0, 0);
    this.playerRig.root.visible = true;
    this.playerRig.visual.rotation.set(0, 0, 0);
    this.audio.updateContinuous(false, 0, false, 0);
    this.callbacks.onPauseChange(false);
    this.pushHud();
  }

  private showCallout(text: string, tone: HudCallout['tone']) {
    this.activeCallout = { id: this.alertSeq++, text, tone };
    this.calloutTimer = 1.65;
  }

  private showProximity(text: string, kind: ProximityAlert['kind']) {
    this.activeProximity = { id: this.alertSeq++, text, kind };
    this.proximityTimer = 2.8;
  }

  private activateSkill() {
    if (this.boostEnergy < 35 || this.boostTimer > 0.2) return;
    const spec = VEHICLE_MAP[this.vehicleId];
    this.boostEnergy = Math.max(0, this.boostEnergy - 45);
    this.boostTimer = 1.65;
    this.shockwaveTimer = 0.52;
    this.playerRig.shieldRing.visible = true;
    this.playerRig.shieldRing.scale.setScalar(0.6);
    this.playerRig.shieldMat.color.set(spec.accentColor);
    this.playerRig.shieldMat.opacity = 0.85;
    this.sceneMgr.addShake(0.32);
    this.audio.playBoost();

    const cleared = this.obstacles.applyShockwave(this.px, this.py, spec.physics.shockwaveRadius);
    if (cleared > 0) {
      const pts = cleared * 30;
      this.score += pts;
      this.grazeBonus += pts;
      this.showCallout(`${spec.skillName}! ${cleared} puing mental +${pts}`, 'combo');
    } else {
      this.showCallout(`${spec.skillName}! TURBO AKTIF`, 'bonus');
    }
    this.particles.spawnBurst(this.px, this.py, -0.4, spec.accentColor, 24, 14);
  }

  private stepSimulation(dt: number) {
    this.totalTime += dt;
    this.input.update(dt);

    const targetNight = this.settings.timeOfDay === 'night' ? 1 : 0;
    this.nightFactor += (targetNight - this.nightFactor) * (1 - Math.exp(-4.5 * dt));

    if (this.input.consumeMuteToggle()) {
      this.applySettings({ sound: !this.settings.sound });
    }
    if (this.input.consumeCameraToggle() && this.phase === 'playing') {
      this.applySettings({ camera: this.settings.camera === 'third' ? 'first' : 'third' });
    }
    if (this.input.consumePauseToggle() && (this.phase === 'playing' || this.phase === 'paused')) {
      this.togglePause();
    }

    if (this.phase === 'lobby') {
      this.cloudMist = 0;
      const lobbyProgress = 0.24 + Math.sin(this.totalTime * 0.14) * 0.04;
      this.sky.update(dt, lobbyProgress, 20, 0, 0, this.nightFactor);
      this.sceneMgr.updateLighting(lobbyProgress, this.nightFactor);
      this.particles.update(dt, 0, 0, 44, 0.14, false);
      this.playerRig.root.position.set(0, Math.sin(this.totalTime * 2.1) * 0.18, 0);
      this.playerRig.visual.rotation.set(0.03, Math.sin(this.totalTime * 0.7) * 0.06, Math.sin(this.totalTime * 1.4) * 0.05);
      for (const s of this.playerRig.accentSpinners) s.rotation.z += dt * 3;
      this.playerRig.update(dt, {
        time: this.totalTime,
        steerX: 0,
        steerY: 0,
        speedRatio: 0.28,
        isBoosting: false,
        isLobby: true,
      });
      this.sceneMgr.updateLobbyCamera(dt);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'finished') {
      this.finishElapsed += dt;
      this.cloudMist = 0;
      this.sky.update(dt, 1.0, 14, 0, 0, this.nightFactor);
      this.sceneMgr.updateLighting(1.0, this.nightFactor);
      this.particles.update(dt, this.px, this.py, 22, 0.1, false);
      this.sceneMgr.updateFinishCamera(dt, this.finishElapsed);
      this.playerRig.root.visible = true;
      this.playerRig.root.position.lerp(this.playerRig.root.position.set(0, Math.sin(this.finishElapsed * 2) * 0.25, 0), 0.1);
      this.playerRig.visual.rotation.y += dt * 0.6;
      this.playerRig.update(dt, {
        time: this.totalTime,
        steerX: 0,
        steerY: 0,
        speedRatio: 0.15,
        isBoosting: false,
        isLobby: true,
      });
      return;
    }

    // --- ACTIVE PLAYING STEP ---
    const spec = VEHICLE_MAP[this.vehicleId];
    this.elapsedMs += dt * 1000;

    if (this.input.consumeBoost()) {
      this.activateSkill();
    }

    // Update timers
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.activeCallout = null;
    }
    if (this.proximityTimer > 0) {
      this.proximityTimer -= dt;
      if (this.proximityTimer <= 0) this.activeProximity = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Energy regen slowly over flight
    this.boostEnergy = Math.min(100, this.boostEnergy + dt * 6.5);

    // Steering kinematics
    const steerMul = spec.physics.steerSpeed;
    this.px = Math.max(-BOUNDS_X, Math.min(BOUNDS_X, this.px + this.input.steerX * steerMul * dt));
    this.py = Math.max(-BOUNDS_Y, Math.min(BOUNDS_Y, this.py + this.input.steerY * steerMul * 0.78 * dt));

    const targetRoll = -this.input.steerX * 0.56;
    const targetPitch = this.input.steerY * 0.24;
    const bankAlpha = 1 - Math.exp(-12 * dt);
    this.roll += (targetRoll - this.roll) * bankAlpha;
    this.pitch += (targetPitch - this.pitch) * bankAlpha;

    let extraRoll = 0;
    if (this.barrelRollTimer > 0) {
      this.barrelRollTimer = Math.max(0, this.barrelRollTimer - dt);
      extraRoll = (1 - this.barrelRollTimer / 0.55) * Math.PI * 2;
    }

    // Longitudinal speed curve
    const isBoosting = this.boostTimer > 0;
    const targetSpeed = isBoosting ? spec.physics.boostSpeed : spec.physics.cruiseSpeed;
    const accel = isBoosting ? spec.physics.accelRate * 2.4 : spec.physics.accelRate;
    if (this.speed < targetSpeed) {
      this.speed = Math.min(targetSpeed, this.speed + accel * dt);
    } else {
      this.speed = Math.max(targetSpeed, this.speed - accel * 0.9 * dt);
    }

    this.altitude = Math.min(TARGET_ALTITUDE, this.altitude + this.speed * dt);
    const progress01 = this.altitude / TARGET_ALTITUDE;

    // Constant time drain
    this.score = Math.max(0, this.score - SCORE_DRAIN_PER_SEC * dt);

    // Zone transition detection
    const zone = getZoneAtAltitude(this.altitude);
    if (zone.index > this.currentZoneIdx) {
      this.currentZoneIdx = zone.index;
      this.showCallout(`MEMASUKI ${zone.name.toUpperCase()}!`, 'zone');
      this.audio.playZoneChange();
    }

    // World updates
    this.cloudMist = this.sky.update(
      dt,
      progress01,
      this.speed * 0.55,
      this.px,
      this.py,
      this.nightFactor,
    );
    this.sceneMgr.updateLighting(progress01, this.nightFactor);
    this.obstacles.update(dt, this.altitude, this.speed * 0.68);
    this.umkmWorld.update(dt, this.altitude, this.speed * 0.68, this.px, this.py, (ad) => {
      this.umkmSupplyBonus += UMKM_SUPPLY_BONUS;
      this.score += UMKM_SUPPLY_BONUS;
      this.boostEnergy = Math.min(100, this.boostEnergy + 28);
      this.audio.playPickup();
      this.particles.spawnBurst(this.px, this.py, 0, '#34d399', 20, 11);
      this.showCallout(`Suplai ${ad.name}! +${UMKM_SUPPLY_BONUS}`, 'umkm');
    });

    // Collision, near-miss, storm, capsule & ring checks
    let insideStorm = false;
    const hitR = spec.physics.hitRadius;
    const grazeExtra = spec.physics.nearMissBonusRadius + (isBoosting ? 0.45 : 0);

    for (const ent of this.obstacles.entities) {
      if (!ent.active) continue;
      if (Math.abs(ent.z) > 2.2) continue;

      const dist = Math.hypot(ent.x - this.px, ent.y - this.py);

      if (ent.kind === 'storm') {
        if (dist < ent.radius + hitR * 0.5) {
          insideStorm = true;
        }
        continue;
      }

      if (ent.kind === 'ring') {
        if (!ent.triggered && dist < ent.radius + hitR * 0.45) {
          ent.triggered = true;
          this.boostTimer = Math.max(this.boostTimer, 1.9);
          this.boostEnergy = Math.min(100, this.boostEnergy + 35);
          this.barrelRollTimer = 0.55;
          const pts = 110;
          this.score += pts;
          this.grazeBonus += pts;
          this.audio.playBoost();
          this.particles.spawnBurst(this.px, this.py, 0, '#4ade80', 22, 13);
          this.showCallout(`SLIPSTREAM TURBO! +${pts}`, 'combo');
        }
        continue;
      }

      if (ent.kind === 'capsule') {
        if (!ent.triggered && dist < ent.radius + hitR * 0.6) {
          ent.triggered = true;
          ent.active = false;
          ent.group.visible = false;
          this.capsules = Math.min(TOTAL_CAPSULES, this.capsules + 1);
          this.capsuleBonus += CAPSULE_BONUS;
          this.score += CAPSULE_BONUS;
          this.boostEnergy = Math.min(100, this.boostEnergy + 20);
          this.audio.playPickup();
          this.particles.spawnBurst(this.px, this.py, 0, '#facc15', 22, 12);
          this.showCallout(`Kapsul Data ${this.capsules}/${TOTAL_CAPSULES}! +${CAPSULE_BONUS}`, 'bonus');
        }
        continue;
      }

      // Solid hazard (drone / asteroid / mine)
      if (dist < ent.radius + hitR) {
        if (this.invulnTimer <= 0) {
          const dmg = Math.round(HIT_PENALTY * spec.physics.damageFactor);
          this.score = Math.max(0, this.score - dmg);
          this.penalties += dmg;
          this.hitCount += 1;
          this.combo = 1;
          this.comboTimer = 0;
          this.speed = Math.max(70, this.speed * 0.58);
          this.invulnTimer = 1.1;
          this.sceneMgr.addShake(1.05);
          this.audio.playHit();
          this.particles.spawnBurst(this.px, this.py, 0, '#ef4444', 28, 15);
          this.showCallout(`NABRAK! -${dmg} poin`, 'hit');
          ent.vx += (ent.x - this.px) * 14;
          ent.vy += (ent.y - this.py) * 14;
        }
      } else if (!ent.grazed && dist < ent.radius + hitR + grazeExtra) {
        ent.grazed = true;
        this.grazeCount += 1;
        this.combo = Math.min(MAX_COMBO, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 4.2;
        const pts = GRAZE_BASE_BONUS * this.combo;
        this.grazeBonus += pts;
        this.score += pts;
        this.boostEnergy = Math.min(100, this.boostEnergy + 18);
        this.audio.playNearMiss(this.combo);
        this.particles.spawnBurst((this.px + ent.x) * 0.5, (this.py + ent.y) * 0.5, 0, '#fbbf24', 12, 9);
        this.showCallout(`Nyerempet tipis x${this.combo}! +${pts}`, 'combo');
      }
    }

    this.inStorm = insideStorm;
    if (insideStorm) {
      const loss = STORM_DRAIN_PER_SEC * dt;
      this.score = Math.max(0, this.score - loss);
      this.penalties += loss;
    }

    // Update player 3D transform & effects
    this.playerRig.root.position.set(this.px, this.py, 0);
    this.playerRig.visual.rotation.set(this.pitch, 0, this.roll + extraRoll);
    if (this.invulnTimer > 0) {
      this.playerRig.root.visible =
        this.settings.camera !== 'first' && Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.playerRig.root.visible = this.settings.camera !== 'first';
    }

    for (const s of this.playerRig.accentSpinners) {
      s.rotation.z += dt * (isBoosting ? 9 : 4);
      if (this.vehicleId === 'kargo-umkm') s.rotation.y += dt * 3;
    }

    if (this.shockwaveTimer > 0) {
      this.shockwaveTimer -= dt;
      const t = 1 - Math.max(0, this.shockwaveTimer / 0.52);
      this.playerRig.shieldRing.scale.setScalar(0.6 + t * 5.8);
      this.playerRig.shieldMat.opacity = (1 - t) * 0.85;
      if (this.shockwaveTimer <= 0) {
        this.playerRig.shieldRing.visible = false;
      }
    }

    const boostVisualRatio = Math.max(
      0,
      Math.min(1, (this.speed - spec.physics.cruiseSpeed * 0.7) / (spec.physics.boostSpeed - spec.physics.cruiseSpeed * 0.7)),
    );
    this.playerRig.update(dt, {
      time: this.totalTime,
      steerX: this.input.steerX,
      steerY: this.input.steerY,
      speedRatio: boostVisualRatio,
      isBoosting,
      isLobby: false,
    });
    this.particles.update(dt, this.px, this.py, this.speed, boostVisualRatio, true);
    this.sceneMgr.updateGameplayCamera(
      dt,
      this.px,
      this.py,
      this.roll,
      boostVisualRatio,
      this.settings.camera,
    );
    this.audio.updateContinuous(true, boostVisualRatio, isBoosting, progress01);

    // Periodic impression flush (every 4s)
    this.impressionTimer += dt;
    if (this.impressionTimer >= 4.0) {
      this.impressionTimer = 0;
      const ids = this.umkmWorld.flushImpressions();
      if (ids.length > 0) void this.net.reportImpressions(ids);
    }

    // Periodic live WS position update
    this.liveSyncTimer += dt;
    if (this.liveSyncTimer >= 0.25) {
      this.liveSyncTimer = 0;
      this.net.sendPosition(this.altitude, this.speed, false);
    }

    // Live pilot proximity notifications
    this.proximityCooldown -= dt;
    if (this.proximityCooldown <= 0 && this.settings.showLivePlayers && this.pilots.length > 0) {
      let nearestAhead: LivePilot | null = null;
      let nearestDiff = Infinity;
      for (const p of this.pilots) {
        const diff = p.altitude - this.altitude;
        if (diff > 15 && diff < 260 && diff < nearestDiff) {
          nearestDiff = diff;
          nearestAhead = p;
        }
      }
      if (nearestAhead) {
        this.lastAheadPilotId = nearestAhead.id;
        this.showProximity(`${nearestAhead.name} ${Math.round(nearestDiff)} m di atasmu`, 'ahead');
        this.proximityCooldown = 5.5;
      } else if (this.lastAheadPilotId) {
        const passed = this.pilots.find((p) => p.id === this.lastAheadPilotId);
        if (passed && this.altitude > passed.altitude + 20) {
          this.showProximity(`Kamu baru menyalip ${passed.name}!`, 'passed');
          this.lastAheadPilotId = '';
          this.proximityCooldown = 5.0;
        }
      }
    }

    // Finish docking check!
    if (this.altitude >= TARGET_ALTITUDE) {
      void this.finishRun();
    }
  }

  private async finishRun() {
    this.phase = 'finished';
    this.finishElapsed = 0;
    this.audio.updateContinuous(false, 0, false, 1);
    this.audio.playVictory();
    this.particles.spawnBurst(0, 0, -2, '#2dd4bf', 42, 16);
    this.net.sendPosition(TARGET_ALTITUDE, 0, true);

    const pending = this.umkmWorld.flushImpressions();
    if (pending.length > 0) void this.net.reportImpressions(pending);

    const spec = VEHICLE_MAP[this.vehicleId];
    const baseTimeScore = Math.max(0, Math.round(STARTING_SCORE - (this.elapsedMs / 1000) * SCORE_DRAIN_PER_SEC));
    let finalScore = Math.round(this.score);
    let isSpecialCapped = false;
    if (spec.isSpecial && spec.maxBonusScore !== undefined) {
      const cap = baseTimeScore + spec.maxBonusScore;
      if (finalScore > cap) {
        finalScore = cap;
        isSpecialCapped = true;
      }
    }

    const submitRes = await this.net.submitScore({
      sessionId: this.sessionId,
      nickname: this.nickname,
      vehicleId: this.vehicleId,
      score: finalScore,
      elapsedMs: Math.round(this.elapsedMs),
      maxCombo: this.maxCombo,
      capsules: this.capsules,
    });

    const result: RunResult = {
      score: finalScore,
      baseTimeScore,
      grazeBonus: Math.round(this.grazeBonus),
      capsuleBonus: Math.round(this.capsuleBonus),
      umkmSupplyBonus: Math.round(this.umkmSupplyBonus),
      penalties: Math.round(this.penalties),
      elapsedMs: Math.round(this.elapsedMs),
      maxCombo: this.maxCombo,
      grazeCount: this.grazeCount,
      hitCount: this.hitCount,
      capsules: this.capsules,
      totalCapsules: TOTAL_CAPSULES,
      vehicleId: this.vehicleId,
      nickname: this.nickname,
      rank: submitRes.rank,
      isSpecialCapped,
      encounteredUmkm: this.umkmWorld.getEncounteredAds(),
    };
    this.callbacks.onFinish(result);
  }

  private pushHud() {
    const zone = getZoneAtAltitude(this.altitude);
    const zoneProgress = (this.altitude - zone.minAlt) / Math.max(1, zone.maxAlt - zone.minAlt);
    this.callbacks.onHudUpdate({
      phase: this.phase,
      altitude: Math.round(this.altitude),
      targetAltitude: TARGET_ALTITUDE,
      speed: Math.round(this.speed),
      score: Math.round(this.score),
      elapsedMs: this.elapsedMs,
      combo: this.combo,
      comboTimerRatio: Math.max(0, Math.min(1, this.comboTimer / 4.2)),
      boostEnergy: Math.round(this.boostEnergy),
      isBoosting: this.boostTimer > 0,
      inStorm: this.inStorm,
      cloudMist: this.cloudMist,
      capsules: this.capsules,
      totalCapsules: TOTAL_CAPSULES,
      zone,
      zoneProgress: Math.max(0, Math.min(1, zoneProgress)),
      camera: this.settings.camera,
      timeOfDay: this.settings.timeOfDay,
      pilots: this.settings.showLivePlayers ? this.pilots : [],
      onlineCount: this.onlineCount,
      callout: this.activeCallout,
      proximity: this.activeProximity,
    });
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.accumulator += rawDt;
    while (this.accumulator >= FIXED_DT) {
      this.stepSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    this.sceneMgr.render();

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.pushHud();
    }
  };

  private onResize = () => {
    this.sceneMgr.handleResize();
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.playerRig.dispose();
    this.sky.dispose();
    this.particles.dispose();
    this.umkmWorld.dispose();
    this.audio.dispose();
    this.sceneMgr.dispose();
  }
}
