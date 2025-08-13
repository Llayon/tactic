

export interface GunMod {
  id: string;
}

export interface CharacterWeapon {
  instanceId: string;
  weaponId: string;
  modId?: string;
}

export interface CharacterStats {
  reactions: number;
  speed: number;
  combat: number;
  toughness: number;
  luck: number;
  savvy: number;
}

export interface Position {
  x: number;
  y: number;
}

export type ParticipantStatus = 'active' | 'stunned' | 'casualty' | 'dazed';

export interface Consumable {
  id: string;
}

export type ProtectiveDeviceTrait =
  | 'camo_cloak'
  | 'deflector_field'
  | 'battle_dress_reactions'
  | 'flak_screen_damage_reduction'
  | 'flex_armor_toughness'
  | 'frag_vest_area_save'
  | 'screen_generator_ranged_save'
  | 'stealth_gear_long_range_penalty';

export interface ProtectiveDevice {
  id: string;
  type: 'armor' | 'screen';
  savingThrow?: number;
  traits?: ProtectiveDeviceTrait[];
}

export interface ActiveEffect {
  sourceId: string;
  sourceName: string; // This can stay as it describes a temporary effect, not a core data object
  duration: number; // in rounds or turns, -1 for permanent
  statModifiers?: Partial<CharacterStats>;
  fleeFrom?: Position;
  fleeDistance?: number;
  preventMovement?: boolean;
}

export interface Injury {
    id: string;
    effect: string; // A description of the injury's effect
    recoveryTurns: number; // -1 for permanent
}

export type StatUpgrade = {
    stat: keyof CharacterStats;
    cost: number;
};

export type TaskType = 'idle' | 'search_rumors' | 'trade' | 'train' | 'heal' | 'find_patron' | 'recruit' | 'explore' | 'track_rival' | 'repair' | 'decoy_rival';

export interface Character {
  id:string;
  name: string;
  pronouns: string;
  backgroundId: string;
  motivation: string;
  classId: string;
  stats: CharacterStats;
  xp: number;
  consumables: string[];
  weapons: CharacterWeapon[];
  armor?: string; // protective device ID
  screen?: string; // protective device ID
  backstory: string;
  upgradesAvailable: number;
  injuries: Injury[];
  task: TaskType;
  isUnavailableForTasks?: boolean;
  justRecovered?: boolean;
  // Battle-specific fields
  position: Position;
  status: ParticipantStatus;
  actionsRemaining: number;
  actionsTaken: {
    move: boolean;
    combat: boolean;
    dash: boolean;
    interact: boolean;
  };
  stunTokens: number;
  currentLuck: number;
  activeEffects: ActiveEffect[];
  consumablesUsedThisTurn: number;
  deflectorFieldUsedThisBattle?: boolean;
  inoperableWeapons?: string[]; // Array of CharacterWeapon instance IDs
}

export interface Crew {
  name: string;
  members: Character[];
}

export interface LogEntry {
  key: string;
  params?: Record<string, string | number>;
  source?: 'player' | 'enemy' | 'host' | 'guest';
  traitId?: string;
}

export type CampaignLog = (string | LogEntry)[];

export interface CampaignLogEntry {
    key: string;
    params?: Record<string, string | number>;
    turn: number;
}

export type RumorType = 'quest_start' | 'location_info' | 'character_info' | 'generic';

export interface Rumor {
    id: string;
    description: string;
    type: RumorType;
}

export interface Patron {
    id: string;
    name: string;
    type: string; // e.g., 'Military', 'Corporate', 'Syndicate'
}

export interface Rival {
    id: string;
    name: string;
    status: 'active' | 'defeated';
}

export type CampaignPhase = 'upkeep' | 'actions';

export type PatronType = 'corporation' | 'local_government' | 'sector_government' | 'wealthy_individual' | 'private_organization' | 'secretive_group';
export type DangerPay = { credits: number; bonus?: 'reroll_mission_pay' };
export type TimeFrame = { turns: number | 'any'; descriptionKey: string };
export type Benefit = { id: string; nameKey: string; effectKey: string; };
export type Hazard = { id: string; nameKey: string; effectKey: string; };
export type Condition = { id: string; nameKey: string; effectKey: string; };

export interface MissionOffer {
    id: string;
    missionType: MissionType;
    patronType: PatronType;
    dangerPay: DangerPay;
    timeFrame: TimeFrame;
    benefit?: Benefit;
    hazard?: Hazard;
    condition?: Condition;
    titleKey: string;
    descriptionKey: string;
}

export interface ActiveMission extends MissionOffer {
    turnAccepted: number;
}

export interface Quest {
    id: string;
    titleKey: string;
    descriptionKey: string;
    status: 'in_progress' | 'completed';
}


export type ShipTrait = 'emergency_drives' | 'fuel_efficient' | 'fuel_hog' | 'standard_issue' | 'dodgy_drive' | 'armored';

export interface Ship {
  id: string;
  nameKey: string;
  hull: number;
  maxHull: number;
  traits: ShipTrait[];
}

export interface Campaign {
  turn: number;
  storyPoints: number;
  credits: number;
  debt: number;
  rivals: Rival[];
  patrons: Patron[];
  questRumors: Rumor[];
  log: CampaignLogEntry[];
  campaignPhase: CampaignPhase;
  jobOffers: MissionOffer[];
  activeMission: ActiveMission | null;
  activeQuest: Quest | null;
  ship: Ship | null;
  stash?: {
    weapons: CharacterWeapon[];
    armor: string[];
    screen: string[];
    consumables: string[];
  };
  patronJobsToGenerate?: number;
  locatedRivalId?: string | null;
  tasksFinalized: boolean;
}

export interface TableEntry<T> {
  range: [number, number];
  value: T;
}

export interface Background {
  id: string;
  roll_range: [number, number];
  effect: string;
  resources: string;
  starting_rolls: string[];
}

export interface CrewType {
  id: string;
  stats: Partial<CharacterStats>;
}

// --- Battle System Types ---

export type AIType = 'Aggressive' | 'Tactical' | 'Cautious' | 'Rampaging' | 'Defensive' | 'Beast' | 'Guardian';

export type AIActionPlan =
  | { type: 'move'; targetPos: Position; path: Position[] }
  | { type: 'shoot'; targetId: string, weaponId: string, isAimed: boolean }
  | { type: 'brawl'; targetId: string, weaponId?: string }
  | { type: 'interact'; targetId?: string, position?: Position }
  | { type: 'hold'; reason?: string };

export interface Weapon {
  id: string;
  range: number | 'brawl';
  shots: number;
  damage: number;
  traits: string[];
  instanceId?: string; // For effective weapon representation
  modId?: string;      // For effective weapon representation
}

export interface EnemyTemplate {
  id: string;
  stats: CharacterStats;
  ai: AIType;
  weapons: string[];
  armor?: string;
  screen?: string;
  consumables: string[];
}

export interface Enemy {
  id: string;
  name?: string; // name will be generated at runtime
  stats: CharacterStats;
  ai: AIType;
  weapons: CharacterWeapon[]; // weapon instances
  armor?: string; // protective device ID
  screen?: string; // protective device ID
  // Battle-specific fields
  position: Position;
  status: ParticipantStatus;
  actionsRemaining: number;
  actionsTaken: {
    move: boolean;
    combat: boolean;
    dash: boolean;
    interact: boolean;
  };
  stunTokens: number;
  currentLuck: number;
  activeEffects: ActiveEffect[];
  consumablesUsedThisTurn: number;
  consumables: string[];
  deflectorFieldUsedThisBattle?: boolean;
  guardedBy?: string; // ID of the figure this unit is guarding
  inoperableWeapons?: string[]; // Array of CharacterWeapon instance IDs
}

export type TerrainType = 'Linear' | 'Individual' | 'Area' | 'Field' | 'Block' | 'Interior' | 'Door';

export interface Terrain {
  id: string;
  type: TerrainType;
  name:string;
  position: Position;
  size: { width: number, height: number };
  isDifficult: boolean;
  providesCover: boolean;
  blocksLineOfSight: boolean;
  isImpassable: boolean;
  isInteractive?: boolean;
  parentId?: string;
}

export type BattleParticipant = ({ type: 'character' } & Character) | ({ type: 'enemy' } & Enemy);

export type BattlePhase = 'reaction_roll' | 'quick_actions' | 'enemy_actions' | 'slow_actions' | 'end_round' | 'battle_over';

export interface ReactionRollResult {
    roll: number;
    success: boolean;
}

export type AnimationState =
  | ({ type: 'move'; path: Position[] } & { id: string })
  | ({ type: 'shoot'; from: Position; to: Position } & { id: string })
  | null;

export type MissionType = 'Access' | 'Acquire' | 'Defend' | 'Deliver' | 'Eliminate' | 'Fight Off' | 'Move Through' | 'Patrol' | 'Protect' | 'Secure' | 'Search';

export interface PatrolPoint {
    id: string;
    visited: boolean;
}

export interface Mission {
  type: MissionType;
  titleKey: string;
  descriptionKey: string;
  status: 'in_progress' | 'success' | 'failure';
  objectivePosition?: Position;
  // State properties
  targetEnemyId?: string;
  itemCarrierId?: string | null;
  itemPosition?: Position | null;
  itemDestroyed?: boolean;
  packageDelivered?: boolean;
  accessFirstNat1?: boolean;
  patrolPoints?: PatrolPoint[];
  crewMembersExited?: number;
  vipId?: string;
  vipTurnStartInZone?: boolean;
  secureRoundsCompleted?: number;
  searchedPositions?: Position[];
  searchRadius?: number;
  eliminateTargetCanEscape?: boolean;
  [key: string]: any; // for easier updates
}

export interface Battle {
  id:string;
  participants: BattleParticipant[];
  gridSize: { width: number; height: number };
  terrain: Terrain[];
  mission: Mission;
  log: CampaignLog;
  round: number;
  phase: BattlePhase;
  quickActionOrder: string[];
  slowActionOrder: string[];
  reactionRolls: Record<string, ReactionRollResult>;
  reactionRerollsUsed: boolean;
  activeParticipantId: string | null;
  currentTurnIndex: number; // Used for both player and enemy phases
  enemyTurnOrder: string[];
  followUpState: {
    participantId: string;
    maxMove: number;
  } | null;
  // --- Multiplayer specific ---
  firstPlayerRole?: MultiplayerRole;
  activePlayerRole?: MultiplayerRole | null;
}

// --- Trait System Types ---

// Base context, contains shared data that can be mutated by handlers
export interface TraitSystemBaseContext {
  battle: Battle;
  log: LogEntry[];
  attacker: BattleParticipant;
  weapon?: Weapon;
}

// Context for the entire shooting action
export interface ShootingContext extends TraitSystemBaseContext {
  weapon: Weapon;
  target: BattleParticipant;
  isAimed: boolean;
  roll: {
    base: number;
    bonus: number;
    final: number;
    targetNumber: number;
    isHit: boolean;
    rerolledText: string;
  };
  hitsToResolve: number;
}

// Context for when a hit is confirmed and effects are applied
export interface HitContext extends TraitSystemBaseContext {
  weapon: Weapon;
  target: BattleParticipant;
  isRanged: boolean;
  hit: {
    isNegated: boolean;
    skipDamage: boolean;
    applyStunAndPushback: boolean;
  };
}

// Context for the damage calculation step
export interface DamageContext extends TraitSystemBaseContext {
    weapon: Weapon;
    target: BattleParticipant;
    damage: {
        baseRoll: number;
        weaponBonus: number;
        finalDamage: number;
        targetToughness: number;
        isLethal: boolean;
    };
}

// Context for the saving throw step
export interface SavingThrowContext extends TraitSystemBaseContext {
    weapon: Weapon;
    target: BattleParticipant;
    save: {
        device: ProtectiveDevice | null;
        baseTarget: number | null;
        finalTarget: number | null;
        roll: number;
        isSuccess: boolean;
        isBypassed: boolean;
    };
}

// Context for brawl roll resolution
export interface BrawlContext extends TraitSystemBaseContext {
    defender: BattleParticipant;
    attackerWeapon: Weapon | undefined;
    defenderWeapon: Weapon | undefined;
    attackerRoll: {
        base: number;
        bonus: number;
        final: number;
        rerolledText: string;
    };
    defenderRoll: {
        base: number;
        bonus: number;
        final: number;
        rerolledText: string;
    };
    winner: BattleParticipant | null;
    loser: BattleParticipant | null;
}

// Context for after the main action is resolved
export interface AfterActionContext extends TraitSystemBaseContext {
    weapon: Weapon;
    initialTarget: BattleParticipant;
}

// A generic type for all contexts
export type TraitContext = ShootingContext | HitContext | DamageContext | SavingThrowContext | BrawlContext | AfterActionContext;

// A handler function takes a context and modifies it
export type TraitHandler<T extends TraitContext> = (context: T) => void;

// An object containing handlers for different hooks
export interface TraitHandlers {
    onShootingRoll?: TraitHandler<ShootingContext>;
    onBrawlRoll?: TraitHandler<BrawlContext>;
    onHit?: TraitHandler<HitContext>;
    onDamageRoll?: TraitHandler<DamageContext>;
    onSavingThrow?: TraitHandler<SavingThrowContext>;
    afterAction?: TraitHandler<AfterActionContext>;
}

// A plugin encapsulates a trait's logic and its execution priority
export interface TraitPlugin {
    id: string;
    priority: number;
    hooks: TraitHandlers;
}

// The main registry is now an array of plugins
export type TraitRegistry = TraitPlugin[];


// --- Player Action System Types ---

export interface MoveActionPayload {
  characterId: string;
  position: Position;
  isDash: boolean;
}

export interface ShootActionPayload {
  characterId: string;
  targetId: string;
  weaponInstanceId: string;
  isAimed: boolean;
}

export interface BrawlActionPayload {
  characterId: string;
  targetId: string;
  weaponInstanceId?: string;
}

export interface UseConsumablePayload {
    characterId: string;
    consumableId: string;
}

export interface InteractActionPayload {
    characterId: string;
    targetId?: string; // For terrain features
    position?: Position; // For general locations
}

export interface EndTurnPayload {
  characterId: string;
}

// A discriminated union for all player actions.
// This will be used to send actions over the network in multiplayer.
export type PlayerAction =
  | { type: 'move'; payload: MoveActionPayload }
  | { type: 'shoot'; payload: ShootActionPayload }
  | { type: 'brawl'; payload: BrawlActionPayload }
  | { type: 'use_consumable'; payload: UseConsumablePayload }
  | { type: 'interact'; payload: InteractActionPayload }
  | { type: 'end_turn'; payload: EndTurnPayload }
  // follow_up_move can reuse MoveActionPayload, with isDash always being false.
  | { type: 'follow_up_move'; payload: MoveActionPayload }
  | { type: 'roll_initiative'; payload: {} }
  | { type: 'advance_phase'; payload: {} };

// --- Player Action UI State Types ---
export type PlayerActionUIState =
  | { mode: 'idle' }
  | { mode: 'move'; isDash: boolean; characterId: string; }
  | { mode: 'selectingShootWeapon'; isAimed: boolean; characterId: string; }
  | { mode: 'shoot'; isAimed: boolean; weaponInstanceId: string; characterId: string; }
  | { mode: 'selectingBrawlWeapon'; characterId: string; }
  | { mode: 'brawling'; weaponInstanceId?: string; characterId: string; }
  | { mode: 'interact'; characterId: string; }
  | { mode: 'follow_up_move'; characterId: string; };
  
// --- Multiplayer Types ---

export type MultiplayerRole = 'host' | 'guest';

export type MultiplayerMessage =
  | { type: 'CREW_SHARE'; payload: Crew }
  | { type: 'START_BATTLE'; payload: Battle }
  | { type: 'PLAYER_ACTION'; payload: PlayerAction }
  | { type: 'BATTLE_UPDATE'; payload: Battle }
  | { type: 'PING' }
  | { type: 'PONG' }
  | { type: 'REQUEST_SYNC' };

// --- Terrain Generator Types ---
export type TerrainTheme = 'Industrial' | 'Wilderness' | 'AlienRuin' | 'CrashSite';

export type FeatureType =
  // Shared
  'scatter' | 'hill' |
  // Industrial
  'large_structure' | 'industrial_cluster' | 'fenced_area' | 'landing_pad' | 'cargo_area' | 'two_structures' |
  'linear_obstacle' | 'building' | 'industrial_rubble' | 'spread_scatter' | 'open_ground_central' | 'industrial_urban_scatter' |
  // Wilderness
  'forested_hill' | 'large_swamp' | 'rock_formations_group' | 'forested_area_paths' | 'bare_hill' | 'single_ruin' |
  'dense_forest_swamp' | 'rock_formation_plants' | 'plant_cluster' | 'open_space_scattered_plants' | 'natural_linear' |
  // Alien Ruin
  'scatter_plants' | 'large_rubble_pile' | 'large_ruined_building' | 'overgrown_plaza' | 'ruined_tower_rubble' | 'large_statue_rubble' |
  'ruined_wall' | 'ruined_building' | 'partial_ruin' | 'open_space_scatter' | 'strange_statue_wreck' | 'scattered_plants_rubble' |
  // Crash Site
  'damaged_structure' | 'natural_feature_wreckage' | 'burning_forest' | 'wreckage_pile' | 'large_crater_wreckage' | 'large_crater' |
  'open_scatter_mix' | 'scattered_wreckage' | 'large_wreckage_piece' | 'crater' | 'wreckage_line' | 'open_ground_smoke';