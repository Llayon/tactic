import { TableEntry, CrewType, Background } from '../types';

export const CREW_TYPES: TableEntry<CrewType>[] = [
  { range: [1, 60], value: { id: "baseline_human", stats: { reactions: 1, speed: 5, combat: 0, toughness: 3, savvy: 0 } } },
  { range: [61, 70], value: { id: "engineer", stats: { reactions: 1, speed: 4, combat: 0, toughness: 3, savvy: 2 } } },
  { range: [71, 80], value: { id: "heavy", stats: { reactions: 0, speed: 4, combat: 1, toughness: 4, savvy: 0 } } },
  { range: [81, 90], value: { id: "scoundrel", stats: { reactions: 2, speed: 5, combat: 0, toughness: 2, savvy: 1 } } },
  { range: [91, 100], value: { id: "psionic", stats: { reactions: 1, speed: 5, combat: 0, toughness: 2, savvy: 2 } } },
];

export const CHARACTER_BACKGROUNDS: Background[] = [
    { id: "peaceful_high_tech", roll_range: [1, 4], effect: "+1 Savvy", resources: "1-6 credits", starting_rolls: [] },
    { id: "dystopian_city", roll_range: [5, 9], effect: "+1 Speed", resources: "", starting_rolls: [] },
    { id: "low_tech_colony", roll_range: [10, 13], effect: "", resources: "", starting_rolls: ["+1 Low-tech Weapon"] },
    { id: "mining_colony", roll_range: [14, 17], effect: "+1 Toughness", resources: "", starting_rolls: [] },
    { id: "military_brat", roll_range: [18, 21], effect: "+1 Combat", resources: "", starting_rolls: [] },
    { id: "space_station", roll_range: [22, 25], effect: "", resources: "", starting_rolls: ["+1 Gear"] },
    { id: "military_outpost", roll_range: [26, 29], effect: "+1 Reactions", resources: "", starting_rolls: [] },
    { id: "drifter", roll_range: [30, 34], effect: "", resources: "", starting_rolls: ["+1 Gear"] },
    { id: "lower_megacity", roll_range: [35, 39], effect: "", resources: "", starting_rolls: ["+1 Low-tech Weapon"] },
    { id: "wealthy_merchant", roll_range: [40, 42], effect: "", resources: "+2D6 credits", starting_rolls: [] },
    { id: "frontier_gang", roll_range: [43, 46], effect: "+1 Combat", resources: "", starting_rolls: [] },
    { id: "religious_cult", roll_range: [47, 49], effect: "", resources: "Patron, +1 story point", starting_rolls: [] },
    { id: "war_torn", roll_range: [50, 52], effect: "+1 Reactions", resources: "", starting_rolls: ["+1 Military Weapon"] },
    { id: "tech_guild", roll_range: [53, 55], effect: "+1 Savvy", resources: "+1D6 credits", starting_rolls: ["+1 High-tech Weapon"] },
    { id: "alien_colony", roll_range: [56, 59], effect: "", resources: "", starting_rolls: ["+1 Gadget"] },
    { id: "space_mission", roll_range: [60, 64], effect: "+1 Savvy", resources: "", starting_rolls: [] },
    { id: "research_outpost", roll_range: [65, 68], effect: "+1 Savvy", resources: "", starting_rolls: ["+1 Gadget"] },
    { id: "primitive_world", roll_range: [69, 72], effect: "+1 Toughness", resources: "", starting_rolls: ["+1 Low-tech Weapon"] },
    { id: "orphan_program", roll_range: [73, 76], effect: "", resources: "Patron, +1 story point", starting_rolls: [] },
    { id: "isolationist", roll_range: [77, 80], effect: "", resources: "2 Quest Rumors", starting_rolls: [] },
    { id: "comfortable_megacity", roll_range: [81, 84], effect: "", resources: "+1D6 credits", starting_rolls: [] },
    { id: "industrial_world", roll_range: [85, 89], effect: "", resources: "", starting_rolls: ["+1 Gear"] },
    { id: "bureaucrat", roll_range: [90, 93], effect: "", resources: "+1D6 credits", starting_rolls: [] },
    { id: "wasteland_nomads", roll_range: [94, 97], effect: "+1 Reactions", resources: "", starting_rolls: ["+1 Low-tech Weapon"] },
    { id: "alien_culture", roll_range: [98, 100], effect: "", resources: "", starting_rolls: ["+1 High-tech Weapon"] }
];

export const PRONOUNS: string[] = ["they/them", "she/her", "he/him"];