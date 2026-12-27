import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import { getTerrainHeight, WORLD_RADIUS, type CircleCollider } from './terrain';

export interface HumanoidRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  cloak: THREE.Mesh;
  sword: THREE.Group;
  shieldSphere: THREE.Mesh;
  head: THREE.Group;
}

export interface HumanoidOptions {
  primaryColor: string;
  cloakColor: string;
  accentColor: string;
  isPlayer?: boolean;
  isFremen?: boolean;
  isHeavy?: boolean;
  hasHelmet?: boolean;
  isBaron?: boolean;
  gender?: 'male' | 'female';
  skinTone?: string;
  hairColor?: string;
  eyeColor?: string;
  hasBeard?: boolean;
  longHair?: boolean;
  headscarf?: boolean;
  bald?: boolean;
  textures: ProceduralTextureSet;
  scale?: number;
}

function makeSculptedLimb(points: [number, number][], radialSegs = 14): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

export function createHumanoidRig(opts: HumanoidOptions): HumanoidRig {
  const root = new THREE.Group();
  const isFemale = opts.gender === 'female';
  const s = (opts.scale ?? 1) * (isFemale ? 0.94 : 1.0);
  root.scale.setScalar(s);

  // Soft contact shadow directly under actor
  const shadowGeo = new THREE.PlaneGeometry(2.0, 2.0);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: opts.textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const suitMat = new THREE.MeshStandardMaterial({
    color: opts.primaryColor,
    map: opts.textures.fabricColor,
    bumpMap: opts.textures.clothBump,
    bumpScale: 0.032,
    roughness: 0.78,
    metalness: 0.12,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.primaryColor).multiplyScalar(0.68),
    bumpMap: opts.textures.skinBump,
    bumpScale: 0.018,
    roughness: 0.52,
    metalness: 0.24,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: opts.primaryColor,
    bumpMap: opts.textures.metalBump,
    bumpScale: 0.025,
    roughness: opts.hasHelmet ? 0.3 : 0.44,
    metalness: opts.hasHelmet ? 0.74 : 0.38,
  });

  const cloakMat = new THREE.MeshStandardMaterial({
    color: opts.cloakColor,
    bumpMap: opts.textures.clothBump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.accentColor,
    roughness: 0.26,
    metalness: 0.84,
  });

  const skinColor = opts.skinTone ?? (opts.isBaron ? '#d4beb0' : '#c99b76');
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    bumpMap: opts.textures.skinBump,
    bumpScale: 0.014,
    roughness: 0.54,
    metalness: 0.02,
    sheen: 0.28,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#ffd8c2'),
  });

  const lipMat = new THREE.MeshPhysicalMaterial({
    color: isFemale ? '#9e544c' : '#8f5b4e',
    roughness: 0.38,
    metalness: 0.03,
    clearcoat: 0.18,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor ?? '#261b14',
    bumpMap: opts.textures.clothBump,
    bumpScale: 0.025,
    roughness: 0.78,
    metalness: 0.08,
  });

  // === ANATOMICALLY SCULPTED LEGS (hip height y = 0.96) ===
  const thighGeo = makeSculptedLimb(
    isFemale
      ? [[0.088, -0.46], [0.102, -0.34], [0.128, -0.18], [0.142, -0.06], [0.132, 0.04]]
      : [[0.095, -0.46], [0.116, -0.32], [0.138, -0.16], [0.146, -0.04], [0.134, 0.05]],
    14,
  );
  const calfGeo = makeSculptedLimb(
    isFemale
      ? [[0.062, -0.44], [0.068, -0.34], [0.096, -0.18], [0.092, -0.08], [0.082, 0.02]]
      : [[0.072, -0.44], [0.08, -0.33], [0.108, -0.18], [0.104, -0.07], [0.09, 0.02]],
    14,
  );

  const makeLeg = (xOffset: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.96, 0);

    const thigh = new THREE.Mesh(thighGeo, suitMat);
    thigh.scale.z = 1.06;
    thigh.castShadow = true;
    leg.add(thigh);

    // Sculpted knee pad
    const knee = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.084 : 0.092, 10, 8), leatherMat);
    knee.position.set(0, -0.45, 0.03);
    knee.scale.set(0.95, 1.05, 0.85);
    leg.add(knee);

    // Calf / armored greave
    const shin = new THREE.Mesh(calfGeo, suitMat);
    shin.position.y = -0.44;
    shin.castShadow = true;
    leg.add(shin);

    // Leather boot shaft with folded cuff
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(isFemale ? 0.078 : 0.088, isFemale ? 0.068 : 0.078, 0.24, 12), leatherMat);
    bootShaft.position.set(0, -0.76, 0.0);
    bootShaft.castShadow = true;
    leg.add(bootShaft);

    const bootCuff = new THREE.Mesh(new THREE.TorusGeometry(isFemale ? 0.082 : 0.092, 0.015, 6, 14), accentMat);
    bootCuff.rotation.x = Math.PI / 2;
    bootCuff.position.set(0, -0.64, 0.0);
    leg.add(bootCuff);

    // Rounded desert boot foot & sole
    const foot = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.082 : 0.094, 12, 8), leatherMat);
    foot.scale.set(0.95, 0.65, 1.72);
    foot.position.set(0, -0.89, 0.075);
    foot.castShadow = true;
    leg.add(foot);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(isFemale ? 0.145 : 0.165, 0.035, 0.29), new THREE.MeshStandardMaterial({ color: '#1a1512', roughness: 0.95 }));
    sole.position.set(0, -0.945, 0.07);
    leg.add(sole);

    return leg;
  };

  const hipOffset = isFemale ? 0.145 : opts.isBaron ? 0.24 : 0.14;
  const leftLeg = makeLeg(-hipOffset);
  const rightLeg = makeLeg(hipOffset);
  bodyPivot.add(leftLeg, rightLeg);

  // === SCULPTED ANATOMICAL TORSO (distinct male & female silhouettes) ===
  const shoulderHalfWidth = opts.isBaron ? 0.48 : opts.isHeavy ? 0.34 : isFemale ? 0.245 : 0.295;
  const torsoProfile: [number, number][] = opts.isBaron
    ? [[0.34, 0.0], [0.46, 0.18], [0.54, 0.4], [0.52, 0.6], [0.42, 0.78], [0.22, 0.88]]
    : isFemale
      ? [[0.195, 0.0], [0.248, 0.12], [0.185, 0.28], [0.212, 0.42], [0.242, 0.56], [0.23, 0.7], [0.115, 0.78]]
      : [[0.21, 0.0], [0.23, 0.16], [0.228, 0.3], [0.268, 0.48], [0.292, 0.64], [0.258, 0.74], [0.132, 0.81]];

  const torsoGeo = makeSculptedLimb(torsoProfile, 18);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 0.92;
  torso.scale.set(1.04, 1.0, opts.isBaron ? 0.92 : isFemale ? 0.74 : 0.72);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Natural sculpted chest contour for female characters / armored chestplate for men
  if (isFemale && !opts.hasHelmet) {
    const bustMat = suitMat;
    const bustL = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), bustMat);
    bustL.position.set(-0.088, 1.44, 0.118);
    bustL.scale.set(1.0, 0.92, 0.88);
    const bustR = bustL.clone();
    bustR.position.x = 0.088;
    bodyPivot.add(bustL, bustR);
  } else {
    const pecPlate = new THREE.Mesh(new THREE.BoxGeometry(shoulderHalfWidth * 1.38, 0.26, 0.14), armorMat);
    pecPlate.position.set(0, 1.46, opts.isBaron ? 0.45 : 0.155);
    pecPlate.rotation.x = -0.08;
    pecPlate.castShadow = true;
    bodyPivot.add(pecPlate);
  }

  // Stillsuit collar & crossed chest harness straps
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(isFemale ? 0.105 : 0.125, isFemale ? 0.135 : 0.155, 0.11, 16), leatherMat);
  collar.position.set(0, 1.71, 0);
  bodyPivot.add(collar);

  [-1, 1].forEach((side) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.03), leatherMat);
    strap.position.set(side * 0.11, 1.42, opts.isBaron ? 0.48 : isFemale ? 0.198 : 0.22);
    strap.rotation.z = side * 0.24;
    bodyPivot.add(strap);
  });

  // Layered waist belt & brass buckle
  const beltR = opts.isBaron ? 0.49 : isFemale ? 0.205 : 0.235;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(beltR, 0.032, 8, 22), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.y = opts.isBaron ? 0.92 : 0.76;
  belt.position.y = isFemale ? 1.15 : 1.07;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, 0.04), accentMat);
  buckle.position.set(0, isFemale ? 1.15 : 1.07, beltR * 0.78);
  bodyPivot.add(buckle);

  // Leather belt pouches & stillsuit literjon water flask
  [-1, 1].forEach((side) => {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.065), leatherMat);
    pouch.position.set(side * (beltR * 0.92), isFemale ? 1.11 : 1.03, 0.05);
    pouch.rotation.y = side * 0.35;
    bodyPivot.add(pouch);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.015), accentMat);
    clasp.position.set(side * (beltR * 0.95), isFemale ? 1.13 : 1.05, 0.085);
    bodyPivot.add(clasp);
  });

  // Sculpted trapezius / collarbone slope so neck blends naturally into shoulders
  [-1, 1].forEach((side) => {
    const trap = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.055 : 0.068, 0.16, 4, 8), suitMat);
    trap.position.set(side * (isFemale ? 0.14 : 0.16), 1.66, -0.01);
    trap.rotation.z = side * 1.12;
    bodyPivot.add(trap);
  });

  // Chest House insignia pin / stillsuit regulator valve
  const chestValve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.03, 10), accentMat);
  chestValve.rotation.x = Math.PI / 2;
  chestValve.position.set(0, 1.56, opts.isBaron ? 0.51 : isFemale ? 0.215 : 0.235);
  bodyPivot.add(chestValve);

  // Draped tunic hip skirt/sash (graceful silhouette for robes, women, and Fremen)
  if (isFemale || opts.isFremen || opts.isBaron || opts.isPlayer) {
    const sashH = opts.isBaron ? 0.65 : isFemale ? 0.42 : 0.28;
    const sash = new THREE.Mesh(
      new THREE.CylinderGeometry(beltR * 1.04, beltR * (isFemale ? 1.38 : 1.24), sashH, 18, 1, true),
      cloakMat,
    );
    sash.scale.z = 0.78;
    sash.position.y = (isFemale ? 1.14 : 1.06) - sashH / 2;
    sash.castShadow = true;
    bodyPivot.add(sash);
  }

  // Sculpted shoulder pauldrons / mantle
  [-1, 1].forEach((side) => {
    const shCap = new THREE.Mesh(
      new THREE.SphereGeometry(opts.isHeavy ? 0.16 : isFemale ? 0.115 : 0.135, 12, 10),
      isFemale ? cloakMat : armorMat,
    );
    shCap.position.set(side * (shoulderHalfWidth + 0.015), 1.62, 0);
    shCap.scale.set(1.05, 0.72, 1.15);
    shCap.castShadow = true;
    bodyPivot.add(shCap);
  });

  // Flowing pleated desert cloak draped from both shoulders
  const cloakGeo = new THREE.PlaneGeometry(opts.isBaron ? 1.35 : isFemale ? 0.78 : 0.86, opts.isBaron ? 1.75 : 1.36, 8, 6);
  const cloakPos = cloakGeo.attributes.position;
  for (let i = 0; i < cloakPos.count; i++) {
    const py = cloakPos.getY(i);
    const px = cloakPos.getX(i);
    const pleat = Math.sin(px * 16) * 0.026 * (0.7 - py);
    const widen = 1 + (0.68 - py) * 0.28;
    cloakPos.setX(i, px * Math.max(0.62, widen));
    cloakPos.setZ(i, -Math.pow(0.68 - py, 2) * 0.16 - Math.abs(px) * 0.09 + pleat);
  }
  cloakGeo.computeVertexNormals();
  cloakGeo.translate(0, -0.68, 0);
  const cloak = new THREE.Mesh(cloakGeo, cloakMat);
  cloak.position.set(0, 1.66, opts.isBaron ? -0.42 : isFemale ? -0.155 : -0.19);
  cloak.castShadow = true;
  bodyPivot.add(cloak);

  // === REALISTIC SCULPTED ARMS & GLOVED HANDS ===
  const upperArmGeo = makeSculptedLimb(
    isFemale
      ? [[0.048, -0.3], [0.056, -0.18], [0.068, -0.06], [0.064, 0.02]]
      : [[0.058, -0.31], [0.068, -0.18], [0.08, -0.06], [0.072, 0.02]],
    12,
  );
  const foreArmGeo = makeSculptedLimb(
    isFemale
      ? [[0.038, -0.28], [0.046, -0.16], [0.054, -0.06], [0.048, 0.01]]
      : [[0.045, -0.29], [0.056, -0.17], [0.064, -0.06], [0.058, 0.01]],
    12,
  );

  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderHalfWidth + 0.025), 1.61, 0);

    const upper = new THREE.Mesh(upperArmGeo, suitMat);
    upper.castShadow = true;
    arm.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(isFemale ? 0.048 : 0.058, 8, 8), leatherMat);
    elbow.position.y = -0.3;
    arm.add(elbow);

    const fore = new THREE.Mesh(foreArmGeo, leatherMat);
    fore.position.y = -0.3;
    fore.castShadow = true;
    arm.add(fore);

    // Articulated anatomical hand: wrist cuff, sculpted palm, 4 individual fingers & thumb
    const hand = new THREE.Group();
    hand.position.y = -0.6;
    const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.045, 10), accentMat);
    wristCuff.position.y = 0.03;
    hand.add(wristCuff);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.082, 0.078), leatherMat);
    hand.add(palm);
    for (let f = 0; f < 4; f++) {
      const fLen = f === 1 || f === 2 ? 0.052 : 0.044;
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, fLen, 3, 5), skinMat);
      finger.position.set(side * -0.004, -0.068, -0.026 + f * 0.018);
      finger.rotation.z = side * 0.08;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.038, 4, 6), skinMat);
    thumb.position.set(side * -0.018, -0.022, 0.048);
    thumb.rotation.x = 0.58;
    hand.add(thumb);
    arm.add(hand);

    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // === REALISTIC HUMAN HEAD, NECK, FACE, EYES, NOSE, LIPS, EARS & HAIR ===
  const head = new THREE.Group();
  head.position.set(0, 1.88, 0.02);
  bodyPivot.add(head);

  // Sculpted neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.058 : 0.072, isFemale ? 0.076 : 0.094, 0.16, 12),
    skinMat,
  );
  neck.position.set(0, -0.14, -0.01);
  head.add(neck);

  // Sculpted head & jawline using LatheGeometry profile
  const headProfile: [number, number][] = isFemale
    ? [[0.01, -0.14], [0.066, -0.125], [0.105, -0.075], [0.124, -0.01], [0.132, 0.06], [0.122, 0.125], [0.078, 0.165], [0.01, 0.178]]
    : opts.isBaron
      ? [[0.01, -0.14], [0.105, -0.12], [0.148, -0.06], [0.162, 0.02], [0.158, 0.1], [0.135, 0.165], [0.075, 0.19], [0.01, 0.198]]
      : [[0.01, -0.145], [0.078, -0.13], [0.116, -0.078], [0.13, -0.01], [0.136, 0.065], [0.126, 0.13], [0.082, 0.17], [0.01, 0.184]];
  const craniumGeo = makeSculptedLimb(headProfile, 18);
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.scale.set(0.92, 1.0, 1.06);
  cranium.castShadow = true;
  head.add(cranium);

  if (opts.hasHelmet) {
    // Detailed tactical helmet + glowing visor
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
      armorMat,
    );
    helmet.scale.set(0.96, 1.06, 1.12);
    helmet.position.set(0, 0.04, -0.005);
    helmet.castShadow = true;
    head.add(helmet);

    const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.085, 0.14), armorMat);
    chinGuard.position.set(0, -0.075, 0.08);
    head.add(chinGuard);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.048, 0.12),
      new THREE.MeshStandardMaterial({
        color: '#101417',
        emissive: opts.accentColor,
        emissiveIntensity: 0.85,
        roughness: 0.12,
        metalness: 0.92,
      }),
    );
    visor.position.set(0, 0.025, 0.118);
    head.add(visor);
  } else {
    // Compute exact cranial front Z so eyes, nose, lips, and beard never clip inside the head
    const eyeX = opts.isBaron ? 0.052 : isFemale ? 0.044 : 0.045;
    const eyeR = opts.isBaron ? 0.161 : isFemale ? 0.128 : 0.133;
    const eyeSurfaceZ = Math.sqrt(Math.max(0, 1 - Math.pow(eyeX / (eyeR * 0.92), 2))) * (eyeR * 1.06);
    const noseSurfaceZ = eyeR * 1.06;
    const mouthR = opts.isBaron ? 0.143 : isFemale ? 0.108 : 0.119;
    const mouthSurfaceZ = mouthR * 1.06;

    // Ears
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(side * (opts.isBaron ? 0.148 : 0.122), 0.005, -0.012);
      head.add(ear);
    });

    // Nose bridge, sculpted tip & subtle nostrils
    const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.068, 8), skinMat);
    noseBridge.position.set(0, 0.002, noseSurfaceZ - 0.002);
    noseBridge.rotation.x = 0.28;
    head.add(noseBridge);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 8), skinMat);
    noseTip.position.set(0, -0.024, noseSurfaceZ + 0.0125);
    head.add(noseTip);
    [-1, 1].forEach((side) => {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 6, 6), skinMat);
      nostril.position.set(side * 0.014, -0.029, noseSurfaceZ + 0.005);
      head.add(nostril);
    });

    // Cheekbone contours for lifelike facial volume
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
      cheek.scale.set(1.1, 0.72, 0.55);
      cheek.position.set(side * (eyeX + 0.022), -0.012, eyeSurfaceZ - 0.012);
      head.add(cheek);
    });

    // Sculpted lips (upper + lower contour with subtle cupid's bow fullness)
    const mouthY = -0.068;
    const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.0075 : 0.0068, isFemale ? 0.036 : 0.04, 4, 8), lipMat);
    upperLip.rotation.z = Math.PI / 2;
    upperLip.position.set(0, mouthY + 0.0065, mouthSurfaceZ + 0.003);
    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.0082 : 0.0074, isFemale ? 0.032 : 0.036, 4, 8), lipMat);
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.position.set(0, mouthY - 0.006, mouthSurfaceZ + 0.003);
    head.add(upperLip, lowerLip);

    // Lifelike glossy eyes (sclera + colored iris + pupil + corneal catchlight glint + sculpted eyelids + arched brows)
    const scleraColor = opts.isFremen ? '#1b88d1' : '#f4f0e8';
    const irisColor = opts.eyeColor ?? (opts.isFremen ? '#46d0ff' : '#4a3d2f');
    const scleraMat = new THREE.MeshPhysicalMaterial({ color: scleraColor, roughness: 0.08, clearcoat: 0.9 });
    const irisMat = new THREE.MeshBasicMaterial({ color: irisColor });
    const pupilMat = new THREE.MeshBasicMaterial({ color: opts.isFremen ? '#062642' : '#0c0907' });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    [-1, 1].forEach((side) => {
      const ex = side * eyeX;
      const ey = 0.028;
      const ez = eyeSurfaceZ + 0.002;

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), scleraMat);
      sclera.scale.set(1.25, 0.72, 0.55);
      sclera.position.set(ex, ey, ez);
      head.add(sclera);

      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0098, 12), irisMat);
      iris.position.set(ex, ey, ez + 0.0112);
      head.add(iris);

      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0048, 10), pupilMat);
      pupil.position.set(ex, ey, ez + 0.012);
      head.add(pupil);

      // Tiny bright eye catchlight glint that immediately brings the face to life
      const glint = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 6), glintMat);
      glint.position.set(ex + 0.0036, ey + 0.0038, ez + 0.0126);
      head.add(glint);

      // Upper eyelid crease framing the eye
      const lidTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.0048, 0.032, 3, 6), isFemale ? hairMat : skinMat);
      lidTop.rotation.z = Math.PI / 2 + side * -0.08;
      lidTop.position.set(ex, ey + 0.0125, ez + 0.008);
      head.add(lidTop);

      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.0045 : 0.0068, 0.036, 3, 6), hairMat);
      brow.position.set(ex, ey + 0.028, ez + 0.005);
      brow.rotation.z = Math.PI / 2 + side * (isFemale ? -0.12 : -0.06);
      head.add(brow);
    });

    // Optional trimmed beard & mustache for adult men (Leto, Duncan, Gurney, Stilgar)
    if (opts.hasBeard && !isFemale) {
      const jawBeard = new THREE.Mesh(
        new THREE.SphereGeometry(0.118, 14, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
        hairMat,
      );
      jawBeard.scale.set(0.95, 1.0, 1.02);
      jawBeard.position.set(0, -0.025, 0.022);
      head.add(jawBeard);

      const mustache = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.056, 4, 8), hairMat);
      mustache.rotation.z = Math.PI / 2;
      mustache.position.set(0, -0.049, mouthSurfaceZ + 0.006);
      head.add(mustache);
    }

    // Multi-layered realistic sculpted hairstyles (curved locks & nape taper instead of boxy blocks)
    if (!opts.bald) {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.138, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat,
      );
      hairCap.scale.set(0.97, 1.06, 1.12);
      hairCap.position.set(0, 0.052, -0.012);
      hairCap.castShadow = true;
      head.add(hairCap);

      if (opts.longHair) {
        // Layered flowing waves & face-framing temple locks for women
        for (let i = -2; i <= 2; i++) {
          const wave = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.28 + (2 - Math.abs(i)) * 0.04, 6, 8), hairMat);
          wave.position.set(i * 0.042, -0.08, -0.102 - (2 - Math.abs(i)) * 0.01);
          wave.rotation.x = 0.12;
          wave.castShadow = true;
          head.add(wave);
        }
        [-1, 1].forEach((side) => {
          const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.22, 6, 8), hairMat);
          lock.position.set(side * 0.112, -0.045, 0.028);
          lock.rotation.z = side * -0.12;
          head.add(lock);
        });
      } else {
        // Windswept sculpted front waves + curved nape & temple locks for men
        const frontWave = new THREE.Mesh(new THREE.SphereGeometry(0.086, 14, 10), hairMat);
        frontWave.scale.set(1.26, 0.52, 0.72);
        frontWave.position.set(0.01, 0.136, 0.068);
        frontWave.rotation.x = -0.3;
        head.add(frontWave);

        for (let i = -2; i <= 2; i++) {
          const napeLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.095, 5, 6), hairMat);
          napeLock.position.set(i * 0.038, 0.005, -0.112);
          napeLock.rotation.x = -0.15;
          head.add(napeLock);
        }
        [-1, 1].forEach((side) => {
          const sideburn = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.062, 4, 6), hairMat);
          sideburn.position.set(side * 0.116, 0.028, 0.012);
          head.add(sideburn);
        });
      }
    }

    // Optional stillsuit nose catch-tube & desert headscarf / hood (Fremen, Paul, Kynes, Stilgar)
    if (opts.isFremen) {
      [-1, 1].forEach((side) => {
        const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.068, 3, 5), leatherMat);
        tube.position.set(side * 0.028, -0.062, mouthSurfaceZ + 0.012);
        tube.rotation.z = side * -0.38;
        head.add(tube);
      });
    }

    if (opts.headscarf) {
      const scarf = new THREE.Mesh(
        new THREE.SphereGeometry(0.156, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
        cloakMat,
      );
      scarf.scale.set(1.02, 1.08, 1.15);
      scarf.position.set(0, 0.055, -0.02);
      scarf.castShadow = true;
      head.add(scarf);

      const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.036, 8, 18), cloakMat);
      neckWrap.rotation.x = Math.PI / 2;
      neckWrap.position.set(0, -0.12, 0.01);
      head.add(neckWrap);
    }
  }

  // Kindjal / Crysknife sword in right hand
  const sword = new THREE.Group();
  sword.position.set(0, -0.62, 0.08);
  sword.rotation.x = Math.PI * 0.42;
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.24, 8), accentMat);
  sword.add(hilt);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.048), accentMat);
  guard.position.y = 0.11;
  sword.add(guard);
  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, opts.isHeavy ? 1.15 : 0.9, 4),
    new THREE.MeshStandardMaterial({
      color: opts.isPlayer ? '#e2d7c4' : '#b8c0c4',
      roughness: 0.18,
      metalness: 0.92,
      emissive: opts.isPlayer ? '#382a1a' : '#000000',
      emissiveIntensity: 0.22,
    }),
  );
  blade.scale.set(0.5, 1, 1.35);
  blade.position.y = opts.isHeavy ? 0.68 : 0.55;
  sword.add(blade);
  if (!opts.isPlayer && !opts.hasHelmet) {
    sword.visible = opts.isFremen ?? false;
  }
  rightArm.add(sword);

  // Holtzman personal defense shield bubble (visible on block/hit)
  const shieldSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.16, 16, 12),
    new THREE.MeshBasicMaterial({
      color: opts.isPlayer || !opts.hasHelmet ? '#49c5f2' : '#f27849',
      transparent: true,
      opacity: 0,
      wireframe: true,
      depthWrite: false,
    }),
  );
  shieldSphere.position.y = 1.15;
  bodyPivot.add(shieldSphere);

  return { root, bodyPivot, leftLeg, rightLeg, leftArm, rightArm, cloak, sword, shieldSphere, head };
}

export interface OrnithopterRig {
  root: THREE.Group;
  body: THREE.Group;
  wingFL: THREE.Group;
  wingFR: THREE.Group;
  wingBL: THREE.Group;
  wingBR: THREE.Group;
  beacon: THREE.Mesh;
}

export function createOrnithopterRig(textures: ProceduralTextureSet): OrnithopterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.65;
  root.add(body);

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#464d4b',
    map: textures.metalColor,
    bumpMap: textures.metalBump,
    bumpScale: 0.08,
    roughness: 0.42,
    metalness: 0.68,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#25292a',
    roughness: 0.55,
    metalness: 0.5,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2c33',
    roughness: 0.12,
    metalness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.72,
  });

  // Fuselage hull (dragonfly silhouette)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.18, 3.2, 8), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1.15, 1, 0.72);
  nose.position.set(0, 0.1, -2.8);
  nose.castShadow = true;
  body.add(nose);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.35, 3.6), hullMat);
  cabin.position.set(0, 0.15, -0.2);
  cabin.castShadow = true;
  body.add(cabin);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), canopyMat);
  canopy.scale.set(0.95, 0.62, 1.55);
  canopy.position.set(0, 0.58, -1.35);
  body.add(canopy);

  // Tapered tail boom
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.18, 5.4, 8), hullMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.25, 4.1);
  tail.castShadow = true;
  body.add(tail);

  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 1.6), trimMat);
  vFin.position.set(0, 0.95, 6.2);
  vFin.rotation.x = 0.25;
  body.add(vFin);

  const hFinL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.9), trimMat);
  hFinL.position.set(-1.1, 0.3, 6.1);
  hFinL.rotation.y = 0.22;
  const hFinR = hFinL.clone();
  hFinR.position.x = 1.1;
  hFinR.rotation.y = -0.22;
  body.add(hFinL, hFinR);

  // Landing skids
  [-1.15, 1.15].forEach((sx) => {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 4.2), trimMat);
    skid.position.set(sx, -1.45, -0.2);
    body.add(skid);
    [-1.2, 1.0].forEach((sz) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 6), trimMat);
      strut.position.set(sx * 0.85, -0.82, sz);
      strut.rotation.z = sx > 0 ? -0.24 : 0.24;
      body.add(strut);
    });
  });

  // Navigation beacon on dorsal ridge
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ff9d2e' }),
  );
  beacon.position.set(0, 1.05, 0.7);
  body.add(beacon);

  // Four articulated dragonfly wings
  const wingMat = new THREE.MeshStandardMaterial({
    color: '#2c3032',
    roughness: 0.48,
    metalness: 0.55,
    side: THREE.DoubleSide,
  });

  const makeWing = (side: -1 | 1, zOff: number, length: number, sweep: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.1, 0.62, zOff);

    const spar = new THREE.Mesh(new THREE.BoxGeometry(length, 0.11, 0.28), hullMat);
    spar.position.set(side * (length / 2), 0, -0.15);
    pivot.add(spar);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(length * 0.98, 0.04, 1.05), wingMat);
    blade.position.set(side * (length / 2), 0, 0.28);
    blade.rotation.y = side * sweep;
    blade.castShadow = true;
    pivot.add(blade);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(length * 0.22, 0.05, 0.48), trimMat);
    tip.position.set(side * (length * 0.92), 0.01, 0.28);
    pivot.add(tip);

    return pivot;
  };

  const wingFL = makeWing(-1, -0.9, 6.2, 0.06);
  const wingFR = makeWing(1, -0.9, 6.2, 0.06);
  const wingBL = makeWing(-1, 0.55, 5.4, -0.12);
  const wingBR = makeWing(1, 0.55, 5.4, -0.12);
  body.add(wingFL, wingFR, wingBL, wingBR);

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 9.5),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false, opacity: 0.45 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.08;
  root.add(shadow);

  return { root, body, wingFL, wingFR, wingBL, wingBR, beacon };
}

export function createSpiceHarvester(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#6e4e35',
    map: textures.metalColor,
    bumpMap: textures.metalBump,
    bumpScale: 0.14,
    roughness: 0.58,
    metalness: 0.62,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: '#25211e',
    roughness: 0.82,
    metalness: 0.35,
  });

  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff962e' });

  // Main caterpillar chassis
  const hull = new THREE.Mesh(new THREE.BoxGeometry(11.5, 5.4, 21), steelMat);
  hull.position.y = 4.5;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Sloped armored prow
  const prow = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.6, 5.2), steelMat);
  prow.position.set(0, 3.3, -11.4);
  prow.rotation.x = 0.42;
  prow.castShadow = true;
  g.add(prow);

  // Bridge command cabin
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.8, 6.6), steelMat);
  bridge.position.set(0, 8.6, 3.5);
  bridge.castShadow = true;
  g.add(bridge);

  const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.8, 0.3), glowMat);
  windowStrip.position.set(0, 9.2, 0.1);
  g.add(windowStrip);

  // Twin treads + bogie drums
  [-6.8, 6.8].forEach((tx) => {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.1, 22.8), darkMat);
    tread.position.set(tx, 1.55, 0);
    tread.castShadow = true;
    g.add(tread);
    [-9, -4.5, 0, 4.5, 9].forEach((wz) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.5, 10), darkMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(tx, 1.25, wz);
      g.add(drum);
    });
  });

  // Exhaust stacks
  [-3.8, 3.8].forEach((sx) => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, 5.6, 8), darkMat);
    stack.position.set(sx, 9.6, 8.2);
    stack.castShadow = true;
    g.add(stack);
  });

  // Rear carryall hitch crane
  const crane = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 8.5), darkMat);
  crane.position.set(0, 7.6, -7.2);
  g.add(crane);

  // Spice plume sprites behind harvester
  const cloudMat = new THREE.SpriteMaterial({
    map: textures.spiceGlow,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const spr = new THREE.Sprite(cloudMat);
    spr.position.set((Math.random() - 0.5) * 8, 2.5 + i * 1.4, 11 + i * 4.5);
    spr.scale.set(14 + i * 4, 9 + i * 2, 1);
    g.add(spr);
  }

  return g;
}

export interface SandwormRig {
  root: THREE.Group;
  segments: THREE.Group[];
  maw: THREE.Group;
  dustRing: THREE.Mesh;
}

export function createSandwormRig(textures: ProceduralTextureSet): SandwormRig {
  const root = new THREE.Group();
  const segments: THREE.Group[] = [];

  const hideMat = new THREE.MeshStandardMaterial({
    color: '#6e5842',
    map: textures.basaltColor,
    roughness: 0.92,
    metalness: 0.08,
  });

  const ridgeMat = new THREE.MeshStandardMaterial({
    color: '#4e3c2d',
    roughness: 0.96,
    metalness: 0.04,
  });

  const segCount = 14;
  for (let i = 0; i < segCount; i++) {
    const seg = new THREE.Group();
    const t = i / (segCount - 1);
    const radius = 5.4 * (1 - t * 0.48);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius, 4.6, 16), hideMat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    seg.add(body);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.98, 0.42, 8, 16), ridgeMat);
    collar.position.z = 1.4;
    seg.add(collar);

    seg.position.set(0, -14, -i * 3.8);
    root.add(seg);
    segments.push(seg);
  }

  // Gigantic ringed toothy maw attached to lead segment
  const maw = new THREE.Group();
  const outerLip = new THREE.Mesh(new THREE.TorusGeometry(5.1, 1.05, 10, 20), ridgeMat);
  maw.add(outerLip);

  const throat = new THREE.Mesh(
    new THREE.CircleGeometry(4.7, 20),
    new THREE.MeshBasicMaterial({ color: '#1b1109', side: THREE.DoubleSide }),
  );
  throat.position.z = -0.7;
  maw.add(throat);

  const toothMat = new THREE.MeshStandardMaterial({
    color: '#e6d7be',
    roughness: 0.35,
    metalness: 0.15,
  });
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.2, 5), toothMat);
    tooth.position.set(Math.cos(ang) * 4.2, Math.sin(ang) * 4.2, 0.4);
    tooth.rotation.z = ang + Math.PI / 2;
    tooth.rotation.x = 0.55;
    maw.add(tooth);
  }
  maw.position.z = 2.4;
  segments[0].add(maw);

  // Expanding dust crater ring on the sand surface
  const dustRing = new THREE.Mesh(
    new THREE.RingGeometry(4, 16, 28),
    new THREE.MeshBasicMaterial({
      color: '#cfa06e',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dustRing.rotation.x = -Math.PI / 2;
  root.add(dustRing);

  return { root, segments, maw, dustRing };
}

export function buildWorldArchitecture(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  colliders: CircleCollider[],
): { banners: THREE.Mesh[]; beaconLights: THREE.PointLight[]; harvester: THREE.Group; spiceClouds: THREE.Sprite[] } {
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#bda787',
    map: textures.stoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.18,
    roughness: 0.85,
    metalness: 0.05,
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: '#6b5b4a',
    map: textures.stoneColor,
    roughness: 0.9,
    metalness: 0.08,
  });

  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#524438',
    map: textures.basaltColor,
    roughness: 0.95,
    metalness: 0.05,
  });

  const banners: THREE.Mesh[] = [];
  const beaconLights: THREE.PointLight[] = [];
  const spiceClouds: THREE.Sprite[] = [];

  // === 1. ARRAKEEN CITADEL & LANDING PLAZA ===
  const arrakeen = new THREE.Group();
  const baseY = getTerrainHeight(0, 6);

  // Ground landing compass disc (offset >= 0.06 to avoid Z-fighting)
  const plazaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 25, 0.25, 32),
    darkStoneMat,
  );
  plazaDisc.position.set(0, baseY + 0.06, 6);
  plazaDisc.receiveShadow = true;
  arrakeen.add(plazaDisc);

  const ringLine = new THREE.Mesh(
    new THREE.RingGeometry(10.5, 11.4, 32),
    new THREE.MeshBasicMaterial({ color: '#c49d62', side: THREE.DoubleSide }),
  );
  ringLine.rotation.x = -Math.PI / 2;
  ringLine.position.set(0, baseY + 0.22, 6);
  arrakeen.add(ringLine);

  // Main Brutalist Atreides Palace (south backdrop of plaza)
  const palaceBase = new THREE.Mesh(new THREE.CylinderGeometry(18, 26, 20, 4), stoneMat);
  palaceBase.rotation.y = Math.PI / 4;
  palaceBase.position.set(0, baseY + 9.5, 42);
  palaceBase.castShadow = true;
  palaceBase.receiveShadow = true;
  arrakeen.add(palaceBase);
  colliders.push({ x: 0, z: 42, radius: 19, isRock: true });

  const palaceUpper = new THREE.Mesh(new THREE.CylinderGeometry(11, 16, 18, 4), stoneMat);
  palaceUpper.rotation.y = Math.PI / 4;
  palaceUpper.position.set(0, baseY + 26, 44);
  palaceUpper.castShadow = true;
  arrakeen.add(palaceUpper);

  // Recessed grand doorway portal
  const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(10, 12, 4), darkStoneMat);
  portalFrame.position.set(0, baseY + 5.8, 24.5);
  arrakeen.add(portalFrame);
  const portalVoid = new THREE.Mesh(new THREE.BoxGeometry(6.4, 9.5, 4.2), new THREE.MeshBasicMaterial({ color: '#1a1510' }));
  portalVoid.position.set(0, baseY + 4.8, 24.5);
  arrakeen.add(portalVoid);

  // Grand terraced stairs
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(16 - i * 1.6, 0.5, 2.2), darkStoneMat);
    step.position.set(0, baseY + 0.25 + i * 0.45, 20 + i * 1.3);
    step.receiveShadow = true;
    arrakeen.add(step);
  }

  // Flanking Arrakeen towers & market pavilions
  const towerCoords: [number, number, number, number][] = [
    [-32, 22, 9, 26],
    [32, 22, 9, 28],
    [-36, -12, 8, 18],
    [36, -24, 10, 14],
    [-20, -26, 7, 11],
    [22, -26, 7, 12],
  ];
  towerCoords.forEach(([tx, tz, w, h]) => {
    const ty = getTerrainHeight(tx, tz);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.72, w, h, 4), stoneMat);
    tower.rotation.y = Math.PI / 4;
    tower.position.set(tx, ty + h / 2 - 1, tz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    arrakeen.add(tower);
    colliders.push({ x: tx, z: tz, radius: w * 0.85, isRock: true });

    // Window slit accents
    const slit = new THREE.Mesh(new THREE.BoxGeometry(w * 0.18, h * 0.45, w * 1.2), darkStoneMat);
    slit.position.set(tx, ty + h * 0.58, tz);
    arrakeen.add(slit);
  });

  // House Atreides emerald-gold vertical banners
  const bannerMat = new THREE.MeshStandardMaterial({ color: '#1f4434', roughness: 0.9, side: THREE.DoubleSide });
  [[-10, 22], [10, 22], [-22, 12], [22, 12]].forEach(([bx, bz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9, 6), darkStoneMat);
    pole.position.set(bx, baseY + 4.5, bz);
    arrakeen.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 5.2, 2, 4), bannerMat);
    cloth.position.set(bx, baseY + 5.6, bz + 0.2);
    banners.push(cloth);
    arrakeen.add(cloth);
  });

  // Famous Arrakeen shaded palm grove (20 water-precious palms along the plaza terrace)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c432e', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#455b33', roughness: 0.85, side: THREE.DoubleSide });
  [[-17, 14], [-18, 6], [17, 14], [18, 6]].forEach(([px, pz]) => {
    const py = getTerrainHeight(px, pz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 6.2, 6), trunkMat);
    trunk.position.set(px, py + 3.1, pz);
    trunk.castShadow = true;
    arrakeen.add(trunk);
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.2, 4), leafMat);
      frond.position.set(px + Math.cos(ang) * 1.1, py + 6.2, pz + Math.sin(ang) * 1.1);
      frond.rotation.z = -Math.cos(ang) * 1.2;
      frond.rotation.x = Math.sin(ang) * 1.2;
      arrakeen.add(frond);
    }
    colliders.push({ x: px, z: pz, radius: 0.8, isRock: true });
  });

  // Warm palace lantern lights (<= 2 point lights total for perf)
  const plazaLight = new THREE.PointLight('#ffbb66', 45, 52, 1.5);
  plazaLight.position.set(0, baseY + 12, 22);
  arrakeen.add(plazaLight);
  beaconLights.push(plazaLight);

  scene.add(arrakeen);

  // === 2. SPICE FIELDS & HARVESTER RIG ===
  const harvester = createSpiceHarvester(textures);
  const hx = 88;
  const hz = -76;
  harvester.position.set(hx, getTerrainHeight(hx, hz), hz);
  harvester.rotation.y = 0.48;
  scene.add(harvester);
  colliders.push({ x: hx, z: hz, radius: 11.5 });

  // Second distant harvester silhouette
  const harvester2 = createSpiceHarvester(textures);
  harvester2.position.set(122, getTerrainHeight(122, -108), -108);
  harvester2.rotation.y = -0.35;
  scene.add(harvester2);

  // Shimmering spice blow clouds across the basin
  const spiceMat = new THREE.SpriteMaterial({
    map: textures.spiceGlow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  for (let i = 0; i < 8; i++) {
    const sx = 68 + Math.random() * 48;
    const sz = -52 - Math.random() * 48;
    const spr = new THREE.Sprite(spiceMat);
    spr.position.set(sx, getTerrainHeight(sx, sz) + 1.8, sz);
    spr.scale.set(9 + Math.random() * 9, 4 + Math.random() * 3, 1);
    scene.add(spr);
    spiceClouds.push(spr);
  }

  // === 3. IMPERIAL OUTPOST ECHO ===
  const outpost = new THREE.Group();
  const ox = 112;
  const oz = 58;
  const oy = getTerrainHeight(ox, oz);
  const bunkerMat = new THREE.MeshStandardMaterial({
    color: '#2c2c2e',
    map: textures.metalColor,
    roughness: 0.55,
    metalness: 0.52,
  });
  const bunker = new THREE.Mesh(new THREE.CylinderGeometry(8, 12, 8.5, 6), bunkerMat);
  bunker.position.set(ox, oy + 4, oz);
  bunker.castShadow = true;
  bunker.receiveShadow = true;
  outpost.add(bunker);
  colliders.push({ x: ox, z: oz, radius: 10.5, isRock: true });

  // Radar mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 16, 6), bunkerMat);
  mast.position.set(ox + 2, oy + 12, oz - 2);
  outpost.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), darkStoneMat);
  dish.position.set(ox + 2, oy + 19, oz - 2);
  dish.rotation.x = Math.PI * 0.65;
  outpost.add(dish);

  // Perimeter blast barriers
  [[-12, -8], [-12, 8], [12, -8], [12, 8], [0, -14]].forEach(([dx, dz]) => {
    const px = ox + dx;
    const pz = oz + dz;
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.8, 1.4), darkStoneMat);
    barrier.position.set(px, getTerrainHeight(px, pz) + 1.3, pz);
    barrier.rotation.y = Math.atan2(dx, dz);
    barrier.castShadow = true;
    outpost.add(barrier);
    colliders.push({ x: px, z: pz, radius: 2.2, isRock: true });
  });

  const outpostLight = new THREE.PointLight('#ff6434', 38, 42, 1.5);
  outpostLight.position.set(ox, oy + 11, oz - 6);
  outpost.add(outpostLight);
  beaconLights.push(outpostLight);
  scene.add(outpost);

  // === 4. ROCKY MOUNTAINS, DRY WIND CAVE & EXPANDED ERG MESAS ===
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  const rockCount = 175;
  const rockInst = new THREE.InstancedMesh(rockGeo, basaltMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < rockCount; i++) {
    let rx = 0;
    let rz = 0;
    let scale = 4;
    if (i < 48) {
      // Rocky Mountains western cluster
      rx = -86 - Math.random() * 88;
      rz = -98 + Math.random() * 140;
      scale = 4.5 + Math.random() * 11;
    } else if (i < 66) {
      // Natural ring boulders around Fremen territory
      const ang = ((i - 48) / 18) * Math.PI * 2;
      rx = -108 + Math.cos(ang) * (24 + Math.random() * 14);
      rz = -136 + Math.sin(ang) * (24 + Math.random() * 14);
      scale = 5 + Math.random() * 8.5;
    } else if (i < 120) {
      // Mid-desert rock outcrops (worm-safe islands!)
      const ang = Math.random() * Math.PI * 2;
      const rad = 52 + Math.random() * 125;
      rx = Math.cos(ang) * rad;
      rz = Math.sin(ang) * rad;
      scale = 3.5 + Math.random() * 6.2;
    } else {
      // Expanded outer frontier towering mesas & spire crags
      const ang = Math.random() * Math.PI * 2;
      const rad = 165 + Math.random() * (WORLD_RADIUS - 195);
      rx = Math.cos(ang) * rad;
      rz = Math.sin(ang) * rad;
      scale = 6.5 + Math.random() * 13;
    }

    // Keep key landmarks & Arrakeen clear
    if (
      Math.hypot(rx + 124, rz + 62) < 12 ||
      Math.hypot(rx, rz - 6) < 46 ||
      Math.hypot(rx + 108, rz + 136) < 20 ||
      Math.hypot(rx + 215, rz - 118) < 24 ||
      Math.hypot(rx - 210, rz + 185) < 26 ||
      Math.hypot(rx - 48, rz - 225) < 24 ||
      Math.hypot(rx + 32, rz + 235) < 20
    ) {
      rx += 34;
    }

    const ry = getTerrainHeight(rx, rz);
    dummy.position.set(rx, ry + scale * 0.25, rz);
    dummy.rotation.set(Math.random() * 0.6, Math.random() * Math.PI * 2, Math.random() * 0.4);
    dummy.scale.set(scale * (0.9 + Math.random() * 0.45), scale * (0.7 + Math.random() * 1.1), scale * (0.85 + Math.random() * 0.4));
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.075, 0.22, 0.31 + Math.random() * 0.18);
    rockInst.setColorAt(i, tint);

    if (scale > 4.2) {
      colliders.push({ x: rx, z: rz, radius: scale * 0.65, isRock: true });
    }
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // === 5. FREMEN TERRITORY (SIETCH TABR APPROACH) ===
  const sietch = new THREE.Group();
  const fx = -108;
  const fz = -136;
  const fy = getTerrainHeight(fx, fz);

  const leftCliff = new THREE.Mesh(new THREE.ConeGeometry(16, 36, 6), basaltMat);
  leftCliff.position.set(fx - 12, fy + 15, fz - 14);
  leftCliff.castShadow = true;
  sietch.add(leftCliff);
  const rightCliff = new THREE.Mesh(new THREE.ConeGeometry(14, 32, 6), basaltMat);
  rightCliff.position.set(fx + 12, fy + 14, fz - 14);
  rightCliff.castShadow = true;
  sietch.add(rightCliff);

  // Hidden Sietch rock door arch
  const archVoid = new THREE.Mesh(new THREE.BoxGeometry(7.2, 10.5, 4), new THREE.MeshBasicMaterial({ color: '#140f0a' }));
  archVoid.position.set(fx, fy + 4.5, fz - 13);
  sietch.add(archVoid);

  // Windtrap cloth masts
  const mastMat = new THREE.MeshStandardMaterial({ color: '#8f7958', roughness: 0.92, side: THREE.DoubleSide });
  [[-6, -4], [6, -4], [-2, 6]].forEach(([dx, dz]) => {
    const px = fx + dx;
    const pz = fz + dz;
    const py = getTerrainHeight(px, pz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.5, 6), darkStoneMat);
    pole.position.set(px, py + 4.2, pz);
    sietch.add(pole);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.8), mastMat);
    sail.position.set(px + 0.9, py + 6.4, pz);
    banners.push(sail);
    sietch.add(sail);
  });

  // Subtle Fremen camp ember
  const fire = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 1.4, 6),
    new THREE.MeshBasicMaterial({ color: '#ff8a2a' }),
  );
  fire.position.set(fx + 1, fy + 0.6, fz + 2);
  sietch.add(fire);

  scene.add(sietch);

  // === 6. EXPANDED OUTER FRONTIER LANDMARKS ===
  // 6a. Abandoned Ecological Testing Station (-215, 118)
  const eco = new THREE.Group();
  const ex = -215;
  const ez = 118;
  const ey = getTerrainHeight(ex, ez);
  const ecoDome = new THREE.Mesh(
    new THREE.SphereGeometry(10.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    stoneMat,
  );
  ecoDome.position.set(ex, ey - 1, ez);
  ecoDome.castShadow = true;
  ecoDome.receiveShadow = true;
  eco.add(ecoDome);
  colliders.push({ x: ex, z: ez, radius: 9.8, isRock: true });
  const ecoRing = new THREE.Mesh(new THREE.TorusGeometry(11, 0.8, 8, 22), darkStoneMat);
  ecoRing.rotation.x = Math.PI / 2;
  ecoRing.position.set(ex, ey + 0.5, ez);
  eco.add(ecoRing);
  const ecoMast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 18, 8), darkStoneMat);
  ecoMast.position.set(ex + 13, ey + 8, ez - 6);
  ecoMast.rotation.z = 0.08;
  eco.add(ecoMast);
  scene.add(eco);

  // 6b. Downed Carryall Wreckage (210, -185)
  const wreck = new THREE.Group();
  const wx = 210;
  const wz = -185;
  const wy = getTerrainHeight(wx, wz);
  const wreckMat = new THREE.MeshStandardMaterial({
    color: '#4f3a2a',
    map: textures.metalColor,
    roughness: 0.72,
    metalness: 0.48,
  });
  const wreckHull = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 26), wreckMat);
  wreckHull.position.set(wx, wy + 2.2, wz);
  wreckHull.rotation.set(0.14, -0.52, 0.24);
  wreckHull.castShadow = true;
  wreck.add(wreckHull);
  colliders.push({ x: wx, z: wz, radius: 10.5, isRock: true });
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(20, 0.8, 6), wreckMat);
  wingL.position.set(wx - 9, wy + 3.2, wz + 5);
  wingL.rotation.set(0.1, -0.45, -0.28);
  wreck.add(wingL);
  for (let i = 0; i < 4; i++) {
    const spr = new THREE.Sprite(spiceMat);
    spr.position.set(wx + (Math.random() - 0.5) * 8, wy + 3.5 + i * 2.1, wz + (Math.random() - 0.5) * 8);
    spr.scale.set(12 + i * 5, 7 + i * 3, 1);
    wreck.add(spr);
    spiceClouds.push(spr);
  }
  scene.add(wreck);

  // 6c. Southern Sandstone Arch & Obelisk (48, 225)
  const archGroup = new THREE.Group();
  const ax = 48;
  const az = 225;
  const ay = getTerrainHeight(ax, az);
  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 5.5, 24, 7), basaltMat);
  pillarL.position.set(ax - 13, ay + 11, az);
  pillarL.rotation.z = -0.14;
  pillarL.castShadow = true;
  const pillarR = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, 24, 7), basaltMat);
  pillarR.position.set(ax + 13, ay + 11, az);
  pillarR.rotation.z = 0.14;
  pillarR.castShadow = true;
  const span = new THREE.Mesh(new THREE.BoxGeometry(30, 5.4, 6.2), stoneMat);
  span.position.set(ax, ay + 21.5, az);
  span.castShadow = true;
  archGroup.add(pillarL, pillarR, span);
  colliders.push({ x: ax - 13, z: az, radius: 5.2, isRock: true });
  colliders.push({ x: ax + 13, z: az, radius: 5.0, isRock: true });
  scene.add(archGroup);

  // 6d. Northern Watchtower Spire (-32, -235)
  const spireGroup = new THREE.Group();
  const sx = -32;
  const sz = -235;
  const sy = getTerrainHeight(sx, sz);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 6.2, 34, 6), darkStoneMat);
  spire.position.set(sx, sy + 16, sz);
  spire.castShadow = true;
  spireGroup.add(spire);
  const spireCap = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#ff8a2a' }),
  );
  spireCap.position.set(sx, sy + 33.8, sz);
  spireGroup.add(spireCap);
  colliders.push({ x: sx, z: sz, radius: 6.2, isRock: true });
  scene.add(spireGroup);

  return { banners, beaconLights, harvester, spiceClouds };
}

export interface HawkEntity {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  angle: number;
  radius: number;
  height: number;
  speed: number;
}

export function createDesertHawks(scene: THREE.Scene): HawkEntity[] {
  const mat = new THREE.MeshStandardMaterial({ color: '#3b3026', roughness: 0.85, side: THREE.DoubleSide });
  const hawks: HawkEntity[] = [];
  for (let i = 0; i < 12; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 5), mat);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.45), mat);
    wingL.position.set(-0.8, 0, 0);
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.45), mat);
    wingR.position.set(0.8, 0, 0);
    group.add(wingL, wingR);
    scene.add(group);
    hawks.push({
      group,
      wingL,
      wingR,
      angle: Math.random() * Math.PI * 2,
      radius: 36 + Math.random() * 195,
      height: 22 + Math.random() * 34,
      speed: 0.14 + Math.random() * 0.16,
    });
  }
  return hawks;
}
