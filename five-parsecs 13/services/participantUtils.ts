
import { BattleParticipant, CharacterStats, ActiveEffect } from '../types';
import { getProtectiveDeviceById } from './gameLogic';

/**
 * Calculates a participant's stats including bonuses from persistent gear and active effects.
 * Context-specific bonuses (e.g., aiming, cover, traits triggered by specific actions) are handled by the rules engine.
 * @param participant The participant whose stats are being calculated.
 * @param context The context of the calculation, e.g., 'reaction_roll' ignores temporary effects.
 */
export const calculateEffectiveStats = (participant: BattleParticipant, context: 'display' | 'reaction_roll' = 'display'): CharacterStats => {
    const newStats: CharacterStats = { ...participant.stats };

    // Apply permanent gear bonuses that apply for the whole turn or in specific phases
    const armor = participant.armor ? getProtectiveDeviceById(participant.armor) : undefined;
    if (armor?.traits?.includes('battle_dress_reactions')) {
        newStats.reactions = Math.min(4, newStats.reactions + 1);
    }
    
    // Only apply active effects for general display/action, not the initial reaction roll
    if (context === 'display') {
        participant.activeEffects.forEach((effect: ActiveEffect) => {
            if (effect.statModifiers) {
                (Object.keys(effect.statModifiers) as Array<keyof CharacterStats>).forEach(stat => {
                    if (newStats[stat] !== undefined) {
                      newStats[stat] = (newStats[stat] || 0) + (effect.statModifiers![stat] || 0);
                    }
                });
            }
        });
    }

    return newStats;
};
