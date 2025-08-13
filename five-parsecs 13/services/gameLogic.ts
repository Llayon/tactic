

import { Character, CharacterStats, TableEntry, CrewType, Background, Weapon, Consumable, ProtectiveDevice, Patron, Ship, CharacterWeapon } from '../types';
import { CREW_TYPES, CHARACTER_BACKGROUNDS, PRONOUNS } from '../constants/characterCreation';
import { 
    WEAPONS,
    CONSUMABLES,
    PROTECTIVE_DEVICES,
    LOW_TECH_WEAPON_TABLE,
    MILITARY_WEAPON_TABLE,
    HIGH_TECH_WEAPON_TABLE,
    GEAR_TABLE,
    GADGET_TABLE,
} from '../constants/items';
import { SHIP_TABLE } from '../constants/ships';

/**
 * Rolls a D100.
 * @returns A number between 1 and 100.
 */
export const rollD100 = (): number => {
  return Math.floor(Math.random() * 100) + 1;
};

/**
 * Rolls a D10.
 * @returns A number between 1 and 10.
 */
export const rollD10 = (): number => {
    return Math.floor(Math.random() * 10) + 1;
};

/**
 * Rolls a D6.
 * @returns A number between 1 and 6.
 */
export const rollD6 = (): number => {
  return Math.floor(Math.random() * 6) + 1;
};

/**
 * Resolves a roll on a given random table.
 * @param table - The table to roll on.
 * @param roll - The result of the dice roll.
 * @returns The value from the table entry.
 */
export const resolveTable = <T extends { roll_range: [number, number] }>(table: T[], roll: number): T => {
  const entry = table.find(e => roll >= e.roll_range[0] && roll <= e.roll_range[1]);
  if (!entry) {
    console.warn(`No table entry found for roll ${roll}. Defaulting to first entry.`);
    return table[0];
  }
  return entry;
};

export const getWeaponById = (id: string): Weapon | undefined => WEAPONS.find(w => w.id === id);
export const getConsumableById = (id: string): Consumable | undefined => CONSUMABLES.find(c => c.id === id);
export const getProtectiveDeviceById = (id: string): ProtectiveDevice | undefined => PROTECTIVE_DEVICES.find(d => d.id === id);


export interface CampaignBonuses {
    credits: number;
    storyPoints: number;
    patrons: Patron[];
    questRumors: number;
}

/**
 * Generates a single new character with random attributes and calculates campaign bonuses from their background.
 * Gear is no longer generated here.
 */
export const generateCharacter = (): { character: Omit<Character, 'name' | 'motivation' | 'backstory'>, campaignBonuses: CampaignBonuses, savvyIncreased: boolean } => {
  const crewTypeRoll = rollD100();
  const backgroundRoll = rollD100();

  const crewTypeInfo = CREW_TYPES.find(e => crewTypeRoll >= e.range[0] && crewTypeRoll <= e.range[1])!.value;
  const background = resolveTable<Background>(CHARACTER_BACKGROUNDS, backgroundRoll);
  
  const baseStats: CharacterStats = {
    reactions: 1,
    speed: 5,
    combat: 0,
    toughness: 3,
    savvy: 0,
    luck: 1,
    ...crewTypeInfo.stats
  };
  
  let savvyIncreased = false;

  // Apply background effects
  if (background.effect) {
    const effect = background.effect.toLowerCase();
    if (effect.includes('savvy')) {
      baseStats.savvy++;
      savvyIncreased = true;
    }
    if (effect.includes('speed')) baseStats.speed++;
    if (effect.includes('toughness')) baseStats.toughness++;
    if (effect.includes('combat')) baseStats.combat++;
    if (effect.includes('reactions')) baseStats.reactions++;
  }

  // Calculate non-equipment campaign bonuses
  const campaignBonuses: CampaignBonuses = { credits: 0, storyPoints: 0, patrons: [], questRumors: 0 };
  if (background.resources) {
      const resources = background.resources.toLowerCase();
      // NOTE: Credit bonuses from background are ignored per new rules.
      if (resources.includes('patron')) {
          campaignBonuses.patrons.push({
              id: `patron_${background.id}_${Date.now()}`,
              name: `A mysterious patron from the '${background.id}' background`,
              type: 'Mysterious'
          });
      }
      if (resources.includes('story point')) {
          campaignBonuses.storyPoints++;
      }
      if (resources.includes('quest rumors')) {
          campaignBonuses.questRumors += 2;
      }
  }

  const pronouns = PRONOUNS[Math.floor(Math.random() * PRONOUNS.length)];

  const character: Omit<Character, 'name' | 'motivation' | 'backstory'> = {
    id: `char_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    classId: crewTypeInfo.id,
    pronouns,
    backgroundId: background.id,
    stats: baseStats,
    xp: 0,
    consumables: [],
    weapons: [],
    armor: undefined,
    screen: undefined,
    upgradesAvailable: 0,
    injuries: [],
    task: 'idle',
    isUnavailableForTasks: false,
    justRecovered: false,
    position: { x: 0, y: 0 },
    status: 'active',
    actionsRemaining: 0,
    actionsTaken: { move: false, combat: false, dash: false, interact: false },
    stunTokens: 0,
    currentLuck: baseStats.luck,
    activeEffects: [],
    consumablesUsedThisTurn: 0,
    deflectorFieldUsedThisBattle: false,
  };

  return { character, campaignBonuses, savvyIncreased };
};


export type EquipmentPool = {
    weapons: string[];
    armor: string[];
    screen: string[];
    consumables: string[];
}

export const generateStartingEquipment = (savvyIncreases: number): EquipmentPool => {
    const pool: EquipmentPool = { weapons: [], armor: [], screen: [], consumables: [] };
    let highTechRolls = savvyIncreases;
    
    // 3 Military weapon rolls (can be swapped for High-tech)
    for(let i = 0; i < 3; i++) {
        const table = highTechRolls > 0 ? HIGH_TECH_WEAPON_TABLE : MILITARY_WEAPON_TABLE;
        const item = resolveTable(table, rollD100()).value;
        pool.weapons.push(item.id);
        if (highTechRolls > 0) highTechRolls--;
    }

    // 3 Low-tech weapon rolls
    for(let i = 0; i < 3; i++) {
        const item = resolveTable(LOW_TECH_WEAPON_TABLE, rollD100()).value;
        pool.weapons.push(item.id);
    }
    
    // 1 Gear roll
    const gear = resolveTable(GEAR_TABLE, rollD100()).value;
    pool[gear.type === 'weapon' ? 'weapons' : gear.type === 'armor' ? 'armor' : gear.type === 'screen' ? 'screen' : 'consumables'].push(gear.id);
    
    // 1 Gadget roll
    const gadget = resolveTable(GADGET_TABLE, rollD100()).value;
    pool[gadget.type === 'weapon' ? 'weapons' : gadget.type === 'armor' ? 'armor' : gadget.type === 'screen' ? 'screen' : 'consumables'].push(gadget.id);

    return pool;
};


export const generateNewRecruit = (): Omit<Character, 'name' | 'motivation' | 'backstory'> => {
  const crewTypeRoll = rollD100();
  const crewTypeInfo = CREW_TYPES.find(e => crewTypeRoll >= e.range[0] && crewTypeRoll <= e.range[1])!.value;

  const baseStats: CharacterStats = {
    reactions: 1,
    speed: 5,
    combat: 0,
    toughness: 3,
    savvy: 0,
    luck: 1,
    ...crewTypeInfo.stats
  };
  
  const pronouns = PRONOUNS[Math.floor(Math.random() * PRONOUNS.length)];
  const charId = `char_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  const character: Omit<Character, 'name' | 'motivation' | 'backstory'> = {
    id: charId,
    classId: crewTypeInfo.id,
    pronouns,
    backgroundId: 'recruited',
    stats: baseStats,
    xp: 0,
    consumables: [],
    weapons: [{ instanceId: `w_${charId}_start`, weaponId: 'scrap_pistol' }], // Per rules, a Handgun. Using scrap_pistol as substitute.
    armor: undefined,
    screen: undefined,
    upgradesAvailable: 0,
    injuries: [],
    task: 'idle',
    isUnavailableForTasks: false,
    justRecovered: false,
    position: { x: 0, y: 0 },
    status: 'active',
    actionsRemaining: 0,
    actionsTaken: { move: false, combat: false, dash: false, interact: false },
    stunTokens: 0,
    currentLuck: baseStats.luck,
    activeEffects: [],
    consumablesUsedThisTurn: 0,
    deflectorFieldUsedThisBattle: false,
  };
  return character;
};


export const generateStartingShip = (): { ship: Ship; debt: number } => {
  const roll = rollD100();
  const shipEntry = SHIP_TABLE.find(e => roll >= e.range[0] && roll <= e.range[1])!;
  
  const debtRoll = rollD6();
  const totalDebt = shipEntry.debtBase + debtRoll;

  const ship: Ship = {
    id: shipEntry.id,
    nameKey: shipEntry.nameKey,
    hull: shipEntry.hull,
    maxHull: shipEntry.hull,
    traits: shipEntry.traits
  };

  return { ship, debt: totalDebt };
};