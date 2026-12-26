import * as THREE from 'three';
import type { UmkmAd } from '../types.ts';
import { FALLBACK_UMKM_ADS } from '../config/defaults.ts';
import { ZONES } from '../config/zones.ts';
import {
  createGateHeaderTexture,
  disposeUmkmTextures,
  getUmkmBannerTexture,
} from './UmkmTextureFactory.ts';
import { createBrushedMetalMaps, createSolarPanelTexture } from './ProceduralMaterials.ts';

interface BillboardEntity {
  group: THREE.Group;
  screenMat: THREE.MeshBasicMaterial;
  beaconMat: THREE.MeshBasicMaterial;
  ad: UmkmAd | null;
  kind: 'zeppelin' | 'satellite';
  active: boolean;
  z: number;
  x: number;
  y: number;
  seen: boolean;
  side: number;
}

interface GateEntity {
  group: THREE.Group;
  adMat: THREE.MeshBasicMaterial;
  zoneIdx: number;
  spawned: boolean;
  active: boolean;
  z: number;
  ad: UmkmAd | null;
  seen: boolean;
}

interface SupplyPodEntity {
  group: THREE.Group;
  ad: UmkmAd | null;
  active: boolean;
  collected: boolean;
  x: number;
  y: number;
  z: number;
  labelMat: THREE.MeshBasicMaterial;
}

export class UmkmWorldManager {
  private ads: UmkmAd[] = [...FALLBACK_UMKM_ADS];
  private adCursor = 0;

  private readonly billboards: BillboardEntity[] = [];
  private readonly gates: GateEntity[] = [];
  private readonly pods: SupplyPodEntity[] = [];

  private nextBillboardAlt = 380;
  private nextPodAlt = 1150;
  private nextSide = 1;

  private readonly encounteredMap = new Map<string, UmkmAd>();
  private readonly pendingImpressions = new Set<string>();

  constructor(scene: THREE.Scene) {
    const metalMaps = createBrushedMetalMaps();
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.015,
      metalness: 0.78,
      roughness: 0.26,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: '#dbeafe',
      map: createSolarPanelTexture(),
      metalness: 0.7,
      roughness: 0.22,
      emissive: '#0c4a6e',
      emissiveIntensity: 0.35,
    });
    const blimpMat = new THREE.MeshPhysicalMaterial({
      color: '#f1f5f9',
      metalness: 0.24,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.38,
    });

    // 4 pooled side billboards (2 zeppelin-style, 2 satellite-style)
    for (let i = 0; i < 4; i++) {
      const kind: 'zeppelin' | 'satellite' = i < 2 ? 'zeppelin' : 'satellite';
      const group = new THREE.Group();
      group.visible = false;

      const screenMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        fog: false,
      });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 4.4), screenMat);
      screen.position.set(0, 0, 0.26);
      group.add(screen);

      const back = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.8, 0.42), frameMat);
      group.add(back);

      const beaconMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', fog: false });
      for (const sx of [-4.5, 4.5]) {
        for (const sy of [-2.3, 2.3]) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), beaconMat);
          bulb.position.set(sx, sy, 0.28);
          group.add(bulb);
        }
      }

      if (kind === 'zeppelin') {
        const hull = new THREE.Mesh(new THREE.SphereGeometry(2.6, 28, 20), blimpMat);
        hull.scale.set(2.35, 0.92, 0.92);
        hull.position.set(0, 4.15, -0.6);
        group.add(hull);
        const tailFin = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.9, 4), frameMat);
        tailFin.rotation.z = Math.PI / 2;
        tailFin.position.set(5.6, 4.15, -0.6);
        group.add(tailFin);
        const gondola = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 2.0, 8, 14), frameMat);
        gondola.rotation.z = Math.PI / 2;
        gondola.position.set(0, 2.55, -0.2);
        group.add(gondola);
      } else {
        // Orbit satellite with twin solar wings & dish
        for (const sx of [-6.9, 6.9]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.85, 0.14), solarMat);
          wing.position.set(sx, 0, -0.1);
          group.add(wing);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.18), frameMat);
          arm.position.set(sx * 0.72, 0, -0.1);
          group.add(arm);
        }
        const dish = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.75, 12), frameMat);
        dish.rotation.x = Math.PI / 2;
        dish.position.set(0, 3.05, 0);
        group.add(dish);
      }

      scene.add(group);
      this.billboards.push({
        group,
        screenMat,
        beaconMat,
        ad: null,
        kind,
        active: false,
        z: 999,
        x: 0,
        y: 0,
        seen: false,
        side: 1,
      });
    }

    // 3 zone transition overhead checkpoint gates (2,500m, 5,000m, 7,500m)
    for (let i = 1; i < ZONES.length; i++) {
      const zone = ZONES[i];
      const group = new THREE.Group();
      group.visible = false;

      const pylonMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        metalness: 0.75,
        roughness: 0.25,
      });
      const glowMat = new THREE.MeshBasicMaterial({ color: zone.color, fog: false });

      for (const sx of [-11.5, 11.5]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 14, 1.15), pylonMat);
        pylon.position.set(sx, 0, 0);
        group.add(pylon);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 12.6, 0.28), glowMat);
        strip.position.set(sx * 0.94, 0, 0.56);
        group.add(strip);
      }

      const headerTex = createGateHeaderTexture(`MEMASUKI ${zone.name}`, zone.color);
      const header = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 3.35),
        new THREE.MeshBasicMaterial({ map: headerTex, fog: false }),
      );
      header.position.set(0, 7.6, 0.2);
      group.add(header);

      const adMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
      const adBoard = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.8), adMat);
      adBoard.position.set(0, -8.3, 0.25);
      group.add(adBoard);
      const adFrame = new THREE.Mesh(new THREE.BoxGeometry(10.0, 5.2, 0.4), pylonMat);
      adFrame.position.set(0, -8.3, 0);
      group.add(adFrame);

      scene.add(group);
      this.gates.push({
        group,
        adMat,
        zoneIdx: i,
        spawned: false,
        active: false,
        z: 999,
        ad: null,
        seen: false,
      });
    }

    // 2 pooled UMKM Supply Pods (interactive bonus)
    const podBodyMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      metalness: 0.45,
      roughness: 0.25,
      emissive: '#059669',
      emissiveIntensity: 0.5,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), podBodyMat);
      group.add(crate);

      const labelMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
      const faceFront = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.72), labelMat);
      faceFront.position.set(0, 0, 0.77);
      group.add(faceFront);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 8, 24), ringMat);
      group.add(halo);

      scene.add(group);
      this.pods.push({
        group,
        ad: null,
        active: false,
        collected: false,
        x: 0,
        y: 0,
        z: 999,
        labelMat,
      });
    }
  }

  public setAds(newAds: UmkmAd[]) {
    if (newAds.length === 0) return;
    this.ads = newAds;
    this.adCursor = 0;
  }

  private nextAd(): UmkmAd {
    const ad = this.ads[this.adCursor % this.ads.length];
    this.adCursor += 1;
    return ad;
  }

  public resetRun() {
    this.nextBillboardAlt = 360;
    this.nextPodAlt = 1100;
    this.nextSide = 1;
    this.encounteredMap.clear();
    this.pendingImpressions.clear();

    for (const b of this.billboards) {
      b.active = false;
      b.seen = false;
      b.group.visible = false;
    }
    for (const g of this.gates) {
      g.spawned = false;
      g.active = false;
      g.seen = false;
      g.group.visible = false;
    }
    for (const p of this.pods) {
      p.active = false;
      p.collected = false;
      p.group.visible = false;
    }
  }

  public getEncounteredAds(): UmkmAd[] {
    return Array.from(this.encounteredMap.values());
  }

  public flushImpressions(): string[] {
    const ids = Array.from(this.pendingImpressions);
    this.pendingImpressions.clear();
    return ids;
  }

  public update(
    dt: number,
    altitude: number,
    speed: number,
    playerX: number,
    playerY: number,
    onSupplyPickup: (ad: UmkmAd) => void,
  ) {
    // 1. Spawn alternating zeppelin / satellite billboards
    if (altitude >= this.nextBillboardAlt && altitude < 9100) {
      const desiredKind: 'zeppelin' | 'satellite' = altitude < 4800 ? 'zeppelin' : 'satellite';
      const slot = this.billboards.find((b) => !b.active && b.kind === desiredKind);
      if (slot) {
        const ad = this.nextAd();
        slot.ad = ad;
        slot.active = true;
        slot.seen = false;
        slot.side = this.nextSide;
        this.nextSide *= -1;
        slot.x = slot.side * (desiredKind === 'zeppelin' ? 11.4 : 11.8);
        slot.y = (Math.random() - 0.5) * 3.8 + 0.8;
        slot.z = -245;
        slot.screenMat.map = getUmkmBannerTexture(ad);
        slot.screenMat.needsUpdate = true;
        slot.beaconMat.color.set(ad.accentColor);
        slot.group.position.set(slot.x, slot.y, slot.z);
        slot.group.rotation.y = slot.side * -0.22;
        slot.group.visible = true;
      }
      this.nextBillboardAlt += 760;
    }

    // 2. Spawn zone checkpoint gates
    for (const g of this.gates) {
      const targetAlt = ZONES[g.zoneIdx].minAlt;
      if (!g.spawned && altitude >= targetAlt - 240) {
        g.spawned = true;
        g.active = true;
        g.seen = false;
        const ad = this.nextAd();
        g.ad = ad;
        g.adMat.map = getUmkmBannerTexture(ad);
        g.adMat.needsUpdate = true;
        g.z = -240;
        g.group.position.set(0, 0, g.z);
        g.group.visible = true;
      }
    }

    // 3. Spawn interactive UMKM supply pod occasionally
    if (altitude >= this.nextPodAlt && altitude < 9000) {
      const pod = this.pods.find((p) => !p.active);
      if (pod) {
        const ad = this.nextAd();
        pod.ad = ad;
        pod.active = true;
        pod.collected = false;
        pod.x = (Math.random() - 0.5) * 9.5;
        pod.y = (Math.random() - 0.5) * 4.5;
        pod.z = -235;
        pod.labelMat.map = getUmkmBannerTexture(ad);
        pod.labelMat.needsUpdate = true;
        pod.group.position.set(pod.x, pod.y, pod.z);
        pod.group.visible = true;
      }
      this.nextPodAlt += 2050 + Math.random() * 500;
    }

    // Move billboards & mark impressions once player passes them
    const bobTime = performance.now() * 0.001;
    for (const b of this.billboards) {
      if (!b.active) continue;
      b.z += speed * dt;
      b.group.position.set(b.x, b.y + Math.sin(bobTime * 1.4 + b.side) * 0.35, b.z);
      if (!b.seen && b.z > -18 && b.ad) {
        b.seen = true;
        this.encounteredMap.set(b.ad.id, b.ad);
        this.pendingImpressions.add(b.ad.id);
      }
      if (b.z > 28) {
        b.active = false;
        b.group.visible = false;
      }
    }

    // Move zone gates
    for (const g of this.gates) {
      if (!g.active) continue;
      g.z += speed * dt;
      g.group.position.z = g.z;
      if (!g.seen && g.z > -20 && g.ad) {
        g.seen = true;
        this.encounteredMap.set(g.ad.id, g.ad);
        this.pendingImpressions.add(g.ad.id);
      }
      if (g.z > 30) {
        g.active = false;
        g.group.visible = false;
      }
    }

    // Move supply pods & check pickup collision
    for (const p of this.pods) {
      if (!p.active) continue;
      p.z += speed * dt;
      p.group.position.set(p.x, p.y + Math.sin(bobTime * 3) * 0.25, p.z);
      p.group.rotation.y += dt * 1.8;

      if (!p.collected && Math.abs(p.z) < 2.2) {
        const dx = p.x - playerX;
        const dy = p.y - playerY;
        if (dx * dx + dy * dy < 5.8) {
          p.collected = true;
          p.active = false;
          p.group.visible = false;
          if (p.ad) {
            this.encounteredMap.set(p.ad.id, p.ad);
            this.pendingImpressions.add(p.ad.id);
            onSupplyPickup(p.ad);
          }
          continue;
        }
      }

      if (p.z > 24) {
        p.active = false;
        p.group.visible = false;
      }
    }
  }

  public dispose() {
    disposeUmkmTextures();
  }
}
