import { useMemo, useCallback } from 'react';
import { BattleParticipant, Position, PlayerAction, PlayerActionUIState, Weapon, CharacterWeapon } from '../types';
import { findReachableCells, findFleePath, findPath, distance } from '../services/gridUtils';
import { getValidShootTargets } from '../services/rules/shooting';
import { calculateCover, hasLineOfSight } from '../services/rules/visibility';
import useGameStore from '../store';

interface UsePlayerActionsProps {
  hoveredPos?: Position | null;
}

export type UsePlayerActionsReturn = ReturnType<typeof usePlayerActions>;

export const usePlayerActions = ({
  hoveredPos,
}: UsePlayerActionsProps = {}) => {
  const uiState = useGameStore(state => state.playerActionUIState);
  const setUiState = useGameStore(state => state.actions.setPlayerActionUIState);

  const battle = useGameStore(state => state.battle)!;
  const activeParticipantId = useGameStore(state => state.battle?.activeParticipantId);
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const { dispatchAction, setBattle, endTurn: endTurnAction } = useGameStore(state => state.actions);

  const activeParticipant = useMemo(() => {
    if (!battle) return undefined;
    return battle.participants.find(p => p.id === activeParticipantId);
  }, [battle?.participants, activeParticipantId]);


  const cancelAction = useCallback(() => {
    setUiState({ mode: 'idle' });
  }, [setUiState]);

  const handleEndTurn = useCallback(() => {
    if (activeParticipant) {
        endTurnAction(activeParticipant.id);
    }
    cancelAction();
  }, [activeParticipant, endTurnAction, cancelAction]);

  const reachableCells = useMemo(() => {
    if (!battle || (uiState.mode !== 'move' && uiState.mode !== 'follow_up_move')) return null;

    const participantForMove = multiplayerRole ? battle.participants.find(p => 'characterId' in uiState && p.id === uiState.characterId) : activeParticipant;
    if (!participantForMove) return null;

    if (uiState.mode === 'move') {
      const terrifyingEffect = participantForMove.activeEffects.find(e => e.sourceId === 'terrifying');
      if (terrifyingEffect && terrifyingEffect.fleeFrom && terrifyingEffect.fleeDistance) {
          const fleeToPos = findFleePath(participantForMove.position, terrifyingEffect.fleeFrom, terrifyingEffect.fleeDistance, battle, participantForMove.id);
          const newReachable = new Map<string, number>();
          if(distance(fleeToPos, participantForMove.position) > 0) {
              newReachable.set(`${fleeToPos.x},${fleeToPos.y}`, 0);
          }
          return newReachable;
      }
      const movePoints = uiState.isDash ? participantForMove.stats.speed + 2 : participantForMove.stats.speed;
      return findReachableCells(participantForMove.position, movePoints, battle, participantForMove.id);
    } else if (uiState.mode === 'follow_up_move' && battle.followUpState?.participantId === participantForMove.id) {
        return findReachableCells(participantForMove.position, battle.followUpState.maxMove, battle, participantForMove.id);
    }
    return null;
  }, [activeParticipant, uiState, battle, multiplayerRole]);

  const coverStatus = useMemo(() => {
    const newCoverStatus = new Map<string, boolean>();
    if (!battle || uiState.mode !== 'move') return newCoverStatus;
    
    const participantForCover = multiplayerRole ? battle.participants.find(p => 'characterId' in uiState && p.id === uiState.characterId) : activeParticipant;

    if (!participantForCover || !reachableCells) {
      return newCoverStatus;
    }
    
    const opponents = battle.participants.filter(p => (multiplayerRole ? !p.id.startsWith(multiplayerRole) : p.type !== participantForCover.type) && p.status !== 'casualty');
    const visibleOpponents = opponents.filter(e => hasLineOfSight(participantForCover, e, battle));

    if (visibleOpponents.length > 0) {
      let closestOpponent: BattleParticipant | null = null;
      let minDistanceVal = Infinity;
      for (const opponent of visibleOpponents) {
        const d = distance(participantForCover.position, opponent.position);
        if (d < minDistanceVal) {
          minDistanceVal = d;
          closestOpponent = opponent;
        }
      }

      if (closestOpponent) {
        for (const posKey of reachableCells.keys()) {
          const [xStr, yStr] = posKey.split(',');
          const pos = { x: parseInt(xStr, 10), y: parseInt(yStr, 10) };
          const ghostParticipant = { ...participantForCover, position: pos };
          const providesCover = calculateCover(closestOpponent, ghostParticipant, battle);
          newCoverStatus.set(posKey, providesCover);
        }
      }
    }
    return newCoverStatus;
  }, [activeParticipant, uiState, reachableCells, battle, multiplayerRole]);

  const hoveredPath = useMemo(() => {
    if (!battle || (uiState.mode !== 'move' && uiState.mode !== 'follow_up_move')) return null;

    const participantForPath = multiplayerRole ? battle.participants.find(p => 'characterId' in uiState && p.id === uiState.characterId) : activeParticipant;
    
    if (participantForPath && hoveredPos && reachableCells?.has(`${hoveredPos.x},${hoveredPos.y}`)) {
      return findPath(participantForPath.position, hoveredPos, battle, participantForPath.id, true);
    }
    return null;
  }, [activeParticipant, uiState, hoveredPos, reachableCells, battle, multiplayerRole]);
  
  const interactionHighlights = useMemo(() => {
    const highlights: ({type: 'position', pos: Position} | {type: 'terrain', id: string})[] = [];
    if (!battle) return highlights;

    const { mission } = battle;
    const objectivePos = mission.objectivePosition;

    switch(mission.type) {
        case 'Access':
            if (objectivePos) highlights.push({ type: 'position', pos: objectivePos });
            break;
        case 'Acquire':
            if (mission.itemPosition) { 
                highlights.push({ type: 'position', pos: mission.itemPosition });
            }
            break;
        case 'Deliver':
            if (objectivePos) {
                 highlights.push({ type: 'position', pos: objectivePos });
            }
            if (mission.itemPosition) { // Also highlight the item if it's on the ground
                highlights.push({ type: 'position', pos: mission.itemPosition });
            }
            break;
        case 'Patrol':
            const unvisitedPatrolTerrainIds = mission.patrolPoints?.filter(p => !p.visited).map(p => p.id) || [];
            if (unvisitedPatrolTerrainIds.length > 0) {
                highlights.push(...unvisitedPatrolTerrainIds.map(id => ({ type: 'terrain' as 'terrain', id })));
            }
            break;
        case 'Search':
            if (objectivePos && mission.searchRadius) {
                for (let y = objectivePos.y - mission.searchRadius; y <= objectivePos.y + mission.searchRadius; y++) {
                    for (let x = objectivePos.x - mission.searchRadius; x <= objectivePos.x + mission.searchRadius; x++) {
                        const currentPos = {x, y};
                        if (distance(currentPos, objectivePos) <= mission.searchRadius) {
                            highlights.push({ type: 'position', pos: currentPos });
                        }
                    }
                }
            }
            break;
    }

    return highlights;
  }, [battle]);
  
  const handleGridClick = useCallback((pos: Position) => {
    if (uiState.mode === 'idle' || !battle) return;

    let actor = multiplayerRole ? battle.participants.find(p => 'characterId' in uiState && p.id === uiState.characterId) : activeParticipant;
    if (!actor) return;
    
    let action: PlayerAction | null = null;
    
    const isOpponent = (p: BattleParticipant) => {
        if (multiplayerRole && actor) {
            // An opponent is any character not on the current player's team.
            return !p.id.startsWith(multiplayerRole);
        }
        // In solo, an opponent is an enemy.
        return p.type !== actor!.type;
    };

    switch(uiState.mode) {
      case 'move':
        if (reachableCells?.has(`${pos.x},${pos.y}`)) {
          action = { type: 'move', payload: { characterId: actor.id, position: pos, isDash: uiState.isDash }};
        }
        break;
      case 'follow_up_move':
        if (reachableCells?.has(`${pos.x},${pos.y}`)) {
          action = { type: 'follow_up_move', payload: { characterId: actor.id, position: pos, isDash: false }};
        }
        break;
      case 'shoot': {
        const target = battle.participants.find(p => p.position.x === pos.x && p.position.y === pos.y && isOpponent(p));
        if (target && uiState.weaponInstanceId) {
          action = { type: 'shoot', payload: { characterId: actor.id, targetId: target.id, weaponInstanceId: uiState.weaponInstanceId, isAimed: uiState.isAimed }};
        }
        break;
      }
      case 'brawling': {
        const target = battle.participants.find(p => p.position.x === pos.x && p.position.y === pos.y && isOpponent(p));
        if (target && distance(actor.position, target.position) <= 1) {
          action = { type: 'brawl', payload: { characterId: actor.id, targetId: target.id, weaponInstanceId: uiState.weaponInstanceId }};
        }
        break;
      }
    }
    
    if (action) {
        dispatchAction(action);
        cancelAction();
    }
  }, [activeParticipant, uiState, reachableCells, battle, dispatchAction, multiplayerRole, cancelAction]);

  const handleUseConsumable = useCallback((characterId: string, consumableId: string) => {
    dispatchAction({ type: 'use_consumable', payload: { characterId, consumableId } });
    cancelAction();
  }, [dispatchAction, cancelAction]);
  
  const getValidShootTargetsHandler = (attacker: BattleParticipant | undefined, weaponInstance: CharacterWeapon | null): BattleParticipant[] => {
      if (!attacker || !weaponInstance || !battle) return [];
      return getValidShootTargets(attacker, weaponInstance.weaponId, battle, multiplayerRole);
  };

  // New UI state handlers
  const selectMoveAction = (charId: string, isDash: boolean) => setUiState({ mode: 'move', isDash, characterId: charId });
  const selectShootAction = (charId: string, isAimed: boolean, availableWeapons: (Weapon & { instanceId: string })[]) => {
    if (availableWeapons.length === 1) {
      setUiState({ mode: 'shoot', isAimed, weaponInstanceId: availableWeapons[0].instanceId, characterId: charId });
    } else {
      setUiState({ mode: 'selectingShootWeapon', isAimed, characterId: charId });
    }
  };
  const selectWeaponForAction = (weaponInstanceId: string) => {
    if (uiState.mode === 'selectingShootWeapon') {
      setUiState({ mode: 'shoot', isAimed: uiState.isAimed, characterId: uiState.characterId, weaponInstanceId });
    }
  };
  const selectBrawlAction = (charId: string) => setUiState({ mode: 'selectingBrawlWeapon', characterId: charId });
  const selectBrawlWeapon = (weaponInstanceId?: string) => {
    if (uiState.mode === 'selectingBrawlWeapon') {
      setUiState({ mode: 'brawling', characterId: uiState.characterId, weaponInstanceId });
    }
  };
  const selectInteractAction = (charId: string) => {
    dispatchAction({ type: 'interact', payload: { characterId: charId }});
  };
  const selectFollowUpMove = (charId: string) => setUiState({ mode: 'follow_up_move', characterId: charId });
  
  const skipFollowUpMove = () => {
    if (multiplayerRole === 'host' || !multiplayerRole) {
        setBattle(b => {
            if (b) {
              b.followUpState = null;
            }
        });
    }
    cancelAction();
  }


  return {
    uiState,
    derivedData: {
      reachableCells,
      coverStatus,
      hoveredPath,
      interactionHighlights,
    },
    handlers: {
      selectMoveAction,
      selectShootAction,
      selectBrawlAction,
      selectInteractAction,
      selectFollowUpMove,
      skipFollowUpMove,
      selectWeaponForAction,
      selectBrawlWeapon,
      handleUseConsumable,
      handleGridClick,
      cancelAction,
      handleEndTurn,
      getValidShootTargets: getValidShootTargetsHandler,
      dispatchAction, // Expose for direct use if needed
    },
  };
};