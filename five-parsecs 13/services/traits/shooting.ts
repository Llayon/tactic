import { TraitPlugin } from '../../types';
import { distance } from '../gridUtils';

export const shootingTraits: TraitPlugin[] = [
    {
        id: 'heavy',
        priority: 100,
        hooks: {
            onShootingRoll: (ctx) => {
                if (ctx.attacker.actionsTaken.move) {
                    ctx.roll.bonus -= 1;
                    ctx.log.push({ key: 'log.trait.heavyPenalty', traitId: 'heavy', params: { name: ctx.attacker.name } });
                }
            }
        }
    },
    {
        id: 'snap_shot',
        priority: 100,
        hooks: {
            onShootingRoll: (ctx) => {
                if (distance(ctx.attacker.position, ctx.target.position) <= 6) {
                    ctx.roll.bonus += 1;
                    ctx.log.push({ key: 'log.trait.snapShotBonus', traitId: 'snap_shot' });
                }
            }
        }
    },
    {
        id: 'stealth_gear_long_range_penalty',
        priority: 100,
        hooks: {
            onShootingRoll: (ctx) => {
                if (distance(ctx.attacker.position, ctx.target.position) > 9) {
                    ctx.roll.bonus -= 1;
                    ctx.log.push({ key: 'log.trait.stealthPenalty', traitId: 'stealth_gear_long_range_penalty', params: { name: ctx.target.name } });
                }
            }
        }
    },
    {
        id: 'critical',
        priority: 200,
        hooks: {
            onShootingRoll: (ctx) => {
                if (ctx.roll.base === 6 && ctx.roll.isHit) {
                    ctx.hitsToResolve++;
                    ctx.log.push({ key: 'log.trait.criticalHit', traitId: 'critical' });
                }
            }
        }
    }
];
