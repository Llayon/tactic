import { Battle, BattleParticipant, LogEntry, PlayerAction, MultiplayerRole, BattlePhase, Weapon } from '../types';
import { getWeaponById, getConsumableById } from './gameLogic';
import { resolveBrawling } from './rules/brawling';
import { resolveShooting } from './rules/shooting';
import { distance, isPointInTerrain } from './gridUtils';
import { calculateEffectiveStats } from './participantUtils';
import { validatePlayerAction } from './validation';
import { rollD6 } from './gameLogic';
import { checkMissionStatus } from './rules/mission';

// --- Action Middleware System ---

interface MiddlewareContext {
  battle: Battle;
  action: PlayerAction;
  multiplayerRole: MultiplayerRole | null;
  logEntries: LogEntry[];
  success: boolean;
}

type ActionMiddleware = (context: MiddlewareContext, next: () => void) => void;

const validationMiddleware: ActionMiddleware = (context, next) => {
  const { battle, action, logEntries } = context;
  const participantId = 'characterId' in action.payload ? action.payload.characterId : null;
  if (participantId) {
    const participant = battle.participants.find(p => p.id === participantId);
    if (participant) {
      const { isValid, reason } = validatePlayerAction(action, battle, participant);
      if (!isValid) {
        console.warn(`Invalid action blocked: ${action.type}. Reason: ${reason}`);
        logEntries.push({ key: 'log.error.invalidAction', params: { reason } });
        context.success = false;
        return; // Stop processing
      }
    }
  }
  next();
};

const loggingMiddleware: ActionMiddleware = (context, next) => {
  console.log(`Processing action:`, context.action.type, context.action.payload);
  next();
};


const findFirstActiveInOrder = (order: string[], participants: BattleParticipant[]): { id: string | null; index: number } => {
    for (let i = 0; i < order.length; i++) {
        const participantId = order[i];
        const participant = participants.find(p => p.id === participantId);
        if (participant && participant.status !== 'casualty' && participant.actionsRemaining > 0) {
            return { id: participant.id, index: i };
        }
    }
    return { id: null, index: -1 };
};

export const advancePhaseActionResolver = (battle: Battle, multiplayerRole: MultiplayerRole | null): void => {
    if (multiplayerRole) {
        switch (battle.phase) {
            case 'reaction_roll':
                battle.phase = 'quick_actions';
                battle.log.push({ key: 'log.info.phaseQuick' });
                const quickResult = findFirstActiveInOrder(battle.quickActionOrder, battle.participants);
                battle.activeParticipantId = quickResult.id;
                battle.currentTurnIndex = quickResult.index;
                if (quickResult.id) {
                    const activeP = battle.participants.find(p => p.id === quickResult.id)!;
                    battle.activePlayerRole = activeP.id.startsWith('host') ? 'host' : 'guest';
                } else {
                    battle.phase = 'slow_actions';
                    battle.log.push({ key: 'log.info.noQuickActions' }, { key: 'log.info.phaseSlow' });
                    const slowResult = findFirstActiveInOrder(battle.slowActionOrder, battle.participants);
                    battle.activeParticipantId = slowResult.id;
                    battle.currentTurnIndex = slowResult.index;
                    if (slowResult.id) {
                        const activeP = battle.participants.find(p => p.id === slowResult.id)!;
                        battle.activePlayerRole = activeP.id.startsWith('host') ? 'host' : 'guest';
                    } else {
                        battle.phase = 'end_round';
                        battle.log.push({ key: 'log.info.noSlowActions' });
                    }
                }
                break;
            case 'quick_actions':
                battle.phase = 'slow_actions';
                battle.log.push({ key: 'log.info.phaseSlow' });
                const slowResult = findFirstActiveInOrder(battle.slowActionOrder, battle.participants);
                battle.activeParticipantId = slowResult.id;
                battle.currentTurnIndex = slowResult.index;
                if (slowResult.id) {
                    const activeP = battle.participants.find(p => p.id === slowResult.id)!;
                    battle.activePlayerRole = activeP.id.startsWith('host') ? 'host' : 'guest';
                } else {
                    battle.phase = 'end_round';
                    battle.log.push({ key: 'log.info.noSlowActions' });
                }
                break;
            case 'slow_actions':
                battle.phase = 'end_round';
                battle.activeParticipantId = null;
                battle.currentTurnIndex = -1;
                battle.activePlayerRole = null;
                break;
            case 'end_round':
                const { logs: missionLogsMulti } = checkMissionStatus(battle, 'end_of_round');
                battle.log.push(...missionLogsMulti);
                
                if ((battle.phase as BattlePhase) === 'battle_over') {
                    return;
                }

                const nextRound = battle.round + 1;
                battle.round = nextRound;
                battle.phase = 'reaction_roll';
                battle.firstPlayerRole = battle.firstPlayerRole === 'host' ? 'guest' : 'host';
                battle.activePlayerRole = null;
                battle.activeParticipantId = null;
                battle.currentTurnIndex = -1;
                battle.quickActionOrder = [];
                battle.slowActionOrder = [];
                battle.reactionRolls = {};
                battle.reactionRerollsUsed = false;
                battle.participants.forEach(p => {
                    p.activeEffects = p.activeEffects.map(e => ({ ...e, duration: e.duration - 1 })).filter(e => e.duration !== 0);
                    if (p.status === 'dazed') p.status = 'active';
                    p.actionsRemaining = p.status === 'stunned' ? 1 : (p.status === 'active' ? 2 : 0);
                    p.actionsTaken = { move: false, combat: false, dash: false, interact: false };
                    p.consumablesUsedThisTurn = 0;
                });
                battle.log.push({ key: 'log.info.endOfRound', params: { round: battle.round - 1 } }, { key: 'log.info.prepareForRound', params: { round: nextRound } });
                break;
        }
    } else { // Solo mode
        switch (battle.phase) {
            case 'reaction_roll':
                battle.phase = 'quick_actions';
                battle.log.push({ key: 'log.info.phaseQuick' });
                const quickResult = findFirstActiveInOrder(battle.quickActionOrder, battle.participants);
                battle.activeParticipantId = quickResult.id;
                battle.currentTurnIndex = quickResult.index;
                if (!quickResult.id) {
                    battle.phase = 'enemy_actions';
                    battle.log.push({ key: 'log.info.noQuickActions' });
                }
                break;
            case 'quick_actions': {
                const enemiesStillActive = battle.participants.some(p => p.type === 'enemy' && p.status !== 'casualty');
                if (enemiesStillActive) {
                    battle.phase = 'enemy_actions';
                    battle.log.push({ key: 'log.info.phaseEnemy' });
                    battle.activeParticipantId = null;
                    battle.currentTurnIndex = 0;
                } else {
                    // Skip enemy phase if no enemies are left
                    battle.phase = 'slow_actions';
                    battle.log.push({ key: 'log.info.phaseSlow' });
                    const slowResult = findFirstActiveInOrder(battle.slowActionOrder, battle.participants);
                    battle.activeParticipantId = slowResult.id;
                    battle.currentTurnIndex = slowResult.index;
                    if (!slowResult.id) {
                        battle.phase = 'end_round';
                        battle.log.push({ key: 'log.info.noSlowActions' });
                    }
                }
                break;
            }
            case 'enemy_actions':
                battle.phase = 'slow_actions';
                battle.log.push({ key: 'log.info.phaseSlow' });
                const slowResult = findFirstActiveInOrder(battle.slowActionOrder, battle.participants);
                battle.activeParticipantId = slowResult.id;
                battle.currentTurnIndex = slowResult.index;
                if (!slowResult.id) {
                    battle.phase = 'end_round';
                    battle.log.push({ key: 'log.info.noSlowActions' });
                }
                break;
            case 'slow_actions':
                battle.phase = 'end_round';
                battle.activeParticipantId = null;
                battle.currentTurnIndex = 0;
                break;
            case 'end_round':
                const { logs: missionLogsSolo } = checkMissionStatus(battle, 'end_of_round');
                battle.log.push(...missionLogsSolo);
                
                if ((battle.phase as BattlePhase) === 'battle_over') {
                    return;
                }

                const nextRound = battle.round + 1;
                battle.round = nextRound;
                battle.phase = 'reaction_roll';
                battle.log.push({ key: 'log.info.endOfRound', params: { round: battle.round - 1 } }, { key: 'log.info.prepareForRound', params: { round: nextRound } });
                battle.reactionRolls = {};
                battle.reactionRerollsUsed = false;
                battle.activeParticipantId = null;
                battle.currentTurnIndex = 0;
                battle.quickActionOrder = [];
                battle.slowActionOrder = [];
                battle.participants.forEach(p => {
                    p.activeEffects = p.activeEffects.map(e => ({ ...e, duration: e.duration - 1 })).filter(e => e.duration !== 0);
                    if (p.status === 'dazed') p.status = 'active';
                    p.actionsRemaining = p.status === 'stunned' ? 1 : (p.status === 'active' ? 2 : 0);
                    p.actionsTaken = { move: false, combat: false, dash: false, interact: false };
                    p.consumablesUsedThisTurn = 0;
                });
                break;
        }
    }
};

const resolveMoveAction = (battle: Battle, action: Extract<PlayerAction, { type: 'move' }>): LogEntry[] => {
    let tempLog: LogEntry[] = [];
    let charToUpdate = battle.participants.find(p => p.id === action.payload.characterId);
    
    if (!charToUpdate) return [];

    const terrifyingEffect = charToUpdate.activeEffects.find(e => e.sourceId === 'terrifying');
    const isFlee = terrifyingEffect;

    charToUpdate.position = action.payload.position;
    charToUpdate.actionsTaken.move = true;
    if (action.payload.isDash) {
        charToUpdate.actionsTaken.dash = true;
    }
    
    charToUpdate.actionsRemaining--;
    if (charToUpdate.status === 'stunned' || isFlee) {
        charToUpdate.actionsRemaining = 0;
    }

    if (isFlee) {
        charToUpdate.activeEffects = charToUpdate.activeEffects.filter(e => e.sourceId !== 'terrifying');
        tempLog.push({ key: 'log.playerPhase.fleeAndRecover', params: { name: charToUpdate.name! } });
    } else {
        tempLog.push({ key: action.payload.isDash ? 'log.playerPhase.dashes' : 'log.playerPhase.moves', params: { name: charToUpdate.name! } });
    }
    
    if (charToUpdate.actionsRemaining <= 0) {
        charToUpdate.actionsTaken = { move: true, combat: true, dash: true, interact: true };
    }
    
    return tempLog;
};

const resolveFollowUpMoveAction = (battle: Battle, action: Extract<PlayerAction, { type: 'follow_up_move' }>): LogEntry[] => {
    const charToUpdate = battle.participants.find(p => p.id === action.payload.characterId);

    if (!charToUpdate) return [];

    charToUpdate.position = action.payload.position;
    battle.followUpState = null;
    
    return [{ key: 'log.playerPhase.followsUp', params: { name: charToUpdate.name! } }];
};

const resolveShootAction = (battle: Battle, action: Extract<PlayerAction, { type: 'shoot' }>, multiplayerRole: MultiplayerRole | null): LogEntry[] => {
    const attacker = battle.participants.find(p => p.id === action.payload.characterId);
    const target = battle.participants.find(p => p.id === action.payload.targetId);
    
    if (!attacker || !target) return [];

    const weaponInstance = attacker.weapons.find(w => w.instanceId === action.payload.weaponInstanceId);
    const weaponData = weaponInstance ? getWeaponById(weaponInstance.weaponId) : undefined;

    if (!weaponData) return [];

    const weapon: Weapon = { ...weaponData, instanceId: weaponInstance?.instanceId };
    
    const resultLog = resolveShooting(attacker, target, weapon, battle, action.payload.isAimed, false, multiplayerRole);
    
    const shooter = battle.participants.find(p => p.id === attacker.id);
    if (shooter) {
        if (shooter.status === 'casualty') {
            return resultLog;
        }

        const actionCost = action.payload.isAimed ? 2 : 1;
        shooter.actionsRemaining = shooter.status === 'stunned' ? 0 : shooter.actionsRemaining - actionCost;
        if (shooter.actionsRemaining < 0) shooter.actionsRemaining = 0;
        
        shooter.actionsTaken.combat = true;

        if (shooter.actionsRemaining <= 0) {
            shooter.actionsTaken = { move: true, combat: true, dash: true, interact: true };
        }
    }

    return resultLog;
};

const resolveBrawlAction = (battle: Battle, action: Extract<PlayerAction, { type: 'brawl' }>, multiplayerRole: MultiplayerRole | null): LogEntry[] => {
    const attacker = battle.participants.find(p => p.id === action.payload.characterId);
    const target = battle.participants.find(p => p.id === action.payload.targetId);

    if (!attacker || !target) return [];

    const weaponInstance = action.payload.weaponInstanceId ? attacker.weapons.find(w => w.instanceId === action.payload.weaponInstanceId) : undefined;
    const weaponId = weaponInstance?.weaponId;
    
    const brawlLog = resolveBrawling(attacker, target, weaponId, battle, multiplayerRole);
    
    const brawler = battle.participants.find(p => p.id === attacker.id);
    if (brawler) {
        if (brawler.status === 'casualty') {
            return brawlLog;
        }

        brawler.actionsRemaining = brawler.status === 'stunned' ? 0 : brawler.actionsRemaining - 1;
        brawler.actionsTaken.combat = true;

        if (brawler.actionsRemaining <= 0) {
            brawler.actionsTaken = { move: true, combat: true, dash: true, interact: true };
        }
    }

    return brawlLog;
};

const resolveUseConsumableAction = (battle: Battle, action: Extract<PlayerAction, { type: 'use_consumable' }>, multiplayerRole: MultiplayerRole | null): LogEntry[] => {
    const consumable = getConsumableById(action.payload.consumableId);
    if (!consumable) return [];
    
    let tempLog: LogEntry[] = [{ key: 'log.playerPhase.usesConsumable', params: { name: '', consumable: action.payload.consumableId } }];
    let user = battle.participants.find(p => p.id === action.payload.characterId);
    
    if (!user || user.type !== 'character') return [];
    
    tempLog[0].params!.name = user.name;
    
    const consumableIndex = user.consumables.indexOf(action.payload.consumableId);
    if (consumableIndex === -1) return [];
    user.consumables.splice(consumableIndex, 1);
    
    switch(consumable.id) {
        case 'booster_pills':
            user.status = 'active';
            user.stunTokens = 0;
            user.activeEffects.push({ sourceId: 'booster_pills', sourceName: 'Booster Pills', duration: 2, statModifiers: { speed: 1 } });
            tempLog.push({ key: 'log.playerPhase.boosterPillsEffect' });
            break;
        case 'combat_serum':
            user.activeEffects.push({ sourceId: 'combat_serum', sourceName: 'Combat Serum', duration: 2, statModifiers: { reactions: 1, combat: 1 } });
            tempLog.push({ key: 'log.playerPhase.combatSerumEffect' });
            break;
        case 'rage_out':
            user.activeEffects.push({ sourceId: 'rage_out', sourceName: 'Rage Out', duration: 3, statModifiers: { speed: 1 } });
            tempLog.push({ key: 'log.playerPhase.rageOutEffect' });
            break;
        case 'still':
            user.activeEffects.push({ sourceId: 'still', sourceName: 'Still Stance', duration: 2 });
            tempLog.push({ key: 'log.playerPhase.stillEffect' });
            break;
        case 'kiranin_crystals':
            const targets = battle.participants.filter(p => {
                const isOpponent = multiplayerRole ? !p.id.startsWith(multiplayerRole) : p.type !== user.type;
                return isOpponent && p.status === 'active' && distance(user.position, p.position) <= 6; // hasLineOfSight check is complex, handled by AI logic instead
            });
            if (targets.length > 0) {
                targets.forEach(t => {
                    const targetToUpdate = battle.participants.find(p => p.id === t.id);
                    if (targetToUpdate) {
                       targetToUpdate.status = 'dazed';
                       tempLog.push({ key: 'log.playerPhase.kiraninCrystalsDazed', params: { target: t.name! } });
                    }
                });
            } else {
                tempLog.push({ key: 'log.playerPhase.kiraninCrystalsNoEffect' });
            }
            break;
    }
    
    user.consumablesUsedThisTurn = (user.consumablesUsedThisTurn || 0) + 1;
    if (user.consumablesUsedThisTurn > 1) {
        user.actionsRemaining--;
        user.actionsTaken.combat = true;
        tempLog.push({ key: 'log.playerPhase.consumableCostAction' });

        if (user.actionsRemaining <= 0) {
            user.actionsTaken = { move: true, combat: true, dash: true, interact: true };
        }
    } else {
        tempLog.push({ key: 'log.playerPhase.consumableCostFree' });
    }
    
    return tempLog;
};

const resolveInteractAction = (battle: Battle, action: Extract<PlayerAction, { type: 'interact' }>): LogEntry[] => {
    let logs: LogEntry[] = [];
    const interactor = battle.participants.find(p => p.id === action.payload.characterId);
    if (!interactor || interactor.type !== 'character') return [];
    
    const mission = battle.mission;
    const objectivePos = mission.objectivePosition;

    switch(mission.type) {
        case 'Access':
            if (objectivePos) {
                logs.push({ key: 'log.mission.access.attempt', params: { name: interactor.name } });
                const roll = rollD6();
                const isEngineer = interactor.classId === 'engineer';
                const bonus = calculateEffectiveStats(interactor).savvy + (isEngineer ? 1 : 0);
                const total = roll + bonus;
                logs.push({ key: 'log.mission.access.roll', params: { roll, bonus, total } });
                if (total >= 6) {
                    logs.push({ key: 'log.mission.access.success' });
                    mission.status = 'success';
                } else {
                    logs.push({ key: 'log.mission.access.failure' });
                    if (roll === 1 && !isEngineer) {
                        if (mission.accessFirstNat1) {
                            logs.push({ key: 'log.mission.access.lockout' });
                            mission.status = 'failure';
                        } else {
                            logs.push({ key: 'log.mission.access.hardened' });
                            mission.accessFirstNat1 = true;
                        }
                    }
                }
            }
            break;
        case 'Acquire':
            if (mission.itemPosition && distance(interactor.position, mission.itemPosition) <= 1) {
                mission.itemCarrierId = interactor.id;
                mission.itemPosition = null;
                logs.push({ key: 'log.mission.acquire.pickup', params: { name: interactor.name } });
            }
            break;
        case 'Deliver':
            if (mission.itemPosition && distance(interactor.position, mission.itemPosition) <= 1) {
                mission.itemCarrierId = interactor.id;
                mission.itemPosition = null;
                logs.push({ key: 'log.mission.acquire.pickup', params: { name: interactor.name } });
            } else if (mission.itemCarrierId === interactor.id && objectivePos && distance(interactor.position, objectivePos) === 0) {
                mission.packageDelivered = true;
                mission.itemCarrierId = null;
                logs.push({ key: 'log.mission.deliver.placed', params: { name: interactor.name } });
            }
            break;
        case 'Patrol':
            const pointToVisit = mission.patrolPoints?.find(p => !p.visited && battle.terrain.some(t => t.id === p.id && distance(interactor.position, t.position) <= 2));
            if (pointToVisit) {
                pointToVisit.visited = true;
                const visitedCount = mission.patrolPoints?.filter(p => p.visited).length || 0;
                logs.push({ key: 'log.mission.patrol.scanned', params: { name: interactor.name, current: visitedCount, total: mission.patrolPoints!.length } });
            }
            break;
        case 'Search':
            if (objectivePos && mission.searchRadius && mission.searchedPositions) {
                const searchPosition = interactor.position;
                if (distance(searchPosition, objectivePos) <= mission.searchRadius && !mission.searchedPositions.some(p => p.x === searchPosition.x && p.y === searchPosition.y)) {
                    mission.searchedPositions.push(searchPosition);
                    logs.push({ key: 'log.mission.search.attemptPosition', params: { name: interactor.name } });
                    
                    const savvyRoll = rollD6();
                    const savvyStat = calculateEffectiveStats(interactor).savvy;
                    
                    if (savvyRoll + savvyStat >= 5) {
                        logs.push({ key: 'log.mission.search.success' });
                        mission.status = 'success';
                    } else {
                        logs.push({ key: 'log.mission.search.failurePosition' });
                        
                        // Check for mission failure if all cells are searched
                        let totalCellsInZone = 0;
                        for (let y = objectivePos.y - mission.searchRadius; y <= objectivePos.y + mission.searchRadius; y++) {
                            for (let x = objectivePos.x - mission.searchRadius; x <= objectivePos.x + mission.searchRadius; x++) {
                                if (distance({x,y}, objectivePos) <= mission.searchRadius) {
                                    totalCellsInZone++;
                                }
                            }
                        }
                        
                        if (mission.searchedPositions.length >= totalCellsInZone) {
                            logs.push({ key: 'log.mission.search.all_searched' });
                            mission.status = 'failure';
                        }
                    }
                }
            }
            break;
    }
    
    interactor.actionsRemaining--;
    interactor.actionsTaken.interact = true;
    if (interactor.actionsRemaining <= 0) {
        interactor.actionsTaken = { move: true, combat: true, dash: true, interact: true };
    }
    
    return logs;
};


const resolveEndTurnAction = (battle: Battle, action: Extract<PlayerAction, { type: 'end_turn' }>): LogEntry[] => {
    const charToEnd = battle.participants.find(p => p.id === action.payload.characterId);
    
    if (!charToEnd) return [];
    
    charToEnd.actionsRemaining = 0;
    charToEnd.actionsTaken = { move: true, combat: true, dash: true, interact: true };

    if (charToEnd.status === 'stunned' && charToEnd.stunTokens > 0) {
        const newTokens = charToEnd.stunTokens - 1;
        charToEnd.status = newTokens === 0 ? 'active' : 'stunned';
        charToEnd.stunTokens = newTokens;
    } else if (charToEnd.status === 'dazed') {
        charToEnd.status = 'active';
    }

    const currentPhaseOrder = battle.phase === 'quick_actions' ? battle.quickActionOrder : battle.slowActionOrder;
    const currentIndexInOrder = battle.currentTurnIndex;

    let nextActiveId: string | null = null;
    let nextIndex = -1;

    for (let i = currentIndexInOrder + 1; i < currentPhaseOrder.length; i++) {
        const nextParticipantId = currentPhaseOrder[i];
        const nextParticipant = battle.participants.find(p => p.id === nextParticipantId);
        
        if (nextParticipant && nextParticipant.status !== 'casualty' && nextParticipant.actionsRemaining > 0) {
            nextActiveId = nextParticipant.id;
            nextIndex = i;
            break;
        }
    }
    
    battle.activeParticipantId = nextActiveId;
    battle.currentTurnIndex = nextIndex;

    if (nextActiveId) {
        const nextParticipant = battle.participants.find(p => p.id === nextActiveId)!;
        const nextRole = nextParticipant.id.startsWith('host') ? 'host' : 'guest';
        if (battle.activePlayerRole !== nextRole) {
            battle.activePlayerRole = nextRole;
        }
    } else {
        battle.activePlayerRole = null;
    }

    battle.followUpState = null;

    return [];
};

const resolveRollInitiativeAction = (battle: Battle, multiplayerRole: MultiplayerRole | null): LogEntry[] => {
    const isMultiplayer = !!battle.firstPlayerRole;
    let tempLog: LogEntry[] = [];
    
    let roleToRollFor: MultiplayerRole | undefined;

    if (isMultiplayer) {
        const hostHasRolled = battle.participants.some(p => p.id.startsWith('host') && battle.reactionRolls[p.id]);
        const guestHasRolled = battle.participants.some(p => p.id.startsWith('guest') && battle.reactionRolls[p.id]);

        if (battle.firstPlayerRole === 'host') {
            if (!hostHasRolled) roleToRollFor = 'host';
            else if (!guestHasRolled) roleToRollFor = 'guest';
        } else { // guest is first player
            if (!guestHasRolled) roleToRollFor = 'guest';
            else if (!hostHasRolled) roleToRollFor = 'host';
        }
        
        if (!roleToRollFor) return [];
    }

    const charactersToRoll = battle.participants.filter(p => 
      p.type === 'character' && 
      p.status !== 'casualty' &&
      (!isMultiplayer || p.id.startsWith(roleToRollFor!))
    );

    tempLog.push({ key: 'log.info.reactionRolls'});

    charactersToRoll.forEach(char => {
      const effectiveStats = calculateEffectiveStats(char, 'reaction_roll');
      const roll = rollD6();
      const success = roll <= effectiveStats.reactions;
      battle.reactionRolls[char.id] = { roll, success };
      tempLog.push({
        key: success ? 'log.info.reactionSuccess' : 'log.info.reactionFail',
        params: { name: char.name, roll, reactions: effectiveStats.reactions }
      });
    });

    if (isMultiplayer) {
        const hostHasRolledNow = battle.participants.some(p => p.id.startsWith('host') && battle.reactionRolls[p.id]);
        const guestHasRolledNow = battle.participants.some(p => p.id.startsWith('guest') && battle.reactionRolls[p.id]);

        if (hostHasRolledNow && guestHasRolledNow) {
            const firstPlayerRole = battle.firstPlayerRole!;
            const secondPlayerRole = firstPlayerRole === 'host' ? 'guest' : 'host';

            const firstPlayerChars = battle.participants.filter(p => p.type === 'character' && p.status !== 'casualty' && p.id.startsWith(firstPlayerRole));
            const secondPlayerChars = battle.participants.filter(p => p.type === 'character' && p.status !== 'casualty' && p.id.startsWith(secondPlayerRole));

            const firstPlayerSuccesses = firstPlayerChars.filter(p => battle.reactionRolls[p.id]?.success).map(p => p.id);
            const firstPlayerFails = firstPlayerChars.filter(p => !battle.reactionRolls[p.id]?.success).map(p => p.id);
            const secondPlayerSuccesses = secondPlayerChars.filter(p => battle.reactionRolls[p.id]?.success).map(p => p.id);
            const secondPlayerFails = secondPlayerChars.filter(p => !battle.reactionRolls[p.id]?.success).map(p => p.id);

            battle.quickActionOrder = [...firstPlayerSuccesses, ...secondPlayerSuccesses];
            battle.slowActionOrder = [...firstPlayerFails, ...secondPlayerFails];

            // Atomically advance the phase now that the condition is met.
            advancePhaseActionResolver(battle, multiplayerRole);
        }
    } else { // Solo mode
        const allPlayerChars = battle.participants.filter(p => p.type === 'character' && p.status !== 'casualty');
        battle.quickActionOrder = allPlayerChars.filter(p => battle.reactionRolls[p.id]?.success).map(p => p.id);
        battle.slowActionOrder = allPlayerChars.filter(p => !battle.reactionRolls[p.id]?.success).map(p => p.id);
    }
      
    return tempLog;
};

const coreResolverMiddleware: ActionMiddleware = (context, next) => {
    const { battle, action, multiplayerRole, logEntries } = context;
    let logs: LogEntry[] = [];

    switch (action.type) {
        case 'move':
            logs = resolveMoveAction(battle, action); break;
        case 'follow_up_move':
            logs = resolveFollowUpMoveAction(battle, action); break;
        case 'shoot':
            logs = resolveShootAction(battle, action, multiplayerRole); break;
        case 'brawl':
            logs = resolveBrawlAction(battle, action, multiplayerRole); break;
        case 'use_consumable':
            logs = resolveUseConsumableAction(battle, action, multiplayerRole); break;
        case 'interact':
            logs = resolveInteractAction(battle, action); break;
        case 'end_turn':
            logs = resolveEndTurnAction(battle, action); break;
        case 'roll_initiative':
            logs = resolveRollInitiativeAction(battle, multiplayerRole); break;
        case 'advance_phase':
             logs = []; break;
        default:
            logs = [];
    }
    logEntries.push(...logs);
    next();
};


export const processAction = (battle: Battle, action: PlayerAction, multiplayerRole: MultiplayerRole | null): { success: boolean; logs: LogEntry[] } => {
    const middlewares: ActionMiddleware[] = [
        validationMiddleware,
        loggingMiddleware,
        coreResolverMiddleware,
    ];

    const context: MiddlewareContext = {
        battle,
        action,
        multiplayerRole,
        logEntries: [],
        success: true, // Assume success until a middleware fails it
    };

    let index = -1;
    const dispatch = (i: number) => {
        if (i <= index) return;
        index = i;
        const middleware = middlewares[i];
        if (middleware) {
            middleware(context, () => dispatch(i + 1));
        }
    };

    dispatch(0);
    
    if (context.success && battle.mission.status === 'in_progress') {
        const { logs: missionLogs } = checkMissionStatus(battle, 'after_action');
        context.logEntries.push(...missionLogs);
    }

    return { success: context.success, logs: context.logEntries };
};