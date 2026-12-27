import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArrakisAudio } from './audio';
import { CHAPTERS, CHARACTERS, SIDE_QUESTS, ZONE_NAMES } from './data';
import {
  buildWorldArchitecture,
  createDesertHawks,
  createHumanoidRig,
  createOrnithopterRig,
  createSandwormRig,
  type HawkEntity,
  type HumanoidRig,
  type OrnithopterRig,
  type SandwormRig,
} from './models';
import { getTerrainHeight, getZoneAt, isOnSolidRock, resolveCircleCollisions, WORLD_RADIUS, type CircleCollider } from './terrain';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  ControlInputState,
  EnemyHudMarker,
  GameSettings,
  HudSnapshot,
  SaveSlotData,
} from './types';

interface NpcActor {
  id: string;
  name: string;
  rig: HumanoidRig;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  isBaron?: boolean;
  marker: THREE.Mesh;
}

interface EnemyActor {
  id: string;
  name: string;
  kind: 'harkonnen' | 'sardaukar' | 'captain';
  rig: HumanoidRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  attackCooldown: number;
  attackTelegraph: number;
  strikePending?: boolean;
  hitFlash: number;
  homeX: number;
  homeZ: number;
  alive: boolean;
  dyingTimer?: number;
  knockVx?: number;
  knockVz?: number;
  strafeDir?: number;
}

interface SideQuestNode {
  id: string;
  x: number;
  z: number;
  kind: 'spice_cache' | 'water_cache' | 'signal_beacon';
  rewardSpice: number;
  rewardWater: number;
  title: string;
  mesh: THREE.Group;
  collected: boolean;
}

// Reusable scratch vectors (zero GC in render loop)
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ArrakisEngine {
  private container: HTMLElement;
  private resizeObserver: ResizeObserver | null = null;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private audio: ArrakisAudio;
  private settings: GameSettings;

  // Lighting & sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private skyDome: THREE.Mesh;
  private sunDisc: THREE.Mesh;
  private sunHalo: THREE.Sprite;
  private moon1: THREE.Mesh;
  private moon2: THREE.Mesh;
  private starPoints: THREE.Points;
  private dustPoints: THREE.Points;
  private dustPositions: Float32Array;
  private beaconLights: THREE.PointLight[] = [];
  private banners: THREE.Mesh[] = [];
  private spiceClouds: THREE.Sprite[] = [];
  private hawks: HawkEntity[] = [];
  private fpViewModel: THREE.Group;
  private fpShieldGlow: THREE.Mesh;

  // Cinematic combat VFX & duel state
  private combatSparks: { sprite: THREE.Sprite; vx: number; vy: number; vz: number; life: number; maxLife: number }[] = [];
  private clashRings: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];
  private hitStopTimer = 0;
  private comboStep = 0;
  private comboResetTimer = 0;
  private duelBeatTimer = 0;
  private duelBeatCaption: string | null = null;
  private duelCamZoom = 0;
  private sparCooldown = 2.0;
  private sparSwingTimer = 0;
  private sparAttacker: 'duncan' | 'gurney' = 'duncan';

  // World & actors
  private colliders: CircleCollider[] = [];
  private playerRig: HumanoidRig;
  private thopterRig: OrnithopterRig;
  private wormRig: SandwormRig;
  private npcs: NpcActor[] = [];
  private enemies: EnemyActor[] = [];
  private sideNodes: SideQuestNode[] = [];
  private waypointMesh: THREE.Group;

  // Mode & simulation state
  private mode: 'menu' | 'playing' | 'paused' | 'dialogue' | 'ending' = 'menu';
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private autosaveAccum = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onAutoSave: (save: SaveSlotData) => void;
  private onUnlockAchievement: (id: string) => void;
  private onOpenDialogue: (dialogueId: string, npcId: string) => void;
  private onChapterAdvanced: (chapter: number) => void;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 12;
  private pvy = 0;
  private pYaw = Math.PI;
  private camYaw = 0;
  private camPitch = 0.28;
  private fpPitch = 0.02;
  private cockpitLookYaw = 0;
  private grounded = true;
  private health = 100;
  private maxHealth = 100;
  private stamina = 100;
  private water = 92;
  private spice = 0;
  private isCrouching = false;
  private isBlocking = false;
  private attackTimer = 0;
  private attackCooldown = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private damageFlash = 0;
  private stepSoundTimer = 0;
  private walkPhase = 0;
  private speed = 0;
  private isDead = false;
  private screenShake = 0;

  // Ornithopter & POV state
  private isThopter = false;
  private cockpitView = false;
  private firstPerson = false;
  private tx = -12;
  private ty = 0;
  private tz = 4;
  private tYaw = -0.3;
  private tPitch = 0;
  private tRoll = 0;
  private tSpeed = 0;

  // World atmosphere state
  private timeOfDay = 0.34; // 0..1
  private stormIntensity = 0.1;
  private targetStorm = 0.1;
  private stormCycleTimer = 28;

  // Sandworm state
  private wormThreat = 0;
  private wormBreaching = false;
  private wormTimer = 0;
  private wormX = -40;
  private wormZ = -110;
  private wormAngle = 0;
  private wormEruptPos = new THREE.Vector3(-30, 0, -110);

  // Story progression state
  private chapter = 1;
  private stepIndex = 0;
  private collectiblesFound = new Set<string>();
  private sideQuestsDone = new Set<string>();
  private relationships: Record<string, number> = {
    leto: 60,
    jessica: 70,
    duncan: 65,
    gurney: 60,
    kynes: 45,
    stilgar: 25,
    chani: 30,
  };
  private playtimeSeconds = 0;
  private notification: string | null = null;
  private notificationTimer = 0;
  private chapterCard: { title: string; subtitle: string; quote: string } | null = null;
  private chapterCardTimer = 0;
  private stealthAlert = 0;
  private endingReady = false;
  private pendingEnding = false;
  private subtitleText: string | null = null;
  private subtitleSpeaker: string | null = null;
  private subtitleTimer = 0;

  // Live input
  private input: ControlInputState = {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    turnLook: 0,
    sprint: false,
    crouch: false,
    block: false,
    ascend: 0,
  };
  private keys = new Set<string>();

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    callbacks: {
      onHudUpdate: (snapshot: HudSnapshot) => void;
      onAutoSave: (save: SaveSlotData) => void;
      onUnlockAchievement: (id: string) => void;
      onOpenDialogue: (dialogueId: string, npcId: string) => void;
      onChapterAdvanced: (chapter: number) => void;
      onLoadProgress?: (pct: number, label: string) => void;
    },
  ) {
    this.container = container;
    this.settings = { ...settings, difficulty: 'story' };
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onAutoSave = callbacks.onAutoSave;
    this.onUnlockAchievement = callbacks.onUnlockAchievement;
    this.onOpenDialogue = callbacks.onOpenDialogue;
    this.onChapterAdvanced = callbacks.onChapterAdvanced;
    this.audio = new ArrakisAudio(settings);

    const progress = (p: number, label: string) => callbacks.onLoadProgress?.(p, label);
    progress(10, 'Initializing WebGL rendering pipeline...');

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08 * settings.brightness;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyResolution();

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dfbe96');
    this.fog = new THREE.FogExp2('#dfbe96', 0.0029);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.15,
      Math.max(540, settings.drawDistance + 260),
    );
    this.scene.add(this.camera);

    // First-person Crysknife/Kindjal hand viewmodel attached to camera
    this.fpViewModel = new THREE.Group();
    this.fpViewModel.position.set(0.36, -0.34, -0.58);
    this.fpViewModel.rotation.set(0.18, -0.22, 0.08);
    const fpSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.068, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: '#2b3135', roughness: 0.72, metalness: 0.15 }),
    );
    fpSleeve.rotation.x = Math.PI * 0.44;
    fpSleeve.position.set(0.04, -0.1, 0.14);
    this.fpViewModel.add(fpSleeve);
    const fpGlove = new THREE.Mesh(
      new THREE.BoxGeometry(0.082, 0.075, 0.11),
      new THREE.MeshStandardMaterial({ color: '#1b1d1e', roughness: 0.6, metalness: 0.2 }),
    );
    fpGlove.position.set(0, -0.02, 0.01);
    this.fpViewModel.add(fpGlove);
    const fpHilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.016, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#c49b57', roughness: 0.32, metalness: 0.8 }),
    );
    fpHilt.position.set(0, 0.02, -0.02);
    fpHilt.rotation.x = -0.32;
    this.fpViewModel.add(fpHilt);
    const fpBlade = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, 0.56, 4),
      new THREE.MeshStandardMaterial({
        color: '#ebe1cf',
        roughness: 0.16,
        metalness: 0.92,
        emissive: '#382a1a',
        emissiveIntensity: 0.22,
      }),
    );
    fpBlade.scale.set(0.45, 1, 1.35);
    fpBlade.position.set(0, 0.29, -0.12);
    fpBlade.rotation.x = -0.32;
    this.fpViewModel.add(fpBlade);
    this.fpShieldGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.65),
      new THREE.MeshBasicMaterial({
        color: '#49c5f2',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.fpShieldGlow.position.set(-0.34, 0.26, -0.18);
    this.fpViewModel.add(this.fpShieldGlow);
    this.fpViewModel.visible = false;
    this.camera.add(this.fpViewModel);

    // Studio environment reflection (procedural, zero external HDR)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    progress(28, 'Synthesizing procedural PBR desert textures...');
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy(), settings.textureQuality);

    // Gradient atmospheric Sky Dome (horizon amber haze → luminous midday → deep zenith)
    const skyGeo = new THREE.SphereGeometry(560, 28, 18);
    const skyCount = skyGeo.attributes.position.count;
    const skyColors = new Float32Array(skyCount * 3);
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    this.skyDome = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.scene.add(this.skyDome);

    // 3-point atmospheric desert lighting rig
    this.hemiLight = new THREE.HemisphereLight('#a8c9e0', '#8d5b34', 0.76);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffd79e', 2.05);
    this.sunLight.position.set(110, 120, 45);
    this.sunLight.castShadow = !this.isSoftwareGl && settings.shadows;
    const shadowSize = this.isSoftwareGl ? 512 : settings.graphics === 'low' ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.left = -85;
    this.sunLight.shadow.camera.right = 85;
    this.sunLight.shadow.camera.top = 85;
    this.sunLight.shadow.camera.bottom = -85;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#9ec4e0', 0.54);
    this.rimLight.position.set(-90, 45, -100);
    this.scene.add(this.rimLight);

    // Celestial bodies (Arrakis sun + solar halo + twin moons + starfield)
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(18, 18, 12),
      new THREE.MeshBasicMaterial({ color: '#fff3d4', fog: false }),
    );
    this.scene.add(this.sunDisc);

    this.sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.spiceGlow,
        color: '#ffdd9e',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        fog: false,
      }),
    );
    this.sunHalo.scale.set(150, 150, 1);
    this.scene.add(this.sunHalo);

    this.moon1 = new THREE.Mesh(
      new THREE.SphereGeometry(14, 14, 12),
      new THREE.MeshBasicMaterial({ color: '#d7c8ae', fog: false }),
    );
    this.scene.add(this.moon1);

    this.moon2 = new THREE.Mesh(
      new THREE.SphereGeometry(8.5, 14, 12),
      new THREE.MeshBasicMaterial({ color: '#b4bcc8', fog: false }),
    );
    this.scene.add(this.moon2);

    const starCount = 640;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85);
      const r = 460;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 22;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#fff7e8', size: 1.8, transparent: true, opacity: 0, fog: false }),
    );
    this.scene.add(this.starPoints);

    progress(48, 'Sculpting expanded Arrakis dunes, Shield Wall, and terrain...');
    this.buildTerrain();

    progress(66, 'Constructing Arrakeen Citadel, Spice Fields, and Sietch...');
    const arch = buildWorldArchitecture(this.scene, this.textures, this.colliders);
    this.banners = arch.banners;
    this.beaconLights = arch.beaconLights;
    this.spiceClouds = arch.spiceClouds;
    this.hawks = createDesertHawks(this.scene);

    // Floating blowing sand & spice particles
    const dustCount = this.settings.graphics === 'low' ? 180 : this.settings.graphics === 'medium' ? 320 : 520;
    this.dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 140;
      this.dustPositions[i * 3 + 1] = Math.random() * 24 + 0.5;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: this.textures.softParticle,
        color: '#f2c894',
        size: 1.55,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    this.scene.add(this.dustPoints);

    progress(80, 'Deploying Paul Atreides, NPCs, Ornithopter, and Shai-Hulud...');
    this.playerRig = createHumanoidRig({
      primaryColor: '#2a3034',
      cloakColor: '#6d5e49',
      accentColor: '#48a4c2',
      isPlayer: true,
      gender: 'male',
      skinTone: '#d4ab89',
      hairColor: '#241a15',
      eyeColor: '#465e4c',
      textures: this.textures,
    });
    this.scene.add(this.playerRig.root);

    this.thopterRig = createOrnithopterRig(this.textures);
    this.ty = getTerrainHeight(this.tx, this.tz);
    this.thopterRig.root.position.set(this.tx, this.ty, this.tz);
    this.thopterRig.root.rotation.y = this.tYaw;
    this.scene.add(this.thopterRig.root);

    this.wormRig = createSandwormRig(this.textures);
    this.wormRig.root.position.set(this.wormX, getTerrainHeight(this.wormX, this.wormZ), this.wormZ);
    this.scene.add(this.wormRig.root);

    this.buildNpcs();
    this.buildSideQuestNodes();

    // 3D objective waypoint beacon
    this.waypointMesh = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.72, 42, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#f0b254',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = 21;
    this.waypointMesh.add(beam);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.0, 24),
      new THREE.MeshBasicMaterial({ color: '#f6bf64', side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.28;
    this.waypointMesh.add(ring);
    this.scene.add(this.waypointMesh);

    this.placePlayer(0, 12, Math.PI);
    this.applyLighting();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    progress(100, 'Ready to descend to Arrakis.');
    this.lastTime = performance.now();
    this.startLoop();
  }

  private buildTerrain(): void {
    const segs = this.isSoftwareGl ? 112 : 160;
    const size = WORLD_RADIUS * 2 + 120;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const zone = getZoneAt(x, z);
      const dEdge = Math.hypot(x, z);
      if (dEdge > WORLD_RADIUS - 28) {
        col.set('#544335').offsetHSL(0, 0, Math.min(0.12, (y - 10) * 0.002));
      } else if (zone === 'rocky_mountains' || zone === 'fremen_territory') {
        col.set('#755d47').offsetHSL(0, 0, (y - 5) * 0.008);
      } else if (zone === 'imperial_outposts') {
        col.set('#625243');
      } else if (zone === 'spice_fields') {
        col.set('#d98c46').offsetHSL(0.01, 0.06, Math.sin(x * 0.05) * 0.04);
      } else if (zone === 'arrakeen') {
        col.set('#c4a882');
      } else {
        const crestTint = Math.max(-0.06, Math.min(0.08, y * 0.0075));
        const sweep = Math.sin(x * 0.02 + z * 0.015) * 0.04;
        col.set('#dba162').offsetHSL(0, -0.02, crestTint + sweep);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    // Boost repeat tiling for the expanded 800m desert so sand ripples remain crisp
    this.textures.sandColor.repeat.set(46, 46);
    this.textures.sandBump.repeat.set(46, 46);

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.sandColor,
      bumpMap: this.textures.sandBump,
      bumpScale: 0.44,
      roughness: 0.92,
      metalness: 0.03,
    });

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildNpcs(): void {
    CHARACTERS.forEach((char, idx) => {
      if (char.id === 'paul' || !char.defaultPos) return;
      const rig = createHumanoidRig({
        primaryColor: char.primaryColor,
        cloakColor: char.cloakColor,
        accentColor: char.accentColor,
        isFremen: char.role === 'fremen',
        isBaron: char.id === 'baron',
        gender: char.gender,
        skinTone: char.skinTone,
        hairColor: char.hairColor,
        eyeColor: char.eyeColor,
        hasBeard: char.hasBeard,
        longHair: char.longHair,
        headscarf: char.headscarf,
        bald: char.bald,
        textures: this.textures,
      });
      const [hx, hz] = char.defaultPos;
      const hy = getTerrainHeight(hx, hz) + (char.id === 'baron' ? 1.2 : 0);
      rig.root.position.set(hx, hy, hz);
      rig.root.rotation.y = Math.atan2(-hx, 12 - hz);
      this.scene.add(rig.root);

      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: char.role === 'enemy' ? '#df5a3a' : '#f2bd59' }),
      );
      marker.position.set(0, 3.0, 0);
      marker.visible = false;
      rig.root.add(marker);

      this.npcs.push({
        id: char.id,
        name: char.name,
        rig,
        homeX: hx,
        homeZ: hz,
        x: hx,
        z: hz,
        yaw: rig.root.rotation.y,
        phase: idx * 1.3,
        isBaron: char.id === 'baron',
        marker,
      });
    });
  }

  private buildSideQuestNodes(): void {
    SIDE_QUESTS.forEach((sq) => {
      const g = new THREE.Group();
      const y = getTerrainHeight(sq.x, sq.z);
      g.position.set(sq.x, y, sq.z);

      const color = sq.kind === 'spice_cache' ? '#ea9b3a' : sq.kind === 'water_cache' ? '#4db8dc' : '#e05b3f';
      const crate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.72, 1.1, 8),
        new THREE.MeshStandardMaterial({ color: '#39322b', roughness: 0.65, metalness: 0.45 }),
      );
      crate.position.y = 0.55;
      crate.castShadow = true;
      g.add(crate);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.35, 0),
        new THREE.MeshBasicMaterial({ color }),
      );
      beacon.position.y = 1.65;
      g.add(beacon);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.45, 20),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;
      g.add(ring);

      this.scene.add(g);
      this.sideNodes.push({
        id: sq.id,
        x: sq.x,
        z: sq.z,
        kind: sq.kind,
        rewardSpice: sq.rewardSpice,
        rewardWater: sq.rewardWater,
        title: sq.title,
        mesh: g,
        collected: false,
      });
    });
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.lastTime = performance.now();
    this.startLoop();
  };

  private handleResize = (): void => {
    if (!this.container || this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyResolution();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.mode !== 'playing') return;
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    } else if (e.code === 'KeyJ') {
      this.triggerAttack();
    } else if (e.code === 'KeyL' || e.code === 'KeyC') {
      this.triggerDodge();
    } else if (e.code === 'KeyE' || e.code === 'KeyF') {
      this.triggerInteract();
    } else if (e.code === 'KeyO') {
      this.toggleThopter();
    } else if (e.code === 'KeyV') {
      this.toggleCockpitView();
    } else if (e.code === 'KeyQ') {
      this.toggleCrouch();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private applyResolution(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const baseRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const presetCap = this.settings.graphics === 'low' ? 0.75 : this.settings.graphics === 'medium' ? 0.9 : 1;
    this.renderer.setPixelRatio(Math.max(0.6, baseRatio * this.settings.resolutionScale * presetCap));
    this.renderer.setSize(w, h, false);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings, difficulty: 'story' };
    this.audio.updateSettings(this.settings);
    this.renderer.toneMappingExposure = 1.08 * settings.brightness;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.shadows;
    this.sunLight.castShadow = !this.isSoftwareGl && settings.shadows;
    this.camera.far = Math.max(540, settings.drawDistance + 260);
    this.camera.updateProjectionMatrix();
    this.applyResolution();
  }

  public setMode(mode: 'menu' | 'playing' | 'paused' | 'dialogue' | 'ending'): void {
    this.mode = mode;
    if (mode !== 'playing') {
      this.keys.clear();
      this.input.moveX = 0;
      this.input.moveY = 0;
      this.input.turnLook = 0;
      this.input.block = false;
      this.input.sprint = false;
      this.input.ascend = 0;
      this.fpViewModel.visible = false;
    }
    if (mode === 'playing') {
      this.audio.unlock();
      this.lastTime = performance.now();
    }
  }

  public setControlInput(partial: Partial<ControlInputState>): void {
    Object.assign(this.input, partial);
  }

  public addLookDelta(dx: number, dy: number): void {
    const sens = 0.003 + (this.settings.cameraSensitivity / 100) * 0.005;
    if (this.isThopter && this.cockpitView) {
      this.cockpitLookYaw = THREE.MathUtils.clamp(this.cockpitLookYaw - dx * sens, -1.35, 1.35);
      return;
    }
    this.camYaw -= dx * sens;
    if (this.firstPerson && !this.isThopter) {
      this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * sens * 0.85, -0.78, 0.78);
    } else {
      this.camPitch = Math.max(-0.18, Math.min(0.88, this.camPitch + dy * sens * 0.75));
    }
  }

  public playClick(): void {
    this.audio.playSfx('click');
  }

  public resumeFreeRoam(): void {
    this.endingReady = false;
    this.pendingEnding = false;
    this.setMode('playing');
    this.emitHud();
  }

  public startNewGame(): void {
    this.chapter = 1;
    this.stepIndex = 0;
    this.health = 100;
    this.stamina = 100;
    this.water = 92;
    this.spice = 0;
    this.collectiblesFound.clear();
    this.sideQuestsDone.clear();
    this.playtimeSeconds = 0;
    this.isThopter = false;
    this.cockpitView = false;
    this.isDead = false;
    this.endingReady = false;
    this.pendingEnding = false;
    this.wormThreat = 0;
    this.wormBreaching = false;
    this.stormIntensity = 0.08;
    this.targetStorm = 0.08;
    this.relationships = { leto: 60, jessica: 70, duncan: 65, gurney: 60, kynes: 45, stilgar: 25, chani: 30 };
    this.clearEnemies();
    this.sideNodes.forEach((n) => {
      n.collected = false;
      n.mesh.visible = true;
    });
    this.tx = -12;
    this.tz = 4;
    this.ty = getTerrainHeight(this.tx, this.tz);
    this.thopterRig.root.position.set(this.tx, this.ty, this.tz);
    this.placePlayer(0, 12, Math.PI);
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.showChapterCard(1);
    this.onChapterAdvanced(1);
    this.syncStepSetup();
    this.emitHud();
  }

  public restartCurrentMission(): void {
    this.health = 100;
    this.stamina = 100;
    this.water = Math.max(this.water, 75);
    this.isDead = false;
    this.wormBreaching = false;
    this.wormThreat = 0;
    this.stepIndex = 0;
    this.clearEnemies();
    if (this.chapter === 1) this.placePlayer(0, 12, Math.PI);
    else if (this.chapter === 2) this.placePlayer(14, -4, -0.8);
    else if (this.chapter === 3) this.placePlayer(62, -76, 1.4);
    else if (this.chapter === 4) this.placePlayer(10, 4, -1.4);
    else if (this.chapter === 5) this.placePlayer(0, 18, Math.PI);
    else if (this.chapter === 6) this.placePlayer(-42, -10, 1.5);
    else this.placePlayer(-84, -118, 0.8);
    this.isThopter = false;
    this.cockpitView = false;
    this.showChapterCard(this.chapter);
    this.syncStepSetup();
    this.pushNotification(`Restarted ${CHAPTERS[this.chapter - 1]?.title ?? 'Mission'}`);
    this.emitHud();
  }

  public fastTravel(x: number, z: number, label: string): void {
    this.isThopter = false;
    this.cockpitView = false;
    this.clearEnemiesIfFar();
    this.placePlayer(x, z, 0);
    this.tx = x - 8;
    this.tz = z + 4;
    this.ty = getTerrainHeight(this.tx, this.tz);
    this.thopterRig.root.position.set(this.tx, this.ty, this.tz);
    this.audio.playSfx('chapter');
    this.pushNotification(`Arrived at ${label}`);
    this.emitHud();
  }

  public applySaveSnapshot(save: SaveSlotData): void {
    this.chapter = Math.min(7, Math.max(1, save.chapter));
    this.stepIndex = Math.max(0, save.stepIndex);
    this.health = save.health;
    this.water = save.water;
    this.spice = save.spice;
    this.playtimeSeconds = save.playtimeSeconds || 0;
    this.collectiblesFound = new Set(save.collectiblesFound || []);
    this.sideQuestsDone = new Set(save.sideQuestsDone || []);
    this.relationships = { ...this.relationships, ...(save.relationships || {}) };
    this.timeOfDay = typeof save.timeOfDay === 'number' ? save.timeOfDay : 0.34;
    this.isThopter = Boolean(save.isThopter);
    this.tx = save.thopterPos?.[0] ?? -12;
    this.ty = save.thopterPos?.[1] ?? getTerrainHeight(-12, 4);
    this.tz = save.thopterPos?.[2] ?? 4;
    this.thopterRig.root.position.set(this.tx, this.ty, this.tz);
    this.placePlayer(save.playerPos[0], save.playerPos[2], save.playerYaw);
    this.py = save.playerPos[1];
    this.isDead = false;
    this.sideNodes.forEach((n) => {
      n.collected = this.sideQuestsDone.has(n.id);
      n.mesh.visible = !n.collected;
    });
    this.clearEnemies();
    this.syncStepSetup();
    this.pushNotification(`Loaded ${save.label}`);
    this.emitHud();
  }

  public getSaveSnapshot(slotId: string, label: string): SaveSlotData {
    return {
      slotId,
      label,
      timestamp: Date.now(),
      chapter: this.chapter,
      stepIndex: this.stepIndex,
      playerPos: [this.px, this.py, this.pz],
      playerYaw: this.pYaw,
      health: Math.round(this.health),
      water: Math.round(this.water),
      spice: Math.round(this.spice),
      collectiblesFound: Array.from(this.collectiblesFound),
      sideQuestsDone: Array.from(this.sideQuestsDone),
      relationships: { ...this.relationships },
      playtimeSeconds: Math.floor(this.playtimeSeconds),
      zone: getZoneAt(this.px, this.pz),
      isThopter: this.isThopter,
      thopterPos: [this.tx, this.ty, this.tz],
      timeOfDay: this.timeOfDay,
    };
  }

  public completeDialogueOutcome(
    npcId: string,
    trustChanges: { npcId: string; amount: number }[],
    rewardSpice: number,
    rewardWater: number,
  ): void {
    trustChanges.forEach((t) => {
      this.relationships[t.npcId] = Math.min(100, Math.max(0, (this.relationships[t.npcId] ?? 50) + t.amount));
    });
    if (rewardSpice > 0) this.spice += rewardSpice;
    if (rewardWater > 0) this.water = Math.min(100, this.water + rewardWater);

    const step = this.getCurrentStep();
    if (step && step.type === 'talk' && step.npcId === npcId) {
      this.advanceStep();
    }
    this.setMode('playing');
    if (this.pendingEnding) {
      this.pendingEnding = false;
      this.endingReady = true;
      this.onUnlockAchievement('fremen_welcome');
      this.setMode('ending');
    }
    this.emitHud();
  }

  public showSubtitle(speaker: string, text: string, duration = 3.2): void {
    if (!this.settings.subtitles) return;
    this.subtitleSpeaker = speaker;
    this.subtitleText = text;
    this.subtitleTimer = duration;
    this.audio.playSfx('dialogue');
  }

  public triggerJump(): void {
    if (this.mode !== 'playing' || this.isDead || this.isThopter) return;
    if (this.grounded) {
      this.pvy = 9.2;
      this.grounded = false;
      this.audio.playSfx('jump');
    }
  }

  public toggleCrouch(): void {
    if (this.mode !== 'playing' || this.isThopter) return;
    this.isCrouching = !this.isCrouching;
    this.pushNotification(this.isCrouching ? 'Crouch enabled (Low visibility)' : 'Standing');
  }

  public triggerDodge(): void {
    if (this.mode !== 'playing' || this.isDead || this.isThopter) return;
    if (this.dodgeCooldown > 0 || this.stamina < 18) return;
    this.dodgeTimer = 0.34;
    this.dodgeCooldown = 0.72;
    this.stamina -= 18;
    this.audio.playSfx('dodge');
  }

  private spawnSparkBurst(x: number, y: number, z: number, colorHex: string, count = 14, speed = 7.5): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.sparkGlow,
        color: colorHex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y, z);
      const sz = 0.28 + Math.random() * 0.42;
      sprite.scale.set(sz, sz, 1);
      const theta = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * Math.PI * 0.65;
      const v = speed * (0.45 + Math.random() * 0.75);
      this.scene.add(sprite);
      this.combatSparks.push({
        sprite,
        vx: Math.cos(theta) * Math.cos(elev) * v,
        vy: Math.abs(Math.sin(elev)) * v + 1.8,
        vz: Math.sin(theta) * Math.cos(elev) * v,
        life: 0.26 + Math.random() * 0.28,
        maxLife: 0.54,
      });
    }
  }

  private spawnClashRing(x: number, y: number, z: number, colorHex: string, scaleStart = 0.6): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(this.camera.position);
    mesh.scale.setScalar(scaleStart);
    this.scene.add(mesh);
    this.clashRings.push({ mesh, life: 0.36, maxLife: 0.36 });
  }

  private triggerDuelBeat(caption: string, duration = 1.25, zoom = 0.65): void {
    this.duelBeatCaption = caption;
    this.duelBeatTimer = duration;
    this.duelCamZoom = Math.max(this.duelCamZoom, zoom);
  }

  public triggerAttack(): void {
    if (this.mode !== 'playing' || this.isDead || this.isThopter) return;
    if (this.attackCooldown > 0) return;

    this.comboStep = (this.comboStep % 3) + 1;
    this.comboResetTimer = 1.2;
    const isFinisher = this.comboStep === 3;
    this.attackTimer = isFinisher ? 0.42 : 0.3;
    this.attackCooldown = isFinisher ? 0.52 : 0.34;
    this.audio.playSfx('slash');

    // Subtle forward duelist step lunge
    const lunge = isFinisher ? 1.45 : 0.65;
    const [lx, lz] = resolveCircleCollisions(
      this.px + Math.sin(this.pYaw) * lunge,
      this.pz + Math.cos(this.pYaw) * lunge,
      0.72,
      this.colliders,
    );
    this.px = lx;
    this.pz = lz;

    const diffMult = this.settings.difficulty === 'story' ? 1.45 : this.settings.difficulty === 'hard' ? 0.8 : 1;
    const comboMult = isFinisher ? 1.55 : this.comboStep === 2 ? 1.2 : 1.0;
    let hitAny = false;
    let killedCaptain = false;
    let killedLast = false;

    this.enemies.forEach((enemy) => {
      if (!enemy.alive) return;
      const dx = enemy.x - this.px;
      const dz = enemy.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist <= (isFinisher ? 5.1 : 4.4)) {
        const dmg = Math.round((enemy.kind === 'captain' ? 24 : 32) * diffMult * comboMult);
        enemy.hp -= dmg;
        enemy.hitFlash = 0.28;
        hitAny = true;

        // Directional knockback impulse
        const inv = 1 / (dist || 1);
        enemy.knockVx = dx * inv * (isFinisher ? 12 : 6.5);
        enemy.knockVz = dz * inv * (isFinisher ? 12 : 6.5);
        enemy.strikePending = false;
        enemy.attackTelegraph = 0;

        // Spawn crisp 3D blade spark burst & Holtzman shield flash right between fighters
        const cx = (this.px + enemy.x) * 0.5;
        const cy = enemy.y + 1.45;
        const cz = (this.pz + enemy.z) * 0.5;
        this.spawnSparkBurst(cx, cy, cz, isFinisher ? '#ffcf70' : '#ff9f43', isFinisher ? 20 : 12, isFinisher ? 9 : 6.5);
        this.spawnClashRing(cx, cy, cz, isFinisher ? '#ffaa44' : '#57d4ff', isFinisher ? 0.85 : 0.55);

        this.screenShake = isFinisher ? 0.42 : 0.26;
        this.hitStopTimer = isFinisher ? 0.068 : 0.036;

        if (isFinisher && enemy.hp > 0) {
          this.triggerDuelBeat('SLOW-BLADE FINISHER', 0.95, 0.55);
        }

        if (enemy.hp <= 0) {
          enemy.alive = false;
          enemy.dyingTimer = 1.55;
          this.spawnSparkBurst(enemy.x, enemy.y + 1.25, enemy.z, '#e8a864', 18, 5.2);
          this.spawnSparkBurst(enemy.x, enemy.y + 0.5, enemy.z, '#c99b6a', 14, 3.8);
          this.spice += enemy.kind === 'captain' ? 160 : 55;
          this.pushNotification(`Defeated ${enemy.name} (+${enemy.kind === 'captain' ? 160 : 55} spice)`);
          if (enemy.kind === 'captain') killedCaptain = true;
          const remaining = this.enemies.filter((e) => e.alive).length;
          if (remaining === 0) killedLast = true;
        }
      }
    });

    if (killedCaptain) {
      this.triggerDuelBeat('CAPTAIN DEFEATED', 1.85, 1.0);
      this.hitStopTimer = 0.085;
    } else if (killedLast) {
      this.triggerDuelBeat('FINAL BLOW', 1.45, 0.78);
      this.hitStopTimer = 0.072;
    }

    if (hitAny) {
      this.audio.playSfx('hit');
    }
  }

  public toggleThopter(): void {
    if (this.mode !== 'playing' || this.isDead) return;
    if (this.isThopter) {
      this.isThopter = false;
      this.cockpitView = false;
      this.placePlayer(this.tx + 3.8, this.tz, this.tYaw);
      this.pushNotification('Exited ornithopter');
      this.audio.playSfx('click');
    } else {
      // Allow summoning/boarding smoothly if nearby or in open desert
      const dist = Math.hypot(this.tx - this.px, this.tz - this.pz);
      if (dist > 14) {
        this.tx = this.px;
        this.tz = this.pz;
        this.ty = getTerrainHeight(this.tx, this.tz);
        this.thopterRig.root.position.set(this.tx, this.ty, this.tz);
      }
      this.isThopter = true;
      this.tYaw = this.pYaw;
      this.tSpeed = 0;
      this.ty = Math.max(this.ty, getTerrainHeight(this.tx, this.tz) + 2.5);
      this.onUnlockAchievement('ornithopter_pilot');
      this.pushNotification('Ornithopter engaged — drag right side to steer, Ascend/Descend buttons ready');
      this.audio.playSfx('chapter');
    }
    this.emitHud();
  }

  public toggleFirstPerson(): void {
    if (this.isThopter) {
      this.cockpitView = !this.cockpitView;
      this.cockpitLookYaw = 0;
      this.pushNotification(this.cockpitView ? 'Cockpit View' : 'Third-Person Flight View');
    } else {
      this.firstPerson = !this.firstPerson;
      if (this.firstPerson) {
        this.camYaw = this.pYaw + Math.PI;
        this.fpPitch = 0;
      }
      this.pushNotification(this.firstPerson ? 'First-Person POV — Look left & right' : 'Third-Person View');
    }
    this.audio.playSfx('click');
    this.emitHud();
  }

  public toggleCockpitView(): void {
    this.toggleFirstPerson();
  }

  public triggerInteract(): void {
    if (this.mode !== 'playing' || this.isDead) return;
    // Check nearby NPCs first
    const step = this.getCurrentStep();
    let bestNpc: NpcActor | null = null;
    let bestDist = 6.5;
    for (const npc of this.npcs) {
      const d = Math.hypot(npc.x - this.px, npc.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        bestNpc = npc;
      }
    }
    if (bestNpc) {
      if (step && step.type === 'talk' && step.npcId === bestNpc.id && step.dialogueId) {
        this.audio.playSfx('click');
        this.setMode('dialogue');
        this.onOpenDialogue(step.dialogueId, bestNpc.id);
        return;
      }
      // Ambient dialogue line from NPC outside active story beat
      this.showSubtitle(bestNpc.name, `${bestNpc.name}: “Keep your stillsuit sealed and watch the horizon, Paul.”`, 3.5);
      return;
    }

    // Check side quest nodes
    for (const node of this.sideNodes) {
      if (node.collected) continue;
      if (Math.hypot(node.x - this.px, node.z - this.pz) < 6.0) {
        this.collectSideNode(node);
        return;
      }
    }

    // Otherwise toggle ornithopter if right beside it
    if (Math.hypot(this.tx - this.px, this.tz - this.pz) < 8.5) {
      this.toggleThopter();
    }
  }

  private collectSideNode(node: SideQuestNode): void {
    node.collected = true;
    node.mesh.visible = false;
    this.sideQuestsDone.add(node.id);
    this.collectiblesFound.add(node.id);
    this.spice += node.rewardSpice;
    this.water = Math.min(100, this.water + node.rewardWater);
    this.audio.playSfx('collect');
    this.pushNotification(`Collected ${node.title}: +${node.rewardSpice} spice · +${node.rewardWater}% water`);
    if (this.sideQuestsDone.size >= 3) {
      this.onUnlockAchievement('desert_scavenger');
    }
    this.emitHud();
  }

  private placePlayer(x: number, z: number, yaw: number): void {
    this.px = x;
    this.pz = z;
    this.py = getTerrainHeight(x, z);
    this.pYaw = yaw;
    this.pvy = 0;
    this.grounded = true;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;
  }

  private getCurrentStep() {
    const ch = CHAPTERS[this.chapter - 1];
    if (!ch) return null;
    return ch.steps[this.stepIndex] ?? null;
  }

  private clearEnemies(): void {
    this.enemies.forEach((e) => this.scene.remove(e.rig.root));
    this.enemies = [];
  }

  private clearEnemiesIfFar(): void {
    this.enemies.forEach((e) => {
      if (Math.hypot(e.x - this.px, e.z - this.pz) > 120) {
        this.scene.remove(e.rig.root);
        e.alive = false;
      }
    });
    this.enemies = this.enemies.filter((e) => e.alive);
  }

  private syncStepSetup(): void {
    const step = this.getCurrentStep();
    if (!step) return;
    if (typeof step.timeOfDay === 'number') {
      this.timeOfDay = step.timeOfDay;
    }
    if (step.triggerStorm) {
      this.targetStorm = 0.85;
    } else {
      this.targetStorm = Math.min(this.targetStorm, 0.25);
    }
    if (step.triggerWorm) {
      this.wormThreat = Math.max(this.wormThreat, 42);
    }
    if (step.spawnEnemies && this.enemies.filter((e) => e.alive).length === 0) {
      step.spawnEnemies.forEach((cfg, idx) => {
        const isCap = cfg.kind === 'captain';
        const isSard = cfg.kind === 'sardaukar';
        const rig = createHumanoidRig({
          primaryColor: isCap ? '#1b1a1e' : isSard ? '#c2c0b6' : '#262426',
          cloakColor: isCap ? '#5c261d' : isSard ? '#42423d' : '#1b1a1b',
          accentColor: isCap ? '#f05a30' : isSard ? '#e0b04e' : '#c23f2a',
          gender: 'male',
          hasHelmet: true,
          isHeavy: isCap,
          scale: isCap ? 1.18 : 1.0,
          textures: this.textures,
        });
        const y = getTerrainHeight(cfg.x, cfg.z);
        rig.root.position.set(cfg.x, y, cfg.z);
        this.scene.add(rig.root);
        const maxHp = isCap ? 220 : isSard ? 130 : 95;
        this.enemies.push({
          id: `e_${this.chapter}_${idx}`,
          name: isCap ? 'Harkonnen Captain' : isSard ? 'Sardaukar Trooper' : 'Harkonnen Guard',
          kind: cfg.kind,
          rig,
          x: cfg.x,
          y,
          z: cfg.z,
          yaw: 0,
          hp: maxHp,
          maxHp,
          attackCooldown: 1 + Math.random() * 0.6,
          attackTelegraph: 0,
          hitFlash: 0,
          homeX: cfg.x,
          homeZ: cfg.z,
          alive: true,
        });
      });
    }
  }

  private advanceStep(): void {
    const ch = CHAPTERS[this.chapter - 1];
    if (!ch) return;

    const prevStep = ch.steps[this.stepIndex];
    if (prevStep?.id === 'c2_collect') this.onUnlockAchievement('spice_seeker');
    if (prevStep?.id === 'c3_survive') this.onUnlockAchievement('worm_evader');
    if (prevStep?.id === 'c4_clear') this.onUnlockAchievement('outpost_breaker');
    if (prevStep?.id === 'c5_defend') this.onUnlockAchievement('fall_survivor');
    if (prevStep?.id === 'c6_storm') this.onUnlockAchievement('storm_walker');

    this.stepIndex++;
    if (this.stepIndex >= ch.steps.length) {
      if (this.chapter === 1) this.onUnlockAchievement('first_steps');
      if (this.chapter >= CHAPTERS.length) {
        this.pendingEnding = true;
        return;
      }
      this.chapter++;
      this.stepIndex = 0;
      this.onChapterAdvanced(this.chapter);
      this.showChapterCard(this.chapter);
      this.audio.playSfx('chapter');
      this.onAutoSave(this.getSaveSnapshot('auto', `Autosave · Ch. ${this.chapter}`));
    } else {
      this.audio.playSfx('collect');
      this.pushNotification('Objective updated');
    }
    this.syncStepSetup();
  }

  private showChapterCard(chapterNum: number): void {
    const ch = CHAPTERS[chapterNum - 1];
    if (!ch) return;
    this.chapterCard = { title: ch.title, subtitle: ch.subtitle, quote: ch.introQuote };
    this.chapterCardTimer = 4.2;
  }

  private pushNotification(msg: string): void {
    this.notification = msg;
    this.notificationTimer = 3.6;
  }

  private applyLighting(): void {
    const angle = this.timeOfDay * Math.PI * 2 - Math.PI * 0.5;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.15) / 0.85, 0, 1);
    const sunsetFactor = Math.exp(-Math.pow((sunY - 0.12) / 0.25, 2));

    const daySky = new THREE.Color('#e2be91');
    const sunsetSky = new THREE.Color('#c87e4d');
    const nightSky = new THREE.Color('#131b2b');
    const stormColor = new THREE.Color('#b06f35');

    const horizonCol = nightSky.clone().lerp(daySky, dayFactor).lerp(sunsetSky, sunsetFactor * 0.78);
    horizonCol.lerp(stormColor, this.stormIntensity * 0.78);

    const zenithDay = new THREE.Color('#5a86b3');
    const zenithSunset = new THREE.Color('#513f61');
    const zenithNight = new THREE.Color('#090d18');
    const zenithCol = zenithNight.clone().lerp(zenithDay, dayFactor).lerp(zenithSunset, sunsetFactor * 0.6);
    zenithCol.lerp(stormColor, this.stormIntensity * 0.7);

    // Update sky dome vertex gradient
    const skyPos = this.skyDome.geometry.attributes.position;
    const skyColAttr = this.skyDome.geometry.attributes.color;
    const tmpCol = new THREE.Color();
    for (let i = 0; i < skyPos.count; i++) {
      const yNorm = THREE.MathUtils.clamp((skyPos.getY(i) / 560 + 0.08) / 0.85, 0, 1);
      tmpCol.copy(horizonCol).lerp(zenithCol, Math.pow(yNorm, 0.65));
      skyColAttr.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
    }
    skyColAttr.needsUpdate = true;

    this.scene.background = horizonCol;
    this.fog.color.copy(horizonCol);
    this.fog.density = 0.0024 + (1 - dayFactor) * 0.0008 + this.stormIntensity * 0.009;

    this.sunLight.intensity = 0.28 + dayFactor * 1.92 * (1 - this.stormIntensity * 0.45);
    this.sunLight.color.set('#ffe0a8').lerp(new THREE.Color('#ff8e47'), sunsetFactor * 0.72);
    this.hemiLight.intensity = 0.36 + dayFactor * 0.5;
    this.hemiLight.color.set('#7aa2cc').lerp(new THREE.Color('#c2d9ee'), dayFactor);

    // Sun, solar glare halo & twin moons anchored relative to player
    const anchorX = this.isThopter ? this.tx : this.px;
    const anchorZ = this.isThopter ? this.tz : this.pz;
    this.skyDome.position.set(anchorX, 0, anchorZ);
    this.sunLight.position.set(anchorX + sunX * 140, Math.max(22, sunY * 165), anchorZ + 65);
    this.sunLight.target.position.set(anchorX, 0, anchorZ);

    const sx = anchorX + sunX * 370;
    const sy = sunY * 310 + 30;
    const sz = anchorZ - 210;
    this.sunDisc.position.set(sx, sy, sz);
    this.sunDisc.visible = sunY > -0.18;
    this.sunHalo.position.set(sx, sy, sz);
    this.sunHalo.visible = sunY > -0.15;
    this.sunHalo.material.opacity = (0.35 + dayFactor * 0.38) * (1 - this.stormIntensity * 0.5);

    this.moon1.position.set(anchorX - 280, 175, anchorZ - 290);
    this.moon2.position.set(anchorX - 180, 225, anchorZ - 315);
    (this.starPoints.material as THREE.PointsMaterial).opacity = THREE.MathUtils.clamp(1 - dayFactor * 1.4, 0, 0.88);
    this.starPoints.position.set(anchorX, 0, anchorZ);

    // Lanterns brighten at dusk/night
    this.beaconLights.forEach((l) => {
      l.intensity = 26 + (1 - dayFactor) * 56;
    });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      this.elapsed += dt;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private update(dt: number): void {
    // Animate fluttering banners & soaring desert hawks always
    for (let i = 0; i < this.banners.length; i++) {
      this.banners[i].rotation.y = Math.sin(this.elapsed * (2.4 + this.stormIntensity * 4) + i) * (0.18 + this.stormIntensity * 0.25);
    }
    this.hawks.forEach((h) => {
      h.angle += h.speed * dt;
      h.group.position.set(Math.cos(h.angle) * h.radius, h.height + Math.sin(this.elapsed * 0.8 + h.radius) * 2.5, Math.sin(h.angle) * h.radius);
      h.group.rotation.y = -h.angle;
      const flap = Math.sin(this.elapsed * 5 + h.radius) * 0.2;
      h.wingL.rotation.z = flap;
      h.wingR.rotation.z = -flap;
    });

    // Blowing sand particles around focus point
    const fx = this.mode === 'menu' ? 0 : this.isThopter ? this.tx : this.px;
    const fz = this.mode === 'menu' ? 0 : this.isThopter ? this.tz : this.pz;
    const windSpeed = 8 + this.stormIntensity * 28;
    const dPos = this.dustPositions;
    for (let i = 0; i < dPos.length; i += 3) {
      dPos[i] += windSpeed * dt;
      dPos[i + 1] += Math.sin(this.elapsed * 1.4 + i) * 0.4 * dt;
      dPos[i + 2] += windSpeed * 0.28 * dt;
      if (dPos[i] > fx + 70) dPos[i] = fx - 70;
      if (dPos[i] < fx - 70) dPos[i] = fx + 70;
      if (dPos[i + 2] > fz + 70) dPos[i + 2] = fz - 70;
      if (dPos[i + 2] < fz - 70) dPos[i + 2] = fz + 70;
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;
    (this.dustPoints.material as THREE.PointsMaterial).opacity = 0.35 + this.stormIntensity * 0.5;

    // Subtle spice cloud shimmer
    this.spiceClouds.forEach((s, i) => {
      s.material.opacity = 0.4 + Math.sin(this.elapsed * 1.4 + i) * 0.16;
    });

    // Side quest crystals bobbing
    this.sideNodes.forEach((n, i) => {
      if (!n.collected && n.mesh.children[1]) {
        n.mesh.children[1].position.y = 1.65 + Math.sin(this.elapsed * 2.5 + i) * 0.25;
        n.mesh.children[1].rotation.y += dt * 1.4;
      }
    });

    // Dynamic cinematic cameras for non-playing states
    if (this.mode === 'menu') {
      const ang = this.elapsed * 0.11;
      const rad = 58;
      this.camera.position.set(Math.sin(ang) * rad, 24 + Math.sin(ang * 0.7) * 5, 16 + Math.cos(ang) * rad * 0.72);
      this.camera.lookAt(0, 7, 14);
      this.timeOfDay = 0.34 + Math.sin(this.elapsed * 0.04) * 0.06;
      this.stormIntensity = THREE.MathUtils.damp(this.stormIntensity, 0.14, 1.5, dt);
      this.applyLighting();
      this.waypointMesh.visible = false;
      this.audio.updateAtmosphere(dt, 0.12, 0, false, 0, false, false);
      return;
    }

    if (this.mode === 'ending') {
      const fxEnd = -106;
      const fzEnd = -134;
      const fyEnd = getTerrainHeight(fxEnd, fzEnd);
      const ang = this.elapsed * 0.18;
      this.camera.position.set(fxEnd + Math.sin(ang) * 26, fyEnd + 11 + Math.min(18, this.elapsed * 0.15), fzEnd + Math.cos(ang) * 26);
      this.camera.lookAt(fxEnd, fyEnd + 2.5, fzEnd);
      this.timeOfDay = 0.73;
      this.applyLighting();
      this.waypointMesh.visible = false;
      return;
    }

    if (this.mode === 'paused' || this.mode === 'dialogue') {
      this.audio.updateAtmosphere(dt, this.stormIntensity * 0.5, this.wormThreat * 0.5, false, 0, false, false);
      return;
    }

    // Decay duel cinema timers & update 3D spark bursts / shield clash rings
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }
    if (this.duelBeatTimer > 0) {
      this.duelBeatTimer -= dt;
      if (this.duelBeatTimer <= 0) this.duelBeatCaption = null;
    }
    this.duelCamZoom = THREE.MathUtils.damp(this.duelCamZoom, 0, 3.2, dt);

    for (let i = this.combatSparks.length - 1; i >= 0; i--) {
      const sp = this.combatSparks[i];
      sp.life -= dt;
      sp.vy -= 14 * dt;
      sp.sprite.position.x += sp.vx * dt;
      sp.sprite.position.y += sp.vy * dt;
      sp.sprite.position.z += sp.vz * dt;
      sp.sprite.material.opacity = Math.max(0, sp.life / sp.maxLife);
      if (sp.life <= 0) {
        this.scene.remove(sp.sprite);
        sp.sprite.material.dispose();
        this.combatSparks.splice(i, 1);
      }
    }
    for (let i = this.clashRings.length - 1; i >= 0; i--) {
      const r = this.clashRings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.mesh.scale.setScalar(0.6 + t * 2.8);
      r.mesh.lookAt(this.camera.position);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.85);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.MeshBasicMaterial).dispose();
        this.clashRings.splice(i, 1);
      }
    }

    // Brief cinematic hit-stop freeze frame on heavy impacts & parries
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    // === ACTIVE GAMEPLAY UPDATE ===
    this.playtimeSeconds += dt;
    this.timeOfDay = (this.timeOfDay + dt * 0.0022) % 1;

    // Gentle autonomous weather shifting outside scripted storms
    this.stormCycleTimer -= dt;
    if (this.stormCycleTimer <= 0 && !this.getCurrentStep()?.triggerStorm) {
      this.stormCycleTimer = 30 + Math.random() * 25;
      this.targetStorm = Math.random() < 0.25 ? 0.55 : 0.1;
    }
    this.stormIntensity = THREE.MathUtils.damp(this.stormIntensity, this.targetStorm, 0.65, dt);
    this.applyLighting();

    if (this.notificationTimer > 0) {
      this.notificationTimer -= dt;
      if (this.notificationTimer <= 0) this.notification = null;
    }
    if (this.chapterCardTimer > 0) {
      this.chapterCardTimer -= dt;
      if (this.chapterCardTimer <= 0) this.chapterCard = null;
    }
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.subtitleText = null;
        this.subtitleSpeaker = null;
      }
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 1.4);

    // Passive stillsuit water drain on foot in heat
    if (!this.isThopter && !this.isDead) {
      const zone = getZoneAt(this.px, this.pz);
      const drain = zone === 'great_sand_sea' || zone === 'spice_fields' ? 0.18 : 0.06;
      this.water = Math.max(12, this.water - drain * dt);
    }

    if (!this.isDead) {
      if (this.isThopter) {
        this.updateOrnithopter(dt);
      } else {
        this.updatePlayerOnFoot(dt);
      }
    }

    this.updateNpcs(dt);
    this.updateEnemies(dt);
    this.updateSandworm(dt);
    this.updateObjectives();
    this.updateCamera(dt);

    const inCombat = this.enemies.some((e) => e.alive && Math.hypot(e.x - this.px, e.z - this.pz) < 28);
    this.audio.updateAtmosphere(dt, this.stormIntensity, this.wormThreat, this.isThopter, this.tSpeed, inCombat, true);

    // Autosave every 45s
    this.autosaveAccum += dt;
    if (this.autosaveAccum >= 45) {
      this.autosaveAccum = 0;
      this.onAutoSave(this.getSaveSnapshot('auto', `Autosave · Ch. ${this.chapter}`));
    }

    // Throttled HUD emission (~15Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.066) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private getCombinedMoveInput(): [number, number] {
    let mx = this.input.moveX;
    let my = this.input.moveY;
    if (this.keys.has('KeyA')) mx -= 1;
    if (this.keys.has('KeyD')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return [mx, my];
  }

  private getTurnLookInput(): number {
    let turn = this.input.turnLook ?? 0;
    if (this.keys.has('ArrowLeft')) turn -= 1;
    if (this.keys.has('ArrowRight')) turn += 1;
    return THREE.MathUtils.clamp(turn, -1, 1);
  }

  private updatePlayerOnFoot(dt: number): void {
    // Smooth button / arrow-key look left & right
    const turn = this.getTurnLookInput();
    if (turn !== 0) {
      const turnSpeed = 1.65 + (this.settings.cameraSensitivity / 100) * 1.3;
      this.camYaw -= turn * turnSpeed * dt;
    }

    this.playerRig.root.visible = !this.firstPerson;

    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.dodgeTimer > 0) this.dodgeTimer -= dt;
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;

    this.isBlocking = this.input.block || this.keys.has('KeyK');
    const sprinting = (this.input.sprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.isCrouching && !this.isBlocking && this.stamina > 4;

    const [mx, my] = this.getCombinedMoveInput();
    const hasMove = Math.hypot(mx, my) > 0.06;

    // Camera-relative planar basis
    _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

    let wishX = _camForward.x * my + _camRight.x * mx;
    let wishZ = _camForward.z * my + _camRight.z * mx;
    const wishLen = Math.hypot(wishX, wishZ);
    if (this.firstPerson) {
      // Keep body facing aligned with first-person look direction
      this.pYaw = this.camYaw + Math.PI;
      if (wishLen > 0.001) {
        wishX /= wishLen;
        wishZ /= wishLen;
      }
    } else if (wishLen > 0.001) {
      wishX /= wishLen;
      wishZ /= wishLen;
      const targetYaw = Math.atan2(wishX, wishZ);
      let diff = targetYaw - this.pYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pYaw += diff * Math.min(1, dt * 11);
    }

    const baseSpeed = this.isCrouching ? 4.4 : this.isBlocking ? 4.8 : sprinting ? 14.5 : 9.2;
    const moveSpeed = this.dodgeTimer > 0 ? 19.5 : baseSpeed;

    if (hasMove || this.dodgeTimer > 0) {
      const dx = (this.dodgeTimer > 0 && !hasMove ? Math.sin(this.pYaw) : wishX) * moveSpeed * dt;
      const dz = (this.dodgeTimer > 0 && !hasMove ? Math.cos(this.pYaw) : wishZ) * moveSpeed * dt;
      const [nx, nz] = resolveCircleCollisions(this.px + dx, this.pz + dz, 0.72, this.colliders);
      this.px = nx;
      this.pz = nz;
      this.speed = moveSpeed;
      if (sprinting && this.dodgeTimer <= 0) {
        this.stamina = Math.max(0, this.stamina - 16 * dt);
      }
    } else {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 12, dt);
    }

    if (!sprinting && this.dodgeTimer <= 0) {
      this.stamina = Math.min(100, this.stamina + 20 * dt);
    }

    // Gravity & terrain height grounding
    const groundY = getTerrainHeight(this.px, this.pz);
    this.pvy -= 24 * dt;
    this.py += this.pvy * dt;
    if (this.py <= groundY) {
      this.py = groundY;
      this.pvy = 0;
      this.grounded = true;
    }

    // Check auto-collect of side quest nodes if walking directly onto them
    for (const node of this.sideNodes) {
      if (!node.collected && Math.hypot(node.x - this.px, node.z - this.pz) < 3.4) {
        this.collectSideNode(node);
      }
    }

    // Apply transform & skeletal limb animation
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    this.playerRig.bodyPivot.position.y = this.isCrouching ? -0.32 : this.dodgeTimer > 0 ? -0.25 : 0;
    this.playerRig.bodyPivot.rotation.x = this.dodgeTimer > 0 ? 0.52 : this.isCrouching ? 0.24 : 0;

    if (hasMove && this.grounded) {
      const freq = sprinting ? 12 : 7.5;
      this.walkPhase += dt * freq;
      const swing = Math.sin(this.walkPhase) * (sprinting ? 0.65 : 0.42);
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.leftArm.rotation.x = -swing * 0.6;
      if (this.attackTimer <= 0) this.playerRig.rightArm.rotation.x = swing * 0.5;
      this.playerRig.cloak.rotation.x = 0.22 + (sprinting ? 0.3 : 0.1) + Math.sin(this.elapsed * 5) * 0.08;

      this.stepSoundTimer -= dt;
      if (this.stepSoundTimer <= 0) {
        this.stepSoundTimer = sprinting ? 0.28 : 0.42;
        this.audio.playSfx('step');
      }
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 10, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 10, dt);
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, 0, 10, dt);
      this.playerRig.cloak.rotation.x = 0.12 + this.stormIntensity * 0.45 + Math.sin(this.elapsed * 3) * 0.07;
    }

    // 3-Hit Combo Sword Slash & Slow-Blade Thrust animation
    if (this.attackTimer > 0) {
      const maxDur = this.comboStep === 3 ? 0.42 : 0.3;
      const t = 1 - this.attackTimer / maxDur;
      if (this.comboStep === 1) {
        this.playerRig.rightArm.rotation.x = -1.65 + t * 2.7;
        this.playerRig.rightArm.rotation.z = -0.65 + t * 1.25;
      } else if (this.comboStep === 2) {
        this.playerRig.rightArm.rotation.x = -1.25 + t * 2.2;
        this.playerRig.rightArm.rotation.z = 0.72 - t * 1.45;
      } else {
        this.playerRig.rightArm.rotation.x = -1.85 + Math.sin(t * Math.PI) * 0.65;
        this.playerRig.rightArm.rotation.z = 0.1;
        this.playerRig.bodyPivot.rotation.x = Math.sin(t * Math.PI) * 0.34;
      }
    } else if (this.isBlocking) {
      this.playerRig.rightArm.rotation.x = -1.1;
      this.playerRig.rightArm.rotation.z = 0.5;
    } else {
      this.playerRig.rightArm.rotation.z = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.z, 0, 10, dt);
    }

    // Natural standing breathing animation
    if (!hasMove && !this.isCrouching) {
      this.playerRig.bodyPivot.scale.y = 1 + Math.sin(this.elapsed * 2.2) * 0.012;
    } else {
      this.playerRig.bodyPivot.scale.y = 1;
    }

    // Holtzman shield shimmer
    const shieldMat = this.playerRig.shieldSphere.material as THREE.MeshBasicMaterial;
    const targetShield = this.isBlocking ? 0.28 : this.damageFlash > 0 ? 0.45 : 0;
    shieldMat.opacity = THREE.MathUtils.damp(shieldMat.opacity, targetShield, 12, dt);
  }

  private updateOrnithopter(dt: number): void {
    this.playerRig.root.visible = false;
    const [mx, my] = this.getCombinedMoveInput();

    // Smooth responsive flight controls
    if (Math.abs(mx) > 0.05) {
      this.tYaw -= mx * 1.65 * dt;
      this.tRoll = THREE.MathUtils.damp(this.tRoll, -mx * 0.42, 6, dt);
    } else {
      this.tRoll = THREE.MathUtils.damp(this.tRoll, 0, 5, dt);
    }

    const boost = this.input.sprint || this.keys.has('ShiftLeft') ? 46 : 32;
    const targetSpeed = my > 0.05 ? boost : my < -0.05 ? -10 : 8;
    this.tSpeed = THREE.MathUtils.damp(this.tSpeed, targetSpeed, 2.8, dt);

    let climb = this.input.ascend;
    if (this.keys.has('Space') || this.keys.has('KeyR')) climb = 1;
    if (this.keys.has('KeyQ') || this.keys.has('KeyC')) climb = -1;

    this.tx -= Math.sin(this.tYaw) * this.tSpeed * dt;
    this.tz -= Math.cos(this.tYaw) * this.tSpeed * dt;
    this.ty += climb * 16 * dt;

    // Keep inside mountain perimeter
    const d = Math.hypot(this.tx, this.tz);
    if (d > WORLD_RADIUS - 18) {
      this.tx = (this.tx / d) * (WORLD_RADIUS - 18);
      this.tz = (this.tz / d) * (WORLD_RADIUS - 18);
    }

    const minY = getTerrainHeight(this.tx, this.tz) + 2.4;
    this.ty = Math.max(minY, Math.min(82, this.ty));
    this.tPitch = THREE.MathUtils.damp(this.tPitch, -climb * 0.16 - (this.tSpeed > 28 ? 0.08 : 0), 5, dt);

    // Sync player coordinates so map & objectives track smoothly
    this.px = this.tx;
    this.py = this.ty;
    this.pz = this.tz;
    this.pYaw = this.tYaw;
    this.speed = Math.abs(this.tSpeed);

    this.thopterRig.root.position.set(this.tx, this.ty, this.tz);
    this.thopterRig.root.rotation.order = 'YXZ';
    this.thopterRig.root.rotation.set(this.tPitch, this.tYaw, this.tRoll);
    this.thopterRig.root.visible = !this.cockpitView;

    // High-frequency dragonfly wing vibration
    const flapFreq = 18 + Math.abs(this.tSpeed) * 0.45;
    const flapAmp = 0.24;
    const f1 = Math.sin(this.elapsed * flapFreq) * flapAmp;
    const f2 = Math.sin(this.elapsed * flapFreq + 0.9) * flapAmp;
    this.thopterRig.wingFL.rotation.z = f1;
    this.thopterRig.wingFR.rotation.z = -f1;
    this.thopterRig.wingBL.rotation.z = f2;
    this.thopterRig.wingBR.rotation.z = -f2;

    // Subtle beacon blink
    this.thopterRig.beacon.visible = Math.sin(this.elapsed * 8) > 0;
  }

  private updateNpcs(dt: number): void {
    const step = this.getCurrentStep();
    const duncan = this.npcs.find((n) => n.id === 'duncan');
    const gurney = this.npcs.find((n) => n.id === 'gurney');
    const nearArrakeenDuel =
      Boolean(duncan && gurney) &&
      Math.hypot(this.px - duncan!.homeX, this.pz - duncan!.homeZ) < 42 &&
      this.mode === 'playing' &&
      !(step?.type === 'talk' && (step.npcId === 'duncan' || step.npcId === 'gurney'));

    // Ambient choreographed blade sparring duel between Duncan & Gurney
    if (nearArrakeenDuel && duncan && gurney) {
      this.sparCooldown -= dt;
      if (this.sparCooldown <= 0) {
        this.sparCooldown = 2.0 + Math.random() * 1.1;
        this.sparSwingTimer = 0.55;
        this.sparAttacker = this.sparAttacker === 'duncan' ? 'gurney' : 'duncan';
        const mx = (duncan.x + gurney.x) * 0.5;
        const my = getTerrainHeight(mx, (duncan.z + gurney.z) * 0.5) + 1.45;
        const mz = (duncan.z + gurney.z) * 0.5;
        this.spawnSparkBurst(mx, my, mz, '#ffcf70', 10, 5.2);
        this.spawnClashRing(mx, my, mz, '#53d1ff', 0.48);
      }
      if (this.sparSwingTimer > 0) this.sparSwingTimer -= dt;
    }

    this.npcs.forEach((npc) => {
      // Natural breathing & idle head movement
      npc.rig.bodyPivot.scale.y = 1 + Math.sin(this.elapsed * 2.0 + npc.phase) * 0.013;
      npc.rig.head.rotation.y = Math.sin(this.elapsed * 0.9 + npc.phase) * 0.09;

      if (nearArrakeenDuel && (npc.id === 'duncan' || npc.id === 'gurney') && duncan && gurney) {
        const other = npc.id === 'duncan' ? gurney : duncan;
        const centerAngle = this.elapsed * 0.65 + (npc.id === 'duncan' ? 0 : Math.PI);
        const cx = (duncan.homeX + gurney.homeX) * 0.5;
        const cz = (duncan.homeZ + gurney.homeZ) * 0.5;
        npc.x = cx + Math.cos(centerAngle) * 1.9;
        npc.z = cz + Math.sin(centerAngle) * 1.9;
        npc.rig.root.position.set(npc.x, getTerrainHeight(npc.x, npc.z), npc.z);
        npc.rig.root.rotation.y = Math.atan2(other.x - npc.x, other.z - npc.z);
        npc.rig.sword.visible = true;
        const swing = this.sparSwingTimer > 0 ? Math.sin((1 - this.sparSwingTimer / 0.55) * Math.PI) : 0;
        const isAtk = this.sparAttacker === npc.id;
        npc.rig.rightArm.rotation.x = isAtk ? -1.4 + swing * 2.1 : -0.95;
        npc.rig.rightArm.rotation.z = isAtk ? -0.4 + swing * 0.9 : 0.45;
        npc.rig.leftLeg.rotation.x = Math.sin(this.elapsed * 4.5) * 0.25;
        npc.rig.rightLeg.rotation.x = -Math.sin(this.elapsed * 4.5) * 0.25;
        const shMat = npc.rig.shieldSphere.material as THREE.MeshBasicMaterial;
        shMat.opacity = !isAtk && this.sparSwingTimer > 0.25 ? 0.28 : 0;
      } else if (npc.isBaron) {
        npc.rig.root.position.y = getTerrainHeight(npc.x, npc.z) + 1.2 + Math.sin(this.elapsed * 1.6 + npc.phase) * 0.25;
      } else {
        const patrol = Math.sin(this.elapsed * 0.35 + npc.phase) * 1.4;
        npc.x = npc.homeX + patrol;
        npc.rig.root.position.set(npc.x, getTerrainHeight(npc.x, npc.z), npc.z);
        npc.rig.cloak.rotation.x = 0.1 + this.stormIntensity * 0.35 + Math.sin(this.elapsed * 2.5 + npc.phase) * 0.05;
        npc.rig.rightArm.rotation.x = THREE.MathUtils.damp(npc.rig.rightArm.rotation.x, 0, 6, dt);
        const d = Math.hypot(npc.x - this.px, npc.z - this.pz);
        if (d < 12) {
          const targetYaw = Math.atan2(this.px - npc.x, this.pz - npc.z);
          npc.rig.root.rotation.y = THREE.MathUtils.damp(npc.rig.root.rotation.y, targetYaw, 4, dt);
        }
      }

      const isTarget = Boolean(step && step.type === 'talk' && step.npcId === npc.id);
      npc.marker.visible = isTarget;
      if (isTarget) {
        npc.marker.position.y = 3.0 + Math.sin(this.elapsed * 4) * 0.22;
        npc.marker.rotation.y += dt * 2.2;
      }
    });
  }

  private updateEnemies(dt: number): void {
    const step = this.getCurrentStep();
    const diffDmg = this.settings.difficulty === 'story' ? 0.55 : this.settings.difficulty === 'hard' ? 1.35 : 1.0;
    let maxAlert = 0;

    this.enemies.forEach((enemy) => {
      // Smooth dramatic collapse animation for defeated fighters
      if (!enemy.alive) {
        if (enemy.dyingTimer && enemy.dyingTimer > 0) {
          enemy.dyingTimer -= dt;
          const p = 1 - Math.max(0, enemy.dyingTimer / 1.55);
          enemy.rig.bodyPivot.rotation.x = -Math.min(1.42, p * 3.1);
          enemy.rig.bodyPivot.position.y = Math.max(-0.55, -p * 0.65);
          enemy.x += (enemy.knockVx ?? 0) * dt;
          enemy.z += (enemy.knockVz ?? 0) * dt;
          enemy.knockVx = (enemy.knockVx ?? 0) * 0.88;
          enemy.knockVz = (enemy.knockVz ?? 0) * 0.88;
          enemy.rig.root.position.set(enemy.x, getTerrainHeight(enemy.x, enemy.z), enemy.z);
          if (enemy.dyingTimer <= 0) enemy.rig.root.visible = false;
        }
        return;
      }

      // Apply lingering knockback velocity
      if (enemy.knockVx || enemy.knockVz) {
        const [kx, kz] = resolveCircleCollisions(
          enemy.x + (enemy.knockVx ?? 0) * dt,
          enemy.z + (enemy.knockVz ?? 0) * dt,
          0.75,
          this.colliders,
        );
        enemy.x = kx;
        enemy.z = kz;
        enemy.knockVx = THREE.MathUtils.damp(enemy.knockVx ?? 0, 0, 7, dt);
        enemy.knockVz = THREE.MathUtils.damp(enemy.knockVz ?? 0, 0, 7, dt);
      }

      const dx = this.px - enemy.x;
      const dz = this.pz - enemy.z;
      const dist = Math.hypot(dx, dz);

      const detectRange = this.isCrouching ? 11 : this.isThopter ? 0 : 28;
      if (dist < detectRange) {
        const alertVal = Math.min(100, Math.round((1 - dist / Math.max(1, detectRange)) * 120));
        maxAlert = Math.max(maxAlert, alertVal);

        enemy.yaw = Math.atan2(dx, dz);
        enemy.rig.root.rotation.y = enemy.yaw;
        enemy.rig.bodyPivot.scale.y = 1 + Math.sin(this.elapsed * 2.6 + enemy.homeX) * 0.015;

        if (dist > 3.25) {
          const eSpeed = enemy.kind === 'captain' ? 6.5 : 5.7;
          const [nx, nz] = resolveCircleCollisions(
            enemy.x + (dx / dist) * eSpeed * dt,
            enemy.z + (dz / dist) * eSpeed * dt,
            0.75,
            this.colliders,
          );
          enemy.x = nx;
          enemy.z = nz;
          enemy.y = getTerrainHeight(nx, nz);
          enemy.rig.root.position.set(enemy.x, enemy.y, enemy.z);

          const swing = Math.sin(this.elapsed * 8.5 + enemy.homeX) * 0.48;
          enemy.rig.leftLeg.rotation.x = swing;
          enemy.rig.rightLeg.rotation.x = -swing;
          enemy.rig.leftArm.rotation.x = -swing * 0.45;
        } else {
          // Subtle duelist circling footwork between swings
          const sDir = enemy.strafeDir ?? (enemy.homeX % 2 === 0 ? 1 : -1);
          enemy.strafeDir = sDir;
          const perpX = -dz / (dist || 1);
          const perpZ = dx / (dist || 1);
          const [sx, sz] = resolveCircleCollisions(
            enemy.x + perpX * sDir * 1.45 * dt,
            enemy.z + perpZ * sDir * 1.45 * dt,
            0.75,
            this.colliders,
          );
          enemy.x = sx;
          enemy.z = sz;
          enemy.y = getTerrainHeight(sx, sz);
          enemy.rig.root.position.set(enemy.x, enemy.y, enemy.z);

          const stepSwing = Math.sin(this.elapsed * 5 + enemy.homeX) * 0.22;
          enemy.rig.leftLeg.rotation.x = stepSwing;
          enemy.rig.rightLeg.rotation.x = -stepSwing;

          enemy.attackCooldown -= dt;
          if (enemy.attackCooldown <= 0 && !enemy.strikePending) {
            enemy.attackCooldown = enemy.kind === 'captain' ? 1.55 : 1.95;
            enemy.attackTelegraph = 0.42;
            enemy.strikePending = true;
            if (Math.random() < 0.4) enemy.strafeDir = -sDir;
          }
        }
      }

      // Readable windup telegraph -> impact resolution
      if (enemy.attackTelegraph > 0) {
        enemy.attackTelegraph -= dt;
        const windupT = 1 - enemy.attackTelegraph / 0.42;
        if (windupT < 0.72) {
          // Raise blade visibly high before cutting down
          enemy.rig.rightArm.rotation.x = -2.1 * (windupT / 0.72);
          enemy.rig.rightArm.rotation.z = -0.35;
        } else {
          enemy.rig.rightArm.rotation.x = -2.1 + ((windupT - 0.72) / 0.28) * 3.1;
          enemy.rig.rightArm.rotation.z = 0.3;
        }

        if (enemy.strikePending && enemy.attackTelegraph <= 0.1) {
          enemy.strikePending = false;
          const rawDmg = (enemy.kind === 'captain' ? 18 : enemy.kind === 'sardaukar' ? 13 : 9) * diffDmg;
          const cx = (this.px + enemy.x) * 0.5;
          const cy = enemy.y + 1.42;
          const cz = (this.pz + enemy.z) * 0.5;

          if (this.dodgeTimer > 0) {
            this.pushNotification('Dodged strike!');
          } else if (dist <= 4.1 && this.isBlocking) {
            // Dramatic Holtzman Shield Parry clash!
            this.spawnSparkBurst(cx, cy, cz, '#69e1ff', 22, 9.2);
            this.spawnSparkBurst(cx, cy, cz, '#ffd278', 12, 7.2);
            this.spawnClashRing(cx, cy, cz, '#5cd8ff', 0.9);
            this.hitStopTimer = 0.062;
            this.screenShake = 0.24;
            this.audio.playSfx('block');
            enemy.knockVx = -(dx / (dist || 1)) * 10;
            enemy.knockVz = -(dz / (dist || 1)) * 10;
            this.triggerDuelBeat('SLOW-BLADE PARRY', 1.0, 0.58);
          } else if (dist <= 4.1) {
            this.spawnSparkBurst(cx, cy, cz, '#ff8e3c', 12, 6);
            this.health = Math.max(0, this.health - rawDmg);
            this.damageFlash = 0.65;
            this.screenShake = 0.38;
            this.audio.playSfx('hurt');
            if (this.health <= 0 && !this.isDead) {
              this.isDead = true;
              this.pushNotification('You fell on Arrakis — retry from checkpoint.');
            }
          }
        }
      } else {
        enemy.rig.rightArm.rotation.x = THREE.MathUtils.damp(enemy.rig.rightArm.rotation.x, -0.55, 8, dt);
        enemy.rig.rightArm.rotation.z = THREE.MathUtils.damp(enemy.rig.rightArm.rotation.z, 0.2, 8, dt);
      }

      if (enemy.hitFlash > 0) enemy.hitFlash -= dt;
      const shMat = enemy.rig.shieldSphere.material as THREE.MeshBasicMaterial;
      shMat.opacity = enemy.hitFlash > 0 ? 0.55 : enemy.strikePending && enemy.attackTelegraph > 0.14 ? 0.22 : 0;
    });

    this.stealthAlert = THREE.MathUtils.damp(this.stealthAlert, maxAlert, 5, dt);

    if (step && step.type === 'defeat') {
      const aliveCount = this.enemies.filter((e) => e.alive).length;
      if (aliveCount === 0) {
        this.advanceStep();
      }
    }
  }

  private updateSandworm(dt: number): void {
    const onRock = isOnSolidRock(this.px, this.pz) || this.isThopter;
    const step = this.getCurrentStep();
    const forceWorm = Boolean(step?.triggerWorm);

    if (!this.wormBreaching) {
      if (!onRock && (this.speed > 5 || forceWorm)) {
        this.wormThreat = Math.min(100, this.wormThreat + (forceWorm ? 16 : 9) * dt);
      } else {
        this.wormThreat = Math.max(0, this.wormThreat - 14 * dt);
      }

      // Smooth subsurface circling ridge in the Great Sand Sea
      this.wormAngle += dt * 0.35;
      this.wormX = this.px + Math.cos(this.wormAngle) * (42 - (this.wormThreat / 100) * 18);
      this.wormZ = this.pz + Math.sin(this.wormAngle) * (42 - (this.wormThreat / 100) * 18);
      const wy = getTerrainHeight(this.wormX, this.wormZ);
      this.wormRig.root.position.set(this.wormX, wy, this.wormZ);
      this.wormRig.root.rotation.y = -this.wormAngle;
      this.wormRig.segments.forEach((seg, i) => {
        seg.position.y = this.wormThreat > 45 ? Math.sin(this.elapsed * 4 - i * 0.5) * 1.4 - 4.5 : -14;
      });
      const ringMat = this.wormRig.dustRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = this.wormThreat > 35 ? 0.35 + Math.sin(this.elapsed * 6) * 0.15 : 0;
      this.wormRig.dustRing.scale.setScalar(0.8 + (this.wormThreat / 100) * 1.1);

      if (this.wormThreat >= 99) {
        this.wormBreaching = true;
        this.wormTimer = 5.4;
        this.wormEruptPos.set(this.px + Math.sin(this.pYaw) * 16, getTerrainHeight(this.px, this.pz), this.pz + Math.cos(this.pYaw) * 16);
        this.audio.playSfx('worm_roar');
        this.screenShake = 0.85;
        this.pushNotification('SHAI-HULUD! Reach solid rock immediately!');
      }
    } else {
      this.wormTimer -= dt;
      const p = 1 - Math.max(0, this.wormTimer / 5.4);
      const arc = Math.sin(p * Math.PI);
      this.wormRig.root.position.set(this.wormEruptPos.x, this.wormEruptPos.y, this.wormEruptPos.z);
      this.wormRig.root.lookAt(this.px, this.py, this.pz);
      this.wormRig.segments.forEach((seg, i) => {
        const wave = Math.sin(p * Math.PI - i * 0.11);
        seg.position.set(Math.sin(this.elapsed * 3 + i * 0.4) * 0.9, Math.max(-16, wave * 28 - i * 1.6), -i * 2.1);
        seg.rotation.x = -wave * 0.75;
      });
      const ringMat = this.wormRig.dustRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = arc * 0.7;
      this.wormRig.dustRing.scale.setScalar(1.4 + arc * 1.4);

      if (!onRock && Math.hypot(this.px - this.wormEruptPos.x, this.pz - this.wormEruptPos.z) < 11 && arc > 0.6) {
        this.health = Math.max(0, this.health - 28 * dt);
        this.damageFlash = 0.6;
        if (this.health <= 0 && !this.isDead) {
          this.isDead = true;
          this.pushNotification('Swallowed by Shai-Hulud — retry from checkpoint.');
        }
      }

      if (this.wormTimer <= 0) {
        this.wormBreaching = false;
        this.wormThreat = 15;
      }
    }
  }

  private updateObjectives(): void {
    const step = this.getCurrentStep();
    if (!step) {
      this.waypointMesh.visible = false;
      return;
    }

    const [tx, tz] = step.targetPos;
    const ty = getTerrainHeight(tx, tz);
    this.waypointMesh.visible = step.type !== 'talk';
    this.waypointMesh.position.set(tx, ty, tz);

    const dist = Math.hypot(this.px - tx, this.pz - tz);
    if ((step.type === 'reach' || step.type === 'collect' || step.type === 'stealth_reach' || step.type === 'fly') && dist <= step.radius) {
      if (step.type === 'collect') {
        this.spice += 150;
        this.pushNotification('Collected raw melange sample (+150 spice)');
      }
      this.advanceStep();
    }
  }

  private updateCamera(dt: number): void {
    if (this.isThopter && this.cockpitView) {
      // Allow looking left & right inside the glazed cockpit canopy
      const turn = this.getTurnLookInput();
      if (turn !== 0) {
        this.cockpitLookYaw = THREE.MathUtils.clamp(this.cockpitLookYaw - turn * 1.9 * dt, -1.35, 1.35);
      }
      this.fpViewModel.visible = false;
      this.camera.position.set(this.tx, this.ty + 2.15, this.tz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.tPitch * 0.7, this.tYaw + this.cockpitLookYaw, this.tRoll * 0.35);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68 + Math.min(8, this.tSpeed * 0.14), 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;

    if (this.isThopter) {
      this.fpViewModel.visible = false;
      const dist = 22;
      const desiredX = this.tx + Math.sin(this.tYaw) * dist;
      const desiredZ = this.tz + Math.cos(this.tYaw) * dist;
      const desiredY = this.ty + 8.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX + shakeX, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY + shakeY, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 6, dt);
      this.camera.lookAt(this.tx, this.ty + 2.0, this.tz);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64 + Math.min(9, this.tSpeed * 0.16), 4, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.firstPerson) {
      // True First-Person POV at eye height with subtle head-bob & Crysknife viewmodel
      const eyeH = this.isCrouching ? 1.18 : 1.74;
      const isMoving = this.speed > 1.2 && this.grounded;
      const bobY = isMoving ? Math.sin(this.walkPhase * 2) * (this.speed > 11 ? 0.055 : 0.032) : 0;
      const bobX = isMoving ? Math.cos(this.walkPhase) * 0.024 : 0;

      this.camera.position.set(this.px + shakeX * 0.45, this.py + eyeH + bobY + shakeY * 0.45, this.pz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.fpPitch, this.camYaw, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.speed > 12 ? 73 : 68, 6, dt);
      this.camera.updateProjectionMatrix();

      // Animate first-person Crysknife hand
      this.fpViewModel.visible = true;
      if (this.attackTimer > 0) {
        const t = 1 - this.attackTimer / 0.32;
        this.fpViewModel.position.set(0.36 - Math.sin(t * Math.PI) * 0.44, -0.3 + Math.sin(t * Math.PI) * 0.18, -0.58 - Math.sin(t * Math.PI) * 0.12);
        this.fpViewModel.rotation.set(0.18 + Math.sin(t * Math.PI) * 0.85, -0.22 + t * 1.4, 0.08 + t * 0.7);
      } else if (this.isBlocking) {
        this.fpViewModel.position.set(0.16, -0.22, -0.48);
        this.fpViewModel.rotation.set(-0.28, 0.55, 0.92);
      } else {
        this.fpViewModel.position.set(0.36 + bobX * 0.6, -0.34 + bobY * 0.65, -0.58);
        this.fpViewModel.rotation.set(0.18, -0.22, 0.08);
      }
      const glowMat = this.fpShieldGlow.material as THREE.MeshBasicMaterial;
      glowMat.opacity = THREE.MathUtils.damp(glowMat.opacity, this.isBlocking ? 0.16 : 0, 10, dt);
    } else {
      this.fpViewModel.visible = false;
      const dist = Math.max(4.5, this.settings.cameraDistance - this.duelCamZoom * 3.4);
      const hDist = Math.cos(this.camPitch) * dist;
      const desiredX = this.px + Math.sin(this.camYaw) * hDist;
      const desiredZ = this.pz + Math.cos(this.camYaw) * hDist;
      const minGround = getTerrainHeight(desiredX, desiredZ) + 1.4;
      const desiredY = Math.max(minGround, this.py + 2.1 + Math.sin(this.camPitch) * dist);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX + shakeX, 10, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY + shakeY, 10, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 10, dt);
      this.camera.lookAt(this.px, this.py + 1.85, this.pz);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.duelCamZoom > 0.2 ? 54 : this.speed > 12 ? 66 : 61, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const ch = CHAPTERS[this.chapter - 1];
    const step = this.getCurrentStep();
    const tx = step?.targetPos[0] ?? 0;
    const tz = step?.targetPos[1] ?? 0;
    const ty = getTerrainHeight(tx, tz) + 2.8;
    const objDist = step ? Math.round(Math.hypot(tx - this.px, tz - this.pz)) : 0;

    // Objective screen projection
    _v3.set(tx, ty, tz).project(this.camera);
    const objOnScreen = _v3.z < 1 && _v3.x >= -0.96 && _v3.x <= 0.96 && _v3.y >= -0.9 && _v3.y <= 0.9;
    const objScreenX = (_v3.x * 0.5 + 0.5) * 100;
    const objScreenY = (-_v3.y * 0.5 + 0.5) * 100;

    const targetYaw = Math.atan2(tx - this.px, tz - this.pz);
    const lookYaw = this.isThopter ? this.tYaw + Math.PI : this.camYaw + Math.PI;
    let bearing = targetYaw - lookYaw;
    while (bearing > Math.PI) bearing -= Math.PI * 2;
    while (bearing < -Math.PI) bearing += Math.PI * 2;

    // Nearby interact detection
    let nearbyNpcId: string | null = null;
    let nearbyNpcName: string | null = null;
    let nearbyInteractLabel: string | null = null;
    for (const npc of this.npcs) {
      if (Math.hypot(npc.x - this.px, npc.z - this.pz) < 6.5) {
        nearbyNpcId = npc.id;
        nearbyNpcName = npc.name;
        nearbyInteractLabel = `Talk to ${npc.name}`;
        break;
      }
    }
    if (!nearbyInteractLabel) {
      for (const node of this.sideNodes) {
        if (!node.collected && Math.hypot(node.x - this.px, node.z - this.pz) < 6.0) {
          nearbyInteractLabel = `Collect ${node.title}`;
          break;
        }
      }
    }

    // Active enemies & boss projection
    let boss: HudSnapshot['boss'] = null;
    const enemyMarkers: EnemyHudMarker[] = [];
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      if (e.kind === 'captain') boss = { name: e.name, hp: Math.max(0, Math.round(e.hp)), maxHp: e.maxHp };
      _v3b.set(e.x, e.y + 2.8, e.z).project(this.camera);
      const visible = _v3b.z < 1 && _v3b.x > -0.95 && _v3b.x < 0.95 && _v3b.y > -0.9 && _v3b.y < 0.9 && Math.hypot(e.x - this.px, e.z - this.pz) < 42;
      enemyMarkers.push({
        id: e.id,
        name: e.name,
        hp: Math.max(0, Math.round(e.hp)),
        maxHp: e.maxHp,
        isBoss: e.kind === 'captain',
        screenX: (_v3b.x * 0.5 + 0.5) * 100,
        screenY: (-_v3b.y * 0.5 + 0.5) * 100,
        visible,
      });
    });

    const zone = getZoneAt(this.px, this.pz);
    const distToThopter = Math.round(Math.hypot(this.tx - this.px, this.tz - this.pz));

    this.onHudUpdate({
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      water: Math.round(this.water),
      spice: Math.round(this.spice),
      chapter: this.chapter,
      chapterTitle: ch?.title ?? 'Arrakis',
      stepIndex: this.stepIndex,
      stepTotal: ch?.steps.length ?? 1,
      objectiveLabel: step?.label ?? 'Explore Arrakis',
      objectiveHint: step?.hint ?? '',
      objectiveDistance: objDist,
      objectiveBearing: bearing,
      objectiveScreenX: objScreenX,
      objectiveScreenY: objScreenY,
      objectiveOnScreen: objOnScreen,
      zone,
      zoneName: ZONE_NAMES[zone],
      playerX: this.px,
      playerY: this.py,
      playerZ: this.pz,
      playerYaw: this.pYaw,
      isThopter: this.isThopter,
      cockpitView: this.cockpitView,
      firstPerson: this.firstPerson,
      speed: Math.round(this.speed),
      altitude: Math.max(0, Math.round(this.ty - getTerrainHeight(this.tx, this.tz))),
      isCrouching: this.isCrouching,
      isBlocking: this.isBlocking,
      comboStep: this.comboStep,
      inCombat: this.enemies.some((e) => e.alive && Math.hypot(e.x - this.px, e.z - this.pz) < 28),
      enemiesRemaining: this.enemies.filter((e) => e.alive).length,
      stealthAlert: Math.round(this.stealthAlert),
      wormThreat: Math.round(this.wormThreat),
      wormBreaching: this.wormBreaching,
      stormIntensity: this.stormIntensity,
      timeOfDay: this.timeOfDay,
      nearbyNpcId,
      nearbyNpcName,
      nearbyInteractLabel,
      canEnterThopter: distToThopter < 16 || this.isThopter,
      distanceToThopter: distToThopter,
      collectiblesFound: this.collectiblesFound.size,
      collectiblesTotal: SIDE_QUESTS.length,
      sideQuestsDone: this.sideQuestsDone.size,
      boss,
      enemyMarkers,
      notification: this.notification,
      subtitleText: this.subtitleText,
      subtitleSpeaker: this.subtitleSpeaker,
      cinematicActive: this.chapterCard !== null || this.duelBeatTimer > 0,
      cinematicCaption: this.duelBeatCaption ?? this.chapterCard?.quote ?? null,
      playtimeSeconds: Math.floor(this.playtimeSeconds),
      isDead: this.isDead,
      damageFlash: this.damageFlash,
      thopterPos: [this.tx, this.ty, this.tz],
      relationships: { ...this.relationships },
      chapterCard: this.chapterCard,
      endingReady: this.endingReady,
      activeCollectibleIds: this.sideNodes.filter((n) => !n.collected).map((n) => n.id),
      activeSideQuestIds: this.sideNodes.filter((n) => n.collected).map((n) => n.id),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
