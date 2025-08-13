import { Battle, BattleParticipant, Weapon, MultiplayerRole, LogEntry, ShootingContext, AfterActionContext } from '../../types';
import { getWeaponById, getProtectiveDeviceById, rollD6 } from '../gameLogic';
import { distance, findDodgePosition } from '../gridUtils';
import { fireHook } from '../traitSystem';
import { calculateEffectiveStats } from '../participantUtils';
import { hasLineOfSight, calculateCover } from './visibility';
import { applyHitAndSaves } from './damage';

export const getValidShootTargets = (attacker: BattleParticipant, weaponId: string, battle: Battle, multiplayerRole: MultiplayerRole | null): BattleParticipant[] => {
    const allOpponents = battle.participants.filter(p => {
        if (p.status === 'casualty' || p.id === attacker.id) return false;
        if (multiplayerRole) {
            return !p.id.startsWith(multiplayerRole);
        }
        return p.type !== attacker.type;
    });

    const isEngaged = allOpponents.some(o => distance(attacker.position, o.position) <= 1);

    if (isEngaged) {
        return [];
    }

    const weapon = getWeaponById(weaponId);

    if (!weapon || typeof weapon.range !== 'number') return [];
    
    const range = weapon.range;
    
    const nearbyVisibleOpponents = allOpponents.filter(o => distance(attacker.position, o.position) <= 3 && hasLineOfSight(attacker, o, battle));

    let potentialTargets: BattleParticipant[];
    if (nearbyVisibleOpponents.length > 0) {
        potentialTargets = nearbyVisibleOpponents;
    } else {
        potentialTargets = allOpponents.filter(o => hasLineOfSight(attacker, o, battle));
    }

    return potentialTargets.filter(t => distance(attacker.position, t.position) <= range);
};


export const resolveShooting = (
    attacker: BattleParticipant,
    initialDefender: BattleParticipant,
    weapon: Weapon,
    battle: Battle,
    isAimed: boolean,
    isAreaBonusShot: boolean = false,
    multiplayerRole: MultiplayerRole | null
): LogEntry[] => {
    let logEntries: LogEntry[] = [];
    let volleyEndedEarly = false;
    
    if (!isAreaBonusShot) {
        logEntries.push({ 
            key: isAimed ? 'log.action.shootsAimed' : 'log.action.shoots', 
            params: { attacker: attacker.name, defender: initialDefender.name, weapon: weapon.id } 
        });
    }
    
    let currentTarget = initialDefender;

    for (let i = 0; i < weapon.shots; i++) {
        if (volleyEndedEarly) break;

        let attackerRef = battle.participants.find(p => p.id === attacker.id);
        if (!attackerRef || attackerRef.status === 'casualty') break;

        let defenderRef = battle.participants.find(p => p.id === currentTarget.id);
        
        if (!defenderRef || defenderRef.status === 'casualty') {
            if (weapon.traits.includes('focused')) {
                logEntries.push({ key: 'log.info.focusedPreventsSwitch' });
                break;
            }
            const potentialNewTargets = battle.participants.filter(p => {
                const isOpponent = multiplayerRole ? !p.id.startsWith(multiplayerRole) : p.type !== attackerRef!.type;
                return isOpponent && p.status !== 'casualty' && p.id !== attackerRef!.id &&
                distance(p.position, currentTarget.position) <= 3 &&
                hasLineOfSight(attackerRef!, p, battle);
            }).sort((a,b) => distance(attackerRef!.position, a.position) - distance(attackerRef!.position, b.position));

            if (potentialNewTargets.length > 0) {
                currentTarget = potentialNewTargets[0];
                logEntries.push({ key: 'log.info.targetDownSwitchFire', params: { attacker: attackerRef.name, target: currentTarget.name }});
                defenderRef = battle.participants.find(p => p.id === currentTarget.id)!;
            } else {
                logEntries.push({ key: 'log.info.targetEliminatedNoTargets' });
                break;
            }
        }
        
        const positionBeforeThisShot = { ...defenderRef.position };

        logEntries.push({ key: 'log.info.resolvingShot', params: { shotNum: i + 1, target: currentTarget.name }});
        
        const dist = distance(attackerRef.position, defenderRef.position);
        const inCover = calculateCover(attackerRef, defenderRef, battle);
        const weaponRange = typeof weapon.range === 'number' ? weapon.range : 0;
        
        let targetNumber: number, reasonKey: string;
        if (dist > weaponRange) { logEntries.push({ key: 'log.info.outOfRange' }); continue; }
        if (dist <= 6 && !inCover) { targetNumber = 3; reasonKey = 'log.info.targetReasonShortOpen'; }
        else if ((dist <= weaponRange && !inCover) || (dist <= 6 && inCover)) { targetNumber = 5; reasonKey = 'log.info.targetReasonLongOpenOrShortCover';}
        else { targetNumber = 6; reasonKey = 'log.info.targetReasonLongCover'; }
        
        let roll = rollD6();
        let rerolledText = '';
        if (isAimed && roll === 1) {
            const newRoll = rollD6();
            rerolledText = ` (Rerolled 1 -> ${newRoll})`;
            roll = newRoll;
        }
        
        const attackerEffectiveStats = calculateEffectiveStats(attackerRef);

        const shootingContext: ShootingContext = {
            battle: battle, log: logEntries, attacker: attackerRef, target: defenderRef, weapon, isAimed,
            roll: { base: roll, bonus: attackerEffectiveStats.combat, final: 0, targetNumber, isHit: false, rerolledText },
            hitsToResolve: 1
        };

        const stillEffect = attackerRef.activeEffects.find(e => e.sourceId === 'still');
        if (stillEffect) {
            shootingContext.roll.bonus += 1;
            logEntries.push({ key: 'log.trait.stillBonus', params: { name: attackerRef.name }});
        }
        
        const defenderArmor = getProtectiveDeviceById(defenderRef.armor);
        const defenderTraits = defenderArmor?.traits || [];
        fireHook('onShootingRoll', shootingContext, [...weapon.traits, ...defenderTraits]);

        shootingContext.roll.final = shootingContext.roll.base + shootingContext.roll.bonus;
        shootingContext.roll.isHit = shootingContext.roll.final >= shootingContext.roll.targetNumber;
        
        logEntries.push({ key: 'log.info.targetNumber', params: { targetNum: shootingContext.roll.targetNumber, reason: reasonKey }});
        logEntries.push({ key: 'log.info.rollInfo', params: { roll: shootingContext.roll.base, reroll: shootingContext.roll.rerolledText, combat: attackerRef.stats.combat, bonus: shootingContext.roll.bonus - attackerRef.stats.combat, total: shootingContext.roll.final }});
        
        if (shootingContext.roll.isHit) {
            logEntries.push({ key: 'log.info.hit' });
            for (let h = 0; h < shootingContext.hitsToResolve; h++) {
                if (volleyEndedEarly) break;

                let currentDefenderForHit = battle.participants.find(p => p.id === defenderRef!.id);
                if (!currentDefenderForHit || currentDefenderForHit.status === 'casualty') break;

                const hitResultLog = applyHitAndSaves(battle, attackerRef, currentDefenderForHit, weapon, true);
                logEntries.push(...hitResultLog);
            }

            const defenderAfterShot = battle.participants.find(p => p.id === defenderRef!.id);
            if (defenderAfterShot && (defenderAfterShot.position.x !== positionBeforeThisShot.x || defenderAfterShot.position.y !== positionBeforeThisShot.y)) {
                const attackerForNextShot = battle.participants.find(p => p.id === attacker.id);
                if (attackerForNextShot) {
                    const nextShotWeaponRange = typeof weapon.range === 'number' ? weapon.range : 0;
                    if (!hasLineOfSight(attackerForNextShot, defenderAfterShot, battle) || distance(attackerForNextShot.position, defenderAfterShot.position) > nextShotWeaponRange) {
                        logEntries.push({ key: 'log.info.luckDodgeEscaped', params: { name: defenderAfterShot.name } });
                        volleyEndedEarly = true;
                    }
                }
            }
        } else {
            logEntries.push({ key: 'log.info.miss' });
        }
    }
    
    if (!isAreaBonusShot) {
        const finalAttacker = battle.participants.find(p => p.id === attacker.id);
        if (finalAttacker) { // Check if attacker still exists
            const afterActionContext: AfterActionContext = {
                battle: battle, log: logEntries, attacker: finalAttacker, initialTarget: initialDefender, weapon
            };
            fireHook('afterAction', afterActionContext, weapon.traits);
        }
    }
    
    return logEntries;
};
