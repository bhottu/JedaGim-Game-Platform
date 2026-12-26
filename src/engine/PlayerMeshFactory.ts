import * as THREE from 'three';
import type { VehicleId } from '../types.ts';
import {
  createBrushedMetalMaps,
  createPlasmaFlameMaterial,
  createSuitFabricMaps,
} from './ProceduralMaterials.ts';

export interface RigAnimInput {
  time: number;
  steerX: number;
  steerY: number;
  speedRatio: number;
  isBoosting: boolean;
  isLobby: boolean;
}

export interface PlayerRig {
  root: THREE.Group;
  visual: THREE.Group;
  accentSpinners: THREE.Object3D[];
  shieldRing: THREE.Mesh;
  shieldMat: THREE.MeshBasicMaterial;
  update: (dt: number, anim: RigAnimInput) => void;
  dispose: () => void;
}

interface AstronautJoints {
  group: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  scarfSegments: THREE.Object3D[];
}

interface FlameHandle {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  gimbal?: THREE.Object3D;
  baseLen: number;
}

function makeLabelTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = fg;
  ctx.font = '800 38px Space Grotesk, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlasmaPlume(
  nozzleRadius: number,
  length: number,
  core: string,
  mid: string,
  outer: string,
): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const geo = new THREE.CylinderGeometry(0.035, nozzleRadius, length, 16, 6, true);
  // Rotate +PI/2 around X so uv.y=0 (radius nozzleRadius) sits at -length/2 and uv.y=1 (tip) at +length/2
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, length * 0.5);
  const mat = createPlasmaFlameMaterial(core, mid, outer);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  return { mesh, mat };
}

function createJetpackTankGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.78),
    new THREE.Vector2(0.18, -0.72),
    new THREE.Vector2(0.24, -0.58),
    new THREE.Vector2(0.25, 0.52),
    new THREE.Vector2(0.21, 0.68),
    new THREE.Vector2(0.11, 0.78),
    new THREE.Vector2(0.001, 0.81),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

function createBellNozzleGeometry(scale = 1): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.11 * scale, 0.14 * scale),
    new THREE.Vector2(0.13 * scale, 0.06 * scale),
    new THREE.Vector2(0.1 * scale, -0.02 * scale),
    new THREE.Vector2(0.18 * scale, -0.18 * scale),
    new THREE.Vector2(0.24 * scale, -0.32 * scale),
    new THREE.Vector2(0.21 * scale, -0.32 * scale),
    new THREE.Vector2(0.13 * scale, -0.16 * scale),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

function createSweptWingGeometry(span: number, rootChord: number, tipChord: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(span * 0.35, -rootChord * 0.12, span, -rootChord * 0.42);
  shape.lineTo(span, -rootChord * 0.42 - tipChord);
  shape.quadraticCurveTo(span * 0.42, -rootChord * 0.88, 0, -rootChord);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.45,
    bevelSize: thickness * 0.35,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  return geo;
}

/**
 * Smooth, fully articulated aerospace astronaut rig with zero boxy primitives.
 * Oriented standing upright along +Y facing -Z (rotate torsoPivot.x = -Math.PI/2 for flight prone pose).
 */
function createArticulatedAstronaut(accentHex: string, visorHex: string): {
  joints: AstronautJoints;
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
} {
  const suitMaps = createSuitFabricMaps();
  const metalMaps = createBrushedMetalMaps();

  const suitMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    map: suitMaps.map,
    bumpMap: suitMaps.bumpMap,
    bumpScale: 0.015,
    roughness: 0.62,
    metalness: 0.08,
  });
  const darkJointMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.52,
    metalness: 0.32,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.34,
    metalness: 0.42,
    emissive: accentHex,
    emissiveIntensity: 0.14,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.012,
    roughnessMap: metalMaps.roughnessMap,
    roughness: 0.35,
    metalness: 0.85,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: visorHex,
    metalness: 0.94,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
  });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const materials: THREE.Material[] = [suitMat, darkJointMat, accentMat, collarMat, visorMat, ledMat, scarfMat];
  const geometries: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const group = new THREE.Group();
  const torsoPivot = new THREE.Group();
  group.add(torsoPivot);

  // Sculpted chest & waist/pelvis
  const chest = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.35, 0.44, 12, 20)), suitMat);
  chest.scale.set(1.08, 1.0, 0.74);
  chest.position.set(0, 0.25, 0);
  torsoPivot.add(chest);

  const pelvis = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.28, 0.16, 10, 16)), darkJointMat);
  pelvis.scale.set(1.12, 1.0, 0.78);
  pelvis.position.set(0, -0.22, 0.02);
  torsoPivot.add(pelvis);

  // Contoured waist harness belt & chest telemetry pack
  const belt = new THREE.Mesh(track(new THREE.TorusGeometry(0.29, 0.055, 10, 22)), accentMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.08, 0.8, 1.0);
  belt.position.set(0, -0.06, 0.01);
  torsoPivot.add(belt);

  const chestPack = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.11, 0.18, 8, 14)), collarMat);
  chestPack.scale.set(1.35, 0.85, 0.52);
  chestPack.position.set(0, 0.28, -0.28);
  torsoPivot.add(chestPack);

  const chestLed = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)), ledMat);
  chestLed.position.set(-0.07, 0.31, -0.34);
  torsoPivot.add(chestLed);
  const chestLed2 = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 8, 8)), accentMat);
  chestLed2.position.set(0.06, 0.31, -0.34);
  torsoPivot.add(chestLed2);

  // Neck ring collar
  const neckRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.045, 10, 24)), collarMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.set(0, 0.64, -0.01);
  torsoPivot.add(neckRing);

  // Head & glossy curved aerospace helmet
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.72, -0.01);
  torsoPivot.add(headPivot);

  const helmet = new THREE.Mesh(track(new THREE.SphereGeometry(0.35, 24, 18)), suitMat);
  helmet.scale.set(0.95, 1.02, 1.08);
  helmet.position.set(0, 0.22, -0.02);
  headPivot.add(helmet);

  const visor = new THREE.Mesh(track(new THREE.SphereGeometry(0.315, 24, 18)), visorMat);
  visor.scale.set(0.92, 0.74, 0.76);
  visor.position.set(0, 0.23, -0.18);
  headPivot.add(visor);

  const chinGuard = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.04, 8, 18, Math.PI)), darkJointMat);
  chinGuard.rotation.x = Math.PI * 0.42;
  chinGuard.rotation.z = Math.PI;
  chinGuard.position.set(0, 0.06, -0.18);
  headPivot.add(chinGuard);

  for (const side of [-1, 1]) {
    const earPod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.1, 0.08, 14)), collarMat);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(side * 0.33, 0.21, -0.02);
    headPivot.add(earPod);

    const earLed = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 8, 8)), ledMat);
    earLed.position.set(side * 0.38, 0.21, -0.02);
    headPivot.add(earLed);
  }

  // Dynamic cloth scarf / ribbon streamer attached to back of neck collar
  const scarfSegments: THREE.Object3D[] = [];
  let scarfParent: THREE.Object3D = torsoPivot;
  for (let i = 0; i < 4; i++) {
    const segPivot = new THREE.Group();
    if (i === 0) {
      segPivot.position.set(0, 0.62, 0.22);
    } else {
      segPivot.position.set(0, 0, 0.24);
    }
    const width = 0.2 - i * 0.028;
    const segGeo = track(new THREE.PlaneGeometry(width, 0.28, 2, 2));
    segGeo.rotateX(Math.PI / 2);
    segGeo.translate(0, 0, 0.12);
    const segMesh = new THREE.Mesh(segGeo, scarfMat);
    segPivot.add(segMesh);
    scarfParent.add(segPivot);
    scarfSegments.push(segPivot);
    scarfParent = segPivot;
  }

  // Helper for articulated arms
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.43, 0.47, 0);
    torsoPivot.add(shoulder);

    const deltoid = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 14, 12)), accentMat);
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.105, 0.3, 10, 14)), suitMat);
    upperArm.position.set(0, -0.22, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.44, 0);
    shoulder.add(elbow);

    const elbowPad = new THREE.Mesh(track(new THREE.SphereGeometry(0.1, 12, 10)), darkJointMat);
    elbow.add(elbowPad);

    const foreArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.088, 0.26, 10, 14)), suitMat);
    foreArm.position.set(0, -0.19, 0);
    elbow.add(foreArm);

    const cuff = new THREE.Mesh(track(new THREE.TorusGeometry(0.082, 0.022, 8, 16)), collarMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.34, 0);
    elbow.add(cuff);

    const glove = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 12, 10)), darkJointMat);
    glove.scale.set(0.95, 1.15, 0.85);
    glove.position.set(0, -0.42, -0.02);
    elbow.add(glove);

    return { shoulder, elbow };
  };

  // Helper for articulated legs
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.19, -0.34, 0.02);
    torsoPivot.add(hip);

    const thigh = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.14, 0.34, 10, 16)), suitMat);
    thigh.position.set(0, -0.24, 0);
    hip.add(thigh);

    const stripe = new THREE.Mesh(track(new THREE.TorusGeometry(0.135, 0.022, 8, 16)), accentMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.set(0, -0.18, 0);
    hip.add(stripe);

    const knee = new THREE.Group();
    knee.position.set(0, -0.5, 0);
    hip.add(knee);

    const kneePad = new THREE.Mesh(track(new THREE.SphereGeometry(0.115, 12, 10)), darkJointMat);
    kneePad.scale.set(1.0, 0.9, 1.12);
    kneePad.position.set(0, 0, -0.03);
    knee.add(kneePad);

    const shin = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.115, 0.32, 10, 14)), suitMat);
    shin.position.set(0, -0.24, 0);
    knee.add(shin);

    // Contoured flight boot
    const boot = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.11, 0.22, 10, 14)), darkJointMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.49, -0.09);
    knee.add(boot);

    const heelThruster = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.08, 0.06, 12)), collarMat);
    heelThruster.position.set(0, -0.56, 0.02);
    knee.add(heelThruster);

    return { hip, knee };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    joints: {
      group,
      torsoPivot,
      headPivot,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
      scarfSegments,
    },
    materials,
    geometries,
  };
}

export function createPlayerRig(vehicleId: VehicleId): PlayerRig {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);

  const accentSpinners: THREE.Object3D[] = [];
  const flames: FlameHandle[] = [];
  const lights: THREE.PointLight[] = [];
  const extraMats: THREE.Material[] = [];
  const extraGeos: THREE.BufferGeometry[] = [];
  const localTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    extraGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMats.push(m);
    return m;
  };

  const metalMaps = createBrushedMetalMaps();
  let astro: AstronautJoints | null = null;
  let crouchSmooth = 0;

  if (vehicleId === 'jetpack-rakitan') {
    const built = createArticulatedAstronaut('#fb923c', '#38bdf8');
    astro = built.joints;
    extraMats.push(...built.materials);
    extraGeos.push(...built.geometries);

    // Prone aerodynamic flight orientation facing -Z
    astro.torsoPivot.rotation.x = -Math.PI * 0.44;
    astro.torsoPivot.position.set(0, 0.02, 0.06);
    visual.add(astro.group);

    // Machined Aerospace Twin-Turbine Jetpack mounted cleanly on back
    const packGroup = new THREE.Group();
    packGroup.position.set(0, -0.02, 0.36); // local +Z on upright torso = astronaut's back!
    astro.torsoPivot.add(packGroup);

    const titaniumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        bumpMap: metalMaps.bumpMap,
        bumpScale: 0.018,
        roughnessMap: metalMaps.roughnessMap,
        roughness: 0.28,
        metalness: 0.88,
      }),
    );
    const housingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.36,
        metalness: 0.68,
      }),
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fb923c',
        roughness: 0.32,
        metalness: 0.35,
        emissive: '#ea580c',
        emissiveIntensity: 0.22,
      }),
    );

    const coreBody = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.28, 0.42, 10, 18)), housingMat);
    coreBody.scale.set(1.25, 1.0, 0.72);
    coreBody.position.set(0, 0.24, 0.02);
    packGroup.add(coreBody);

    const tankGeo = trackGeo(createJetpackTankGeometry());
    const nozzleGeo = trackGeo(createBellNozzleGeometry(1.0));
    const wingGeo = trackGeo(createSweptWingGeometry(0.95, 0.44, 0.16, 0.065));

    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(tankGeo, titaniumMat);
      tank.scale.set(0.86, 0.72, 0.86);
      tank.position.set(side * 0.34, 0.26, 0.12);
      packGroup.add(tank);

      const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.215, 0.026, 8, 20)), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(side * 0.34, 0.46, 0.12);
      packGroup.add(band);

      const band2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.215, 0.026, 8, 20)), trimMat);
      band2.rotation.x = Math.PI / 2;
      band2.position.set(side * 0.34, 0.06, 0.12);
      packGroup.add(band2);

      // Curved braided oxygen / fuel hose arching over shoulder into chest
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.26, 0.62, 0.1),
        new THREE.Vector3(side * 0.28, 0.78, -0.14),
        new THREE.Vector3(side * 0.18, 0.56, -0.46),
        new THREE.Vector3(side * 0.12, 0.34, -0.6),
      ]);
      const hose = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(hoseCurve, 14, 0.028, 8, false)),
        housingMat,
      );
      packGroup.add(hose);

      // Swept airfoil stabilizer wing with nav light
      const wing = new THREE.Mesh(wingGeo, trimMat);
      wing.position.set(side * 0.44, 0.42, 0.1);
      if (side === -1) wing.scale.x = -1;
      wing.rotation.z = side * 0.08;
      wing.rotation.x = Math.PI * 0.5;
      packGroup.add(wing);

      const navLight = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.045, 8, 8)),
        trackMat(new THREE.MeshBasicMaterial({ color: side < 0 ? '#ef4444' : '#4ade80' })),
      );
      navLight.position.set(side * 1.38, 0.14, 0.12);
      packGroup.add(navLight);

      // Gimbaled De Laval bell nozzle pointing downward along -Y (world +Z backward!)
      const gimbal = new THREE.Group();
      gimbal.position.set(side * 0.34, -0.34, 0.12);
      packGroup.add(gimbal);

      const nozzle = new THREE.Mesh(nozzleGeo, housingMat);
      gimbal.add(nozzle);

      // Attach volumetric GLSL plasma plume rotated to emit straight down -Y (world +Z)
      const plume = createPlasmaPlume(0.21, 2.35, '#ffffff', '#38bdf8', '#2563eb');
      plume.mesh.rotation.x = Math.PI / 2;
      plume.mesh.position.set(0, -0.3, 0);
      gimbal.add(plume.mesh);

      flames.push({ mesh: plume.mesh, mat: plume.mat, gimbal, baseLen: 1.0 });
    }

    const thrustLight = new THREE.PointLight('#38bdf8', 3.5, 7.5, 1.8);
    thrustLight.position.set(0, -0.5, 1.55);
    visual.add(thrustLight);
    lights.push(thrustLight);
  } else if (vehicleId === 'hoverboard-ion') {
    // Sleek curved aerodynamic wingboard
    const deckShape = new THREE.Shape();
    deckShape.moveTo(0, -1.62);
    deckShape.quadraticCurveTo(0.76, -1.1, 0.68, 0.4);
    deckShape.quadraticCurveTo(0.62, 1.25, 0.28, 1.48);
    deckShape.lineTo(-0.28, 1.48);
    deckShape.quadraticCurveTo(-0.62, 1.25, -0.68, 0.4);
    deckShape.quadraticCurveTo(-0.76, -1.1, 0, -1.62);

    const deckGeo = trackGeo(
      new THREE.ExtrudeGeometry(deckShape, {
        depth: 0.12,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.055,
        bevelSegments: 4,
        curveSegments: 16,
      }),
    );
    deckGeo.rotateX(Math.PI / 2);
    deckGeo.translate(0, -0.58, 0);

    const deckMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#5b21b6',
        metalness: 0.68,
        roughness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        emissive: '#4c1d95',
        emissiveIntensity: 0.28,
      }),
    );
    const deck = new THREE.Mesh(deckGeo, deckMat);
    visual.add(deck);

    const railMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#22d3ee',
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.8,
      }),
    );

    for (const side of [-1, 1]) {
      const railCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.22, -0.59, -1.35),
        new THREE.Vector3(side * 0.67, -0.59, -0.5),
        new THREE.Vector3(side * 0.69, -0.59, 0.55),
        new THREE.Vector3(side * 0.42, -0.59, 1.38),
      ]);
      const rail = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(railCurve, 20, 0.042, 8, false)),
        railMat,
      );
      visual.add(rail);

      const nozzle = new THREE.Mesh(trackGeo(createBellNozzleGeometry(0.68)), trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.85, roughness: 0.3 })));
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(side * 0.34, -0.64, 1.38);
      visual.add(nozzle);

      const plume = createPlasmaPlume(0.18, 2.55, '#ffffff', '#22d3ee', '#7c3aed');
      plume.mesh.position.set(side * 0.34, -0.64, 1.56);
      visual.add(plume.mesh);
      flames.push({ mesh: plume.mesh, mat: plume.mat, baseLen: 1.0 });
    }

    const ionRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.72, 0.042, 10, 32)),
      trackMat(new THREE.MeshBasicMaterial({ color: '#67e8f9' })),
    );
    ionRing.rotation.x = Math.PI / 2;
    ionRing.position.set(0, -0.78, 0.08);
    visual.add(ionRing);
    accentSpinners.push(ionRing);

    const ionLight = new THREE.PointLight('#22d3ee', 3.6, 8.0, 1.8);
    ionLight.position.set(0, -0.85, 1.2);
    visual.add(ionLight);
    lights.push(ionLight);

    // Athletic articulated sky-surfer standing crouched on board
    const built = createArticulatedAstronaut('#22d3ee', '#a78bfa');
    astro = built.joints;
    extraMats.push(...built.materials);
    extraGeos.push(...built.geometries);
    astro.torsoPivot.position.set(0, 0.36, 0.02);
    astro.torsoPivot.rotation.y = 0.25;
    visual.add(astro.group);
  } else if (vehicleId === 'kapsul-elpiji') {
    // Contoured LatheGeometry pressure-vessel rocket capsule with smooth dome & fins
    const capsuleProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -1.62),
      new THREE.Vector2(0.32, -1.56),
      new THREE.Vector2(0.62, -1.35),
      new THREE.Vector2(0.79, -0.96),
      new THREE.Vector2(0.82, -0.2),
      new THREE.Vector2(0.81, 0.56),
      new THREE.Vector2(0.74, 0.94),
      new THREE.Vector2(0.55, 1.18),
      new THREE.Vector2(0.28, 1.3),
      new THREE.Vector2(0.001, 1.34),
    ];
    const bodyGeo = trackGeo(new THREE.LatheGeometry(capsuleProfile, 32));
    bodyGeo.rotateX(Math.PI / 2);

    const greenMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#16a34a',
        bumpMap: metalMaps.bumpMap,
        bumpScale: 0.015,
        roughness: 0.24,
        metalness: 0.42,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      }),
    );
    const yellowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        roughness: 0.28,
        metalness: 0.35,
        emissive: '#eab308',
        emissiveIntensity: 0.12,
      }),
    );
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1f2937',
        roughness: 0.36,
        metalness: 0.82,
      }),
    );
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#7dd3fc',
        metalness: 0.25,
        roughness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.72,
        envMapIntensity: 1.8,
      }),
    );

    visual.add(new THREE.Mesh(bodyGeo, greenMat));

    const safetyBand = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.815, 0.065, 12, 36)), yellowMat);
    safetyBand.position.set(0, 0, -0.15);
    visual.add(safetyBand);

    const topGuard = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.46, 0.075, 12, 28)), yellowMat);
    topGuard.position.set(0, 0.68, -0.45);
    visual.add(topGuard);

    // Curved glass porthole dome with mini pilot helmet visible inside
    const windowRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.36, 0.07, 12, 28)), steelMat);
    windowRing.position.set(0, 0.28, -1.42);
    visual.add(windowRing);

    const miniHelmet = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.22, 16, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })),
    );
    miniHelmet.position.set(0, 0.26, -1.24);
    visual.add(miniHelmet);

    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.34, 20, 14)), glassMat);
    dome.scale.set(1, 1, 0.62);
    dome.position.set(0, 0.28, -1.42);
    visual.add(dome);

    // 4 smooth swept beveled stabilizer fins
    const finGeo = trackGeo(createSweptWingGeometry(0.68, 0.92, 0.28, 0.08));
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(finGeo, yellowMat);
      fin.position.set(Math.cos(ang) * 0.65, Math.sin(ang) * 0.65, 0.88);
      fin.rotation.z = ang;
      visual.add(fin);
    }

    const gimbal = new THREE.Group();
    gimbal.position.set(0, 0, 1.32);
    visual.add(gimbal);

    const nozzle = new THREE.Mesh(trackGeo(createBellNozzleGeometry(1.75)), steelMat);
    nozzle.rotation.x = Math.PI / 2;
    gimbal.add(nozzle);

    const plume = createPlasmaPlume(0.42, 3.0, '#fff7ed', '#fb923c', '#dc2626');
    plume.mesh.position.set(0, 0, 0.5);
    gimbal.add(plume.mesh);
    flames.push({ mesh: plume.mesh, mat: plume.mat, gimbal, baseLen: 1.0 });

    const light = new THREE.PointLight('#fb923c', 4.2, 8.5, 1.7);
    light.position.set(0, -0.2, 2.1);
    visual.add(light);
    lights.push(light);
  } else {
    // kargo-umkm: sleek contoured orbital delivery shuttle
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.78, -0.58);
    hullShape.quadraticCurveTo(-0.92, 0.0, -0.72, 0.54);
    hullShape.quadraticCurveTo(0, 0.82, 0.72, 0.54);
    hullShape.quadraticCurveTo(0.92, 0.0, 0.78, -0.58);
    hullShape.quadraticCurveTo(0, -0.72, -0.78, -0.58);

    const hullGeo = trackGeo(
      new THREE.ExtrudeGeometry(hullShape, {
        depth: 2.35,
        bevelEnabled: true,
        bevelThickness: 0.3,
        bevelSize: 0.16,
        bevelSegments: 8,
        curveSegments: 32,
      }),
    );
    hullGeo.translate(0, 0, -1.18);

    const orangeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#f97316',
        bumpMap: metalMaps.bumpMap,
        bumpScale: 0.015,
        roughness: 0.26,
        metalness: 0.38,
        clearcoat: 0.75,
      }),
    );
    const slateMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.36,
        metalness: 0.76,
      }),
    );
    const canopyMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        metalness: 0.9,
        roughness: 0.06,
        clearcoat: 1.0,
        envMapIntensity: 1.8,
      }),
    );
    const labelTex = makeLabelTexture('UMKM', '#0b152d', '#38bdf8');
    localTextures.push(labelTex);
    const sideLabelMat = trackMat(new THREE.MeshBasicMaterial({ map: labelTex }));

    visual.add(new THREE.Mesh(hullGeo, orangeMat));

    const canopy = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.62, 22, 16)), canopyMat);
    canopy.scale.set(1.06, 0.56, 1.38);
    canopy.position.set(0, 0.22, -1.25);
    visual.add(canopy);

    const wingGeo = trackGeo(createSweptWingGeometry(1.42, 1.38, 0.42, 0.09));
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.68, 0.64)), sideLabelMat);
      panel.position.set(side * 0.98, 0.02, 0.08);
      panel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      visual.add(panel);

      const wing = new THREE.Mesh(wingGeo, slateMat);
      wing.position.set(side * 0.85, -0.14, 0.88);
      if (side === -1) wing.scale.x = -1;
      wing.rotation.z = side * -0.06;
      visual.add(wing);

      const navLight = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.06, 8, 8)),
        trackMat(new THREE.MeshBasicMaterial({ color: side < 0 ? '#ef4444' : '#4ade80' })),
      );
      navLight.position.set(side * 2.26, -0.22, 0.14);
      visual.add(navLight);

      const gimbal = new THREE.Group();
      gimbal.position.set(side * 0.45, -0.08, 1.34);
      visual.add(gimbal);

      const nozzle = new THREE.Mesh(trackGeo(createBellNozzleGeometry(1.15)), slateMat);
      nozzle.rotation.x = Math.PI / 2;
      gimbal.add(nozzle);

      const plume = createPlasmaPlume(0.28, 2.75, '#ffffff', '#38bdf8', '#f97316');
      plume.mesh.position.set(0, 0, 0.34);
      gimbal.add(plume.mesh);
      flames.push({ mesh: plume.mesh, mat: plume.mat, gimbal, baseLen: 1.0 });
    }

    const dishGroup = new THREE.Group();
    dishGroup.position.set(0, 0.9, -0.12);
    dishGroup.add(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.075, 0.32, 10)), slateMat));
    const dish = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.42, 0.22, 16, 1, true)), canopyMat);
    dish.rotation.x = Math.PI / 2;
    dish.position.set(0, 0.26, 0);
    dishGroup.add(dish);
    visual.add(dishGroup);
    accentSpinners.push(dishGroup);

    const light = new THREE.PointLight('#38bdf8', 3.8, 8.5, 1.8);
    light.position.set(0, -0.15, 2.2);
    visual.add(light);
    lights.push(light);
  }

  // Shockwave / action-skill ring shared by all rigs
  const shieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const shieldRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.2, 1.58, 36)), shieldMat);
  shieldRing.visible = false;
  root.add(shieldRing);

  const update = (dt: number, anim: RigAnimInput) => {
    const t = anim.time;
    const damp = 1 - Math.exp(-10.5 * dt);
    const boostTarget = anim.isBoosting ? 1 : 0;
    crouchSmooth += (boostTarget - crouchSmooth) * (1 - Math.exp(-8.5 * dt));

    // Animate plasma shaders & dynamic nozzle flicker light
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const inten = anim.isLobby ? 0.42 + Math.sin(t * 5.0 + i) * 0.08 : 0.48 + anim.speedRatio * 0.92;
      f.mat.uniforms.uTime.value = t + i * 0.37;
      f.mat.uniforms.uIntensity.value = inten;
      const lenScale = (anim.isLobby ? 0.62 : 0.72 + anim.speedRatio * 0.95) * (0.94 + Math.sin(t * 36 + i) * 0.06);
      f.mesh.scale.set(0.92 + anim.speedRatio * 0.28, 0.92 + anim.speedRatio * 0.28, lenScale * f.baseLen);

      if (f.gimbal) {
        const gX = anim.steerY * 0.18;
        const gZ = vehicleId === 'jetpack-rakitan' ? anim.steerX * 0.22 : 0;
        const gY = vehicleId !== 'jetpack-rakitan' ? -anim.steerX * 0.2 : 0;
        f.gimbal.rotation.x += (gX - f.gimbal.rotation.x) * damp;
        f.gimbal.rotation.y += (gY - f.gimbal.rotation.y) * damp;
        f.gimbal.rotation.z += (gZ - f.gimbal.rotation.z) * damp;
      }
    }

    for (let i = 0; i < lights.length; i++) {
      const flicker = 0.88 + Math.sin(t * 34 + i * 2.1) * 0.12;
      lights[i].intensity = (anim.isLobby ? 2.8 : 2.6 + anim.speedRatio * 4.5) * flicker;
    }

    // Articulated human kinematics for Jetpack & Hoverboard astronauts
    if (astro && vehicleId === 'jetpack-rakitan') {
      const breath = Math.sin(t * 2.4) * 0.035;
      if (anim.isLobby) {
        astro.torsoPivot.rotation.x = -Math.PI * 0.22 + breath;
        astro.torsoPivot.rotation.y = Math.sin(t * 0.7) * 0.12;
        astro.headPivot.rotation.y = Math.sin(t * 0.9) * 0.28;
        astro.headPivot.rotation.x = 0.36 + Math.sin(t * 1.1) * 0.08;

        astro.leftShoulder.rotation.set(0.28 + breath, 0.12, -0.34 - Math.sin(t * 1.8) * 0.06);
        astro.rightShoulder.rotation.set(0.28 - breath, -0.12, 0.34 + Math.sin(t * 1.8) * 0.06);
        astro.leftElbow.rotation.set(-0.42, 0, 0);
        astro.rightElbow.rotation.set(-0.42, 0, 0);

        astro.leftHip.rotation.set(0.26 + Math.sin(t * 1.9) * 0.08, 0, -0.06);
        astro.leftKnee.rotation.set(0.38, 0, 0);
        astro.rightHip.rotation.set(0.14 - Math.sin(t * 1.9) * 0.08, 0, 0.06);
        astro.rightKnee.rotation.set(0.22, 0, 0);
      } else {
        // Sleek horizontal flight posture that reacts vividly to steering & boost tuck
        const targetTorsoX = -Math.PI * 0.45 - crouchSmooth * 0.12 + anim.steerY * 0.14;
        astro.torsoPivot.rotation.x += (targetTorsoX - astro.torsoPivot.rotation.x) * damp;
        astro.torsoPivot.rotation.y += (-anim.steerX * 0.18 - astro.torsoPivot.rotation.y) * damp;

        // Head looks slightly ahead into the turn
        astro.headPivot.rotation.x += (0.98 + crouchSmooth * 0.18 - anim.steerY * 0.2 - astro.headPivot.rotation.x) * damp;
        astro.headPivot.rotation.y += (-anim.steerX * 0.42 - astro.headPivot.rotation.y) * damp;

        // Arms flare to balance banks and tuck tight behind during boost
        const armTuck = crouchSmooth * 0.55;
        astro.leftShoulder.rotation.x += (0.15 - armTuck * 0.35 + Math.sin(t * 10) * 0.03 - astro.leftShoulder.rotation.x) * damp;
        astro.rightShoulder.rotation.x += (0.15 - armTuck * 0.35 - Math.sin(t * 10) * 0.03 - astro.rightShoulder.rotation.x) * damp;
        astro.leftShoulder.rotation.z += (-0.52 + armTuck * 0.32 - anim.steerX * 0.28 - astro.leftShoulder.rotation.z) * damp;
        astro.rightShoulder.rotation.z += (0.52 - armTuck * 0.32 - anim.steerX * 0.28 - astro.rightShoulder.rotation.z) * damp;
        astro.leftElbow.rotation.x += (-0.38 - astro.leftElbow.rotation.x) * damp;
        astro.rightElbow.rotation.x += (-0.38 - astro.rightElbow.rotation.x) * damp;

        // Legs flutter subtly with airflow drag
        const legWave = Math.sin(t * (6.5 + anim.speedRatio * 10.0)) * (0.04 + anim.speedRatio * 0.07);
        astro.leftHip.rotation.x += (0.08 + legWave - crouchSmooth * 0.12 - astro.leftHip.rotation.x) * damp;
        astro.rightHip.rotation.x += (0.08 - legWave - crouchSmooth * 0.12 - astro.rightHip.rotation.x) * damp;
        astro.leftKnee.rotation.x += (0.24 - crouchSmooth * 0.16 + Math.abs(anim.steerX) * 0.12 - astro.leftKnee.rotation.x) * damp;
        astro.rightKnee.rotation.x += (0.22 - crouchSmooth * 0.16 + Math.abs(anim.steerX) * 0.12 - astro.rightKnee.rotation.x) * damp;
      }
    } else if (astro && vehicleId === 'hoverboard-ion') {
      const waveFreq = anim.isLobby ? 2.2 : 8.5 + anim.speedRatio * 8.0;
      const sway = Math.sin(t * waveFreq) * (anim.isLobby ? 0.05 : 0.09);

      // Athletic sky-surfer stance crouching lower during high speed & Boost
      astro.torsoPivot.position.y += (0.36 - crouchSmooth * 0.18 - astro.torsoPivot.position.y) * damp;
      astro.torsoPivot.rotation.x += (-0.18 - crouchSmooth * 0.36 - anim.steerY * 0.16 - astro.torsoPivot.rotation.x) * damp;
      astro.torsoPivot.rotation.y += (0.28 - anim.steerX * 0.28 - astro.torsoPivot.rotation.y) * damp;

      astro.headPivot.rotation.x += (0.14 + crouchSmooth * 0.28 - astro.headPivot.rotation.x) * damp;
      astro.headPivot.rotation.y += (-0.22 - anim.steerX * 0.36 - astro.headPivot.rotation.y) * damp;

      // Outstretched balancing arms
      astro.leftShoulder.rotation.set(0.18 + sway, 0, -0.95 + crouchSmooth * 0.35 - anim.steerX * 0.25);
      astro.rightShoulder.rotation.set(-0.12 - sway, 0, 0.95 - crouchSmooth * 0.35 - anim.steerX * 0.25);
      astro.leftElbow.rotation.set(-0.45, 0, 0);
      astro.rightElbow.rotation.set(-0.35, 0, 0);

      // Deep knee shock-absorption bends
      astro.leftHip.rotation.set(-0.32 - crouchSmooth * 0.38, 0.1, -0.18);
      astro.leftKnee.rotation.set(0.62 + crouchSmooth * 0.55, 0, 0);
      astro.rightHip.rotation.set(-0.14 - crouchSmooth * 0.32, -0.12, 0.16);
      astro.rightKnee.rotation.set(0.46 + crouchSmooth * 0.52, 0, 0);
    }

    // Ripple cloth scarf streamer naturally trailing behind the jetpack/shoulders
    if (astro) {
      const windFreq = anim.isLobby ? 5.2 : 12.0 + anim.speedRatio * 14.0;
      const windAmp = anim.isLobby ? 0.14 : 0.2 + anim.speedRatio * 0.18;
      for (let i = 0; i < astro.scarfSegments.length; i++) {
        const seg = astro.scarfSegments[i];
        const basePitch = i === 0 ? (vehicleId === 'jetpack-rakitan' ? 0.85 : 0.25) : 0;
        seg.rotation.x = basePitch + Math.sin(t * windFreq - i * 0.9) * windAmp;
        seg.rotation.y = Math.cos(t * (windFreq * 0.7) - i * 0.7) * windAmp * 0.45 - anim.steerX * 0.18;
      }
    }
  };

  const dispose = () => {
    for (const g of extraGeos) g.dispose();
    for (const m of extraMats) m.dispose();
    for (const tex of localTextures) tex.dispose();
  };

  return {
    root,
    visual,
    accentSpinners,
    shieldRing,
    shieldMat,
    update,
    dispose,
  };
}
