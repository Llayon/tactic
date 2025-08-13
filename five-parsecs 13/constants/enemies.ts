import { EnemyTemplate } from '../types';

export const ENEMY_TEMPLATES: EnemyTemplate[] = [
    {
        id: "ktharr_raider",
        ai: 'Aggressive',
        stats: { reactions: 1, speed: 5, combat: 0, toughness: 3, savvy: 0, luck: 0 },
        weapons: ['scrap_pistol', 'blade'],
        consumables: ['stim-pack'],
    },
    {
        id: 'unity_guard',
        ai: 'Tactical',
        stats: { reactions: 1, speed: 4, combat: 1, toughness: 4, savvy: 0, luck: 1 },
        weapons: ['military_rifle'],
        armor: 'combat_armor',
        consumables: [],
    },
    {
        id: 'cyber_mastiff',
        ai: 'Beast',
        stats: { reactions: 2, speed: 7, combat: 1, toughness: 3, savvy: -1, luck: 0 },
        weapons: ['power_claw'],
        consumables: [],
    },
    {
        id: 'rogue_sniper',
        ai: 'Cautious',
        stats: { reactions: 2, speed: 4, combat: 0, toughness: 2, savvy: 1, luck: 1 },
        weapons: ['marksman_rifle', 'hold_out_pistol'],
        armor: 'stealth_gear',
        consumables: [],
    },
    {
        id: 'berserker_x17',
        ai: 'Rampaging',
        stats: { reactions: 0, speed: 5, combat: 2, toughness: 5, savvy: -2, luck: 0 },
        weapons: ['shatter_axe'],
        armor: 'flex_armor',
        consumables: [],
    },
];
