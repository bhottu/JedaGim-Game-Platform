import * as THREE from 'three';
import { TARGET_ALTITUDE, TOTAL_CAPSULES } from '../config/zones.ts';
import { createAsteroidMaps, createBrushedMetalMaps } from './ProceduralMaterials.ts';

export type HazardKind = 'drone' | 'asteroid' | 'mine' | 'storm' | 'ring' | 'capsule';

export interface PooledEntity {
  kind: HazardKind;
  group: THREE.Group;
  spinner?: THREE.Object3D;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rotSpeed: number;
  radius: number;
  grazed: boolean;
  triggered: boolean;
}

function makeBannerTex(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#062038';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#2dd4bf';
  ctx.font = '800 30px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 49);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ObstaclePool {
  public readonly entities: PooledEntity[] = [];
  public readonly stationGroup = new THREE.Group();
  private readonly stationRing: THREE.Mesh;

  private spawnTimer = 0.6;
  private nextCapsuleIdx = 0;
  private stationActive = false;
  private stationZ = -260;

  constructor(scene: THREE.Scene) {
    const metalMaps = createBrushedMetalMaps();
    const asteroidMaps = createAsteroidMaps();
    const darkMetal = new THREE.MeshStandardMaterial({
      color: '#334155',
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.015,
      roughnessMap: metalMaps.roughnessMap,
      metalness: 0.78,
      roughness: 0.3,
    });
    const redGlow = new THREE.MeshBasicMaterial({ color: '#ef4444', fog: false });
    const rotorDiscMat = new THREE.MeshBasicMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#c2bdb5',
      map: asteroidMaps.map,
      bumpMap: asteroidMaps.bumpMap,
      bumpScale: 0.085,
      roughness: 0.9,
      metalness: 0.06,
      flatShading: false,
    });
    const mineMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.015,
      metalness: 0.85,
      roughness: 0.24,
      emissive: '#dc2626',
      emissiveIntensity: 0.42,
    });
    const stormMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.92,
      fog: false,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      metalness: 0.85,
      roughness: 0.16,
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
    });

    // Sculpted Saucer / Quadcopter Patrol Drones (Zones 1–2)
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.76, 18, 12), darkMetal);
      body.scale.set(1.22, 0.48, 1.22);
      g.add(body);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.075, 8, 24), darkMetal);
      collar.rotation.x = Math.PI / 2;
      g.add(collar);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), redGlow);
      eye.position.set(0, -0.02, 0.82);
      g.add(eye);

      const rotorGroup = new THREE.Group();
      const discGeo = new THREE.CircleGeometry(0.56, 18);
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2 + Math.PI / 4;
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.35, 8), darkMetal);
        arm.rotation.z = Math.PI / 2;
        arm.rotation.y = -ang;
        arm.position.set(Math.cos(ang) * 0.68, 0.14, Math.sin(ang) * 0.68);
        g.add(arm);

        const blurDisc = new THREE.Mesh(discGeo, rotorDiscMat);
        blurDisc.rotation.x = -Math.PI / 2;
        blurDisc.position.set(Math.cos(ang) * 1.2, 0.06, Math.sin(ang) * 1.2);
        rotorGroup.add(blurDisc);
      }
      const mainBlade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.14), darkMetal);
      mainBlade.position.y = 0.08;
      rotorGroup.add(mainBlade);
      rotorGroup.position.y = 0.16;
      g.add(rotorGroup);
      g.visible = false;
      scene.add(g);
      this.entities.push({
        kind: 'drone',
        group: g,
        spinner: rotorGroup,
        active: false,
        x: 0,
        y: 0,
        z: 999,
        vx: 0,
        vy: 0,
        rotSpeed: 10,
        radius: 1.05,
        grazed: false,
        triggered: false,
      });
    }

    // Organic Cratered Smooth-Shaded Asteroids (Zones 3–4)
    const asteroidGeos: THREE.BufferGeometry[] = [];
    for (let v = 0; v < 4; v++) {
      const geo = new THREE.IcosahedronGeometry(1.36, 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) {
        const vx = pos.getX(k);
        const vy = pos.getY(k);
        const vz = pos.getZ(k);
        const len = Math.hypot(vx, vy, vz) || 1;
        const nx = vx / len;
        const ny = vy / len;
        const nz = vz / len;
        const disp =
          1 +
          Math.sin(nx * 3.8 + v * 1.9) * Math.cos(ny * 4.2 - v * 1.1) * 0.16 +
          Math.sin(nz * 6.5 + nx * 3.1 + v * 2.7) * 0.08;
        pos.setXYZ(k, vx * disp, vy * disp * 0.88, vz * disp);
      }
      geo.computeVertexNormals();
      asteroidGeos.push(geo);
    }

    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(asteroidGeos[i % asteroidGeos.length], rockMat);
      rock.scale.set(0.95 + (i % 3) * 0.12, 0.9 + (i % 2) * 0.16, 0.96);
      g.add(rock);
      g.visible = false;
      scene.add(g);
      this.entities.push({
        kind: 'asteroid',
        group: g,
        spinner: rock,
        active: false,
        x: 0,
        y: 0,
        z: 999,
        vx: 0,
        vy: 0,
        rotSpeed: 1.2 + (i % 4) * 0.35,
        radius: 1.25,
        grazed: false,
        triggered: false,
      });
    }

    // Orbital Mines (Zones 2–4)
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), mineMat);
      g.add(core);
      for (let k = 0; k < 6; k++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 6), redGlow);
        const dir = new THREE.Vector3(
          k === 0 ? 1 : k === 1 ? -1 : 0,
          k === 2 ? 1 : k === 3 ? -1 : 0,
          k === 4 ? 1 : k === 5 ? -1 : 0,
        );
        spike.position.copy(dir).multiplyScalar(1.1);
        spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        g.add(spike);
      }
      g.visible = false;
      scene.add(g);
      this.entities.push({
        kind: 'mine',
        group: g,
        spinner: g,
        active: false,
        x: 0,
        y: 0,
        z: 999,
        vx: 0,
        vy: 0,
        rotSpeed: 1.1,
        radius: 1.15,
        grazed: false,
        triggered: false,
      });
    }

    // Radiation / Storm Hazard Clouds
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 10), stormMat);
      g.add(cloud);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(2.55, 0.14, 8, 22),
        new THREE.MeshBasicMaterial({ color: '#f87171', transparent: true, opacity: 0.7 }),
      );
      g.add(inner);
      g.visible = false;
      scene.add(g);
      this.entities.push({
        kind: 'storm',
        group: g,
        spinner: inner,
        active: false,
        x: 0,
        y: 0,
        z: 999,
        vx: 0,
        vy: 0,
        rotSpeed: 2.2,
        radius: 3.1,
        grazed: false,
        triggered: false,
      });
    }

    // Green Slipstream Boost Rings (shortcut turbo)
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.2, 10, 28), ringMat);
      g.add(ring);
      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.08, 8, 24),
        new THREE.MeshBasicMaterial({ color: '#86efac', transparent: true, opacity: 0.7 }),
      );
      g.add(innerRing);
      g.visible = false;
      scene.add(g);
      this.entities.push({
        kind: 'ring',
        group: g,
        spinner: ring,
        active: false,
        x: 0,
        y: 0,
        z: 999,
        vx: 0,
        vy: 0,
        rotSpeed: 2.5,
        radius: 2.5,
        grazed: false,
        triggered: false,
      });
    }

    // Golden Data Capsules (10 collectibles across flight)
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), goldMat);
      g.add(gem);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.07, 8, 22),
        new THREE.MeshBasicMaterial({ color: '#fef08a', fog: false }),
      );
      halo.rotation.x = Math.PI / 2;
      g.add(halo);
      g.visible = false;
      scene.add(g);
      this.entities.push({
        kind: 'capsule',
        group: g,
        spinner: gem,
        active: false,
        x: 0,
        y: 0,
        z: 999,
        vx: 0,
        vy: 0,
        rotSpeed: 3.1,
        radius: 1.5,
        grazed: false,
        triggered: false,
      });
    }

    // Stasiun Orbit Nusantara (Grand Finish Monument at 10,000 m)
    const stationMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.65,
      roughness: 0.25,
    });
    const dockGlow = new THREE.MeshBasicMaterial({ color: '#2dd4bf', fog: false });
    this.stationRing = new THREE.Mesh(new THREE.TorusGeometry(11.5, 1.35, 16, 48), stationMat);
    this.stationGroup.add(this.stationRing);
    const portalGlow = new THREE.Mesh(
      new THREE.TorusGeometry(9.6, 0.42, 12, 40),
      dockGlow,
    );
    this.stationGroup.add(portalGlow);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.65), stationMat);
      spoke.position.set(Math.cos(ang) * 13.6, Math.sin(ang) * 13.6, 0);
      spoke.rotation.z = ang - Math.PI / 2;
      this.stationGroup.add(spoke);
    }

    const bannerTex = makeBannerTex('STASIUN ORBIT NUSANTARA');
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 3.4),
      new THREE.MeshBasicMaterial({ map: bannerTex, fog: false }),
    );
    banner.position.set(0, 14.5, 0.5);
    this.stationGroup.add(banner);
    this.stationGroup.visible = false;
    scene.add(this.stationGroup);
  }

  public resetRun() {
    this.spawnTimer = 0.55;
    this.nextCapsuleIdx = 0;
    this.stationActive = false;
    this.stationZ = -260;
    this.stationGroup.visible = false;

    for (const e of this.entities) {
      e.active = false;
      e.grazed = false;
      e.triggered = false;
      e.group.visible = false;
    }
  }

  private acquire(kind: HazardKind): PooledEntity | null {
    return this.entities.find((e) => e.kind === kind && !e.active) ?? null;
  }

  private spawnWave(altitude: number) {
    const progress = Math.min(1, altitude / TARGET_ALTITUDE);
    const count = 1 + (Math.random() < 0.45 + progress * 0.42 ? 1 : 0) + (progress > 0.55 && Math.random() < 0.45 ? 1 : 0);

    // Always reserve a guaranteed safe lane center
    const safeX = (Math.random() - 0.5) * 9.6;
    const safeY = (Math.random() - 0.5) * 5.0;

    for (let i = 0; i < count; i++) {
      let kind: HazardKind;
      if (altitude < 4200) {
        kind = Math.random() < 0.78 ? 'drone' : 'mine';
      } else {
        const r = Math.random();
        kind = r < 0.62 ? 'asteroid' : r < 0.85 ? 'mine' : 'drone';
      }
      const ent = this.acquire(kind);
      if (!ent) continue;

      let x = 0;
      let y = 0;
      for (let attempt = 0; attempt < 5; attempt++) {
        x = (Math.random() - 0.5) * 14.5;
        y = (Math.random() - 0.5) * 7.8;
        if (Math.hypot(x - safeX, y - safeY) > 3.6) break;
      }

      ent.active = true;
      ent.grazed = false;
      ent.triggered = false;
      ent.x = x;
      ent.y = y;
      ent.z = -235 - i * 18;
      ent.vx = kind === 'drone' ? (Math.random() - 0.5) * 2.2 : 0;
      ent.vy = kind === 'drone' ? (Math.random() - 0.5) * 1.1 : 0;
      ent.group.position.set(ent.x, ent.y, ent.z);
      ent.group.visible = true;
    }

    // Occasional storm cloud hazard
    if (Math.random() < 0.16 && altitude > 800 && altitude < 9000) {
      const storm = this.acquire('storm');
      if (storm) {
        storm.active = true;
        storm.grazed = false;
        storm.triggered = false;
        storm.x = (Math.random() > 0.5 ? 1 : -1) * (3.2 + Math.random() * 3.5);
        storm.y = (Math.random() - 0.5) * 4.5;
        storm.z = -260;
        storm.group.position.set(storm.x, storm.y, storm.z);
        storm.group.visible = true;
      }
    }

    // Occasional green Slipstream Boost Ring on outer corridor
    if (Math.random() < 0.34 && altitude < 9100) {
      const ring = this.acquire('ring');
      if (ring) {
        ring.active = true;
        ring.triggered = false;
        ring.grazed = false;
        ring.x = (Math.random() > 0.5 ? 1 : -1) * (4.2 + Math.random() * 2.6);
        ring.y = (Math.random() - 0.5) * 4.2;
        ring.z = -245;
        ring.group.position.set(ring.x, ring.y, ring.z);
        ring.group.visible = true;
      }
    }
  }

  public applyShockwave(playerX: number, playerY: number, radius: number): number {
    let cleared = 0;
    for (const e of this.entities) {
      if (!e.active) continue;
      if (e.kind !== 'drone' && e.kind !== 'asteroid' && e.kind !== 'mine') continue;
      if (e.z > -45 && e.z < 5) {
        const dx = e.x - playerX;
        const dy = e.y - playerY;
        const dist = Math.hypot(dx, dy);
        if (dist < radius) {
          const pushX = dist > 0.1 ? dx / dist : 1;
          const pushY = dist > 0.1 ? dy / dist : 0;
          e.vx += pushX * 26;
          e.vy += pushY * 26;
          e.grazed = true;
          cleared += 1;
        }
      }
    }
    return cleared;
  }

  public update(dt: number, altitude: number, speed: number) {
    // Spawn wave rhythm tightens gently as altitude rises
    if (altitude < 9350) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnWave(altitude);
        const progress = Math.min(1, altitude / TARGET_ALTITUDE);
        this.spawnTimer = 0.92 - progress * 0.34;
      }
    }

    // Spawn 10 golden capsules spaced across the 10 km ascent
    if (this.nextCapsuleIdx < TOTAL_CAPSULES) {
      const capAlt = 650 + this.nextCapsuleIdx * 880;
      if (altitude >= capAlt) {
        const cap = this.acquire('capsule');
        if (cap) {
          cap.active = true;
          cap.triggered = false;
          cap.grazed = false;
          cap.x = (Math.random() - 0.5) * 11.2;
          cap.y = (Math.random() - 0.5) * 5.2;
          cap.z = -240;
          cap.group.position.set(cap.x, cap.y, cap.z);
          cap.group.visible = true;
          this.nextCapsuleIdx += 1;
        }
      }
    }

    // Move finish orbital station into view smoothly
    const distRemaining = TARGET_ALTITUDE - altitude;
    if (distRemaining < 650) {
      if (!this.stationActive) {
        this.stationActive = true;
        this.stationGroup.visible = true;
      }
      this.stationZ = -Math.max(0, distRemaining * 0.36);
      this.stationGroup.position.set(0, 0, this.stationZ);
      this.stationRing.rotation.z += dt * 0.38;
    }

    // Advance all active entities
    for (const e of this.entities) {
      if (!e.active) continue;
      e.z += speed * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.x < -9.5 || e.x > 9.5) e.vx *= -1;
      if (e.y < -5.8 || e.y > 5.8) e.vy *= -1;

      e.group.position.set(e.x, e.y, e.z);
      if (e.spinner) {
        if (e.kind === 'drone') {
          e.spinner.rotation.y += dt * e.rotSpeed;
        } else if (e.kind === 'asteroid' || e.kind === 'mine') {
          e.spinner.rotation.x += dt * e.rotSpeed * 0.65;
          e.spinner.rotation.y += dt * e.rotSpeed;
        } else {
          e.spinner.rotation.z += dt * e.rotSpeed;
        }
      }

      if (e.z > 22) {
        e.active = false;
        e.group.visible = false;
      }
    }
  }
}
