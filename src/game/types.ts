export type ScreenState =
  | 'startup'
  | 'main_menu'
  | 'loading'
  | 'playing'
  | 'settings'
  | 'extras'
  | 'credits'
  | 'load_game'
  | 'ending';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type DifficultyLevel = 'story' | 'normal' | 'hard';
export type ButtonLayout = 'standard' | 'compact' | 'left_handed';
export type ZoneId =
  | 'arrakeen'
  | 'great_sand_sea'
  | 'spice_fields'
  | 'imperial_outposts'
  | 'rocky_mountains'
  | 'fremen_territory';

export interface GameSettings {
  graphics: GraphicsPreset;
  resolutionScale: number; // 0.6 to 1.0
  shadows: boolean;
  textureQuality: 'low' | 'medium' | 'high';
  effects: boolean;
  drawDistance: number; // 180 to 460
  brightness: number; // 0.8 to 1.3
  fullscreen: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  dialogueVolume: number;
  touchSensitivity: number;
  cameraSensitivity: number;
  joystickSize: 'small' | 'medium' | 'large';
  buttonLayout: ButtonLayout;
  subtitles: boolean;
  language: 'en';
  difficulty: DifficultyLevel;
  cameraDistance: number; // 7 to 14
}

export interface ObjectiveStep {
  id: string;
  label: string;
  type: 'reach' | 'talk' | 'collect' | 'defeat' | 'fly' | 'survive' | 'stealth_reach';
  targetPos: [number, number]; // x, z
  radius: number;
  npcId?: string;
  countRequired?: number;
  zone: ZoneId;
  dialogueId?: string;
  hint: string;
  spawnEnemies?: {
    x: number;
    z: number;
    kind: 'harkonnen' | 'sardaukar' | 'captain';
  }[];
  triggerWorm?: boolean;
  triggerStorm?: boolean;
  timeOfDay?: number; // 0..1 (0.25 morning, 0.5 noon, 0.72 sunset, 0.92 night)
}

export interface ChapterDefinition {
  id: number;
  title: string;
  subtitle: string;
  summary: string;
  location: string;
  introQuote: string;
  steps: ObjectiveStep[];
}

export interface DialogueChoice {
  label: string;
  nextNodeId?: string;
  trustDelta?: { npcId: string; amount: number };
  rewardSpice?: number;
  rewardWater?: number;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  role: string;
  text: string;
  choices?: DialogueChoice[];
  nextNodeId?: string;
}

export interface DialogueSequence {
  id: string;
  startNodeId: string;
  nodes: Record<string, DialogueNode>;
}

export interface CharacterProfile {
  id: string;
  name: string;
  title: string;
  faction: string;
  bio: string;
  primaryColor: string;
  cloakColor: string;
  accentColor: string;
  defaultPos?: [number, number];
  defaultZone?: ZoneId;
  role: 'ally' | 'fremen' | 'enemy' | 'imperial';
  gender: 'male' | 'female';
  skinTone: string;
  hairColor: string;
  eyeColor: string;
  hasBeard?: boolean;
  longHair?: boolean;
  headscarf?: boolean;
  bald?: boolean;
}

export interface LocationPoi {
  id: string;
  name: string;
  zone: ZoneId;
  x: number;
  z: number;
  description: string;
  unlockChapter: number;
  kind: 'settlement' | 'spice' | 'outpost' | 'mountain' | 'fremen' | 'cave';
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface SaveSlotData {
  slotId: string; // 'auto' | 'slot1' | 'slot2' | 'slot3'
  label: string;
  timestamp: number;
  chapter: number;
  stepIndex: number;
  playerPos: [number, number, number];
  playerYaw: number;
  health: number;
  water: number;
  spice: number;
  collectiblesFound: string[];
  sideQuestsDone: string[];
  relationships: Record<string, number>;
  playtimeSeconds: number;
  zone: ZoneId;
  isThopter: boolean;
  thopterPos: [number, number, number];
  timeOfDay: number;
}

export interface SideQuest {
  id: string;
  title: string;
  description: string;
  x: number;
  z: number;
  kind: 'spice_cache' | 'water_cache' | 'signal_beacon';
  rewardSpice: number;
  rewardWater: number;
}

export interface EnemyHudMarker {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  stamina: number;
  water: number;
  spice: number;
  chapter: number;
  chapterTitle: string;
  stepIndex: number;
  stepTotal: number;
  objectiveLabel: string;
  objectiveHint: string;
  objectiveDistance: number;
  objectiveBearing: number; // relative radians to camera forward
  objectiveScreenX: number;
  objectiveScreenY: number;
  objectiveOnScreen: boolean;
  zone: ZoneId;
  zoneName: string;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  isThopter: boolean;
  cockpitView: boolean;
  firstPerson: boolean;
  speed: number;
  altitude: number;
  isCrouching: boolean;
  isBlocking: boolean;
  comboStep?: number;
  inCombat: boolean;
  enemiesRemaining: number;
  stealthAlert: number; // 0..100
  wormThreat: number; // 0..100
  wormBreaching: boolean;
  stormIntensity: number; // 0..1
  timeOfDay: number;
  nearbyNpcId: string | null;
  nearbyNpcName: string | null;
  nearbyInteractLabel: string | null;
  canEnterThopter: boolean;
  distanceToThopter: number;
  collectiblesFound: number;
  collectiblesTotal: number;
  sideQuestsDone: number;
  boss: { name: string; hp: number; maxHp: number } | null;
  enemyMarkers: EnemyHudMarker[];
  notification: string | null;
  subtitleText: string | null;
  subtitleSpeaker: string | null;
  cinematicActive: boolean;
  cinematicCaption: string | null;
  playtimeSeconds: number;
  isDead: boolean;
  damageFlash: number;
  thopterPos: [number, number, number];
  relationships: Record<string, number>;
  chapterCard: { title: string; subtitle: string; quote: string } | null;
  endingReady: boolean;
  activeCollectibleIds: string[];
  activeSideQuestIds: string[];
}

export interface ControlInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive = forward)
  lookDeltaX: number;
  lookDeltaY: number;
  turnLook?: number; // -1 (left), 0, 1 (right)
  sprint: boolean;
  crouch: boolean;
  block: boolean;
  ascend: number; // -1..1 for ornithopter
}
