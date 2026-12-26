import * as THREE from 'three';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

interface SpeedLine {
  x: number;
  y: number;
  z: number;
  speedMul: number;
  len: number;
}

export class ParticleSystem {
  private readonly sparks: SparkParticle[] = [];
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkColor = new THREE.Color();
  private sparkCursor = 0;

  private readonly lines: SpeedLine[] = [];
  private readonly lineMesh: THREE.InstancedMesh;
  private readonly lineMat: THREE.MeshBasicMaterial;

  private readonly dummy = new THREE.Object3D();
  private trailAccum = 0;

  constructor(scene: THREE.Scene) {
    // 1. Pooled Soft Glowing Plasma Sparks & Thruster Trail (smooth spheres, no sharp shards)
    const maxSparks = 180;
    const sparkGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, maxSparks);
    this.sparkMesh.frustumCulled = false;

    for (let i = 0; i < maxSparks; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
      });
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparkMesh.setColorAt(i, this.sparkColor.set('#38bdf8'));
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    scene.add(this.sparkMesh);

    // 2. Peripheral 3D Speed Lines
    const lineCount = 72;
    const lineGeo = new THREE.BoxGeometry(0.055, 0.055, 1.0);
    this.lineMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.lineMesh = new THREE.InstancedMesh(lineGeo, this.lineMat, lineCount);
    this.lineMesh.frustumCulled = false;

    for (let i = 0; i < lineCount; i++) {
      const angle = (i / lineCount) * Math.PI * 2 + Math.random() * 0.25;
      const radius = 9.5 + Math.random() * 11.5;
      const l: SpeedLine = {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius * 0.68,
        z: -Math.random() * 190 + 15,
        speedMul: 0.95 + Math.random() * 0.65,
        len: 4 + Math.random() * 11,
      };
      this.lines.push(l);
      this.dummy.position.set(l.x, l.y, l.z);
      this.dummy.scale.set(1, 1, l.len);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.lineMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.lineMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.lineMesh);
  }

  public spawnBurst(x: number, y: number, z: number, colorHex: string, count = 18, speed = 10) {
    this.sparkColor.set(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;

      const ang = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.5) * Math.PI;
      const mag = (0.35 + Math.random() * 0.75) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(ang) * Math.cos(elev) * mag;
      p.vy = Math.sin(elev) * mag;
      p.vz = Math.sin(ang) * Math.cos(elev) * mag + 8;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.34;
      p.size = 0.7 + Math.random() * 1.1;
      this.sparkMesh.setColorAt(this.sparkCursor === 0 ? this.sparks.length - 1 : this.sparkCursor - 1, this.sparkColor);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number, playerX: number, playerY: number, forwardSpeed: number, boostRatio: number, emitTrail: boolean) {
    if (emitTrail) {
      this.trailAccum += dt * (28 + boostRatio * 46);
      while (this.trailAccum >= 1) {
        this.trailAccum -= 1;
        const idx = this.sparkCursor;
        this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
        const p = this.sparks[idx];
        p.active = true;
        p.x = playerX + (Math.random() - 0.5) * 0.65;
        p.y = playerY + (Math.random() - 0.5) * 0.4;
        p.z = 1.25;
        p.vx = (Math.random() - 0.5) * 1.6;
        p.vy = (Math.random() - 0.5) * 1.6;
        p.vz = 18 + forwardSpeed * 0.16;
        p.life = 0;
        p.maxLife = 0.22 + Math.random() * 0.14;
        p.size = 0.55 + boostRatio * 0.75;
        this.sparkColor.set(boostRatio > 0.3 ? '#fbbf24' : '#38bdf8');
        this.sparkMesh.setColorAt(idx, this.sparkColor);
      }
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    let anySparkUpdated = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      anySparkUpdated = true;
      p.life += dt;
      // Fade/retire sparks before they rush close enough to clip behind camera/HUD
      if (p.life >= p.maxLife || p.z > 7.8) {
        p.active = false;
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0.001);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const rem = 1 - p.life / p.maxLife;
        const camFade = p.z > 4.2 ? Math.max(0, (7.8 - p.z) / 3.6) : 1;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(p.size * rem * camFade * 0.85);
        this.dummy.rotation.set(0, 0, 0);
      }
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anySparkUpdated) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // Update speed lines
    const lineOpacity = emitTrail ? Math.min(0.65, 0.09 + boostRatio * 0.48) : 0.05;
    this.lineMat.opacity = lineOpacity;
    const stretch = 1 + boostRatio * 1.45;
    const lineSpeed = Math.max(25, forwardSpeed * 1.35);

    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i];
      l.z += lineSpeed * l.speedMul * dt;
      if (l.z > 22) {
        l.z = -180 - Math.random() * 40;
      }
      this.dummy.position.set(l.x, l.y, l.z);
      this.dummy.scale.set(1, 1, l.len * stretch);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.lineMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.lineMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.lineMesh.geometry.dispose();
    this.lineMat.dispose();
  }
}
