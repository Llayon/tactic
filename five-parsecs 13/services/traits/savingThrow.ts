import { TraitPlugin } from '../../types';
import { getProtectiveDeviceById } from '../gameLogic';

export const savingThrowTraits: TraitPlugin[] = [
    {
        id: 'piercing',
        priority: 10,
        hooks: {
            onSavingThrow: (ctx) => {
                if (ctx.save.device?.type === 'armor') {
                    ctx.save.isBypassed = true;
                    ctx.log.push({ key: 'log.trait.savePierced', traitId: 'piercing', params: { device: ctx.save.device.id } });
                }
            }
        }
    },
    {
        id: 'frag_vest_area_save',
        priority: 100,
        hooks: {
            onSavingThrow: (ctx) => {
                if (ctx.weapon.traits.includes('area') && ctx.save.device?.id === 'frag_vest') {
                    ctx.save.finalTarget = 5;
                    ctx.log.push({ key: 'log.trait.fragVestSave', traitId: 'frag_vest_area_save' });
                }
            }
        }
    },
    {
        id: 'screen_generator_ranged_save',
        priority: 100,
        hooks: {
            onSavingThrow: (ctx) => {
                const screen = ctx.target.screen ? getProtectiveDeviceById(ctx.target.screen) : undefined;
                if (screen?.id === 'screen_generator' && !ctx.weapon.traits.includes('area')) {
                    if (ctx.save.finalTarget === null || screen.savingThrow! < ctx.save.finalTarget) {
                        ctx.save.finalTarget = screen.savingThrow!;
                        ctx.save.device = screen;
                    }
                }
            }
        }
    }
];
