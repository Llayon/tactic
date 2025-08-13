import React, { useEffect, useMemo } from 'react';
import { applyEnemyAction } from '../services/battleLogic';
import useGameStore from '../store';
import { getEnemyAIAction } from '../services/aiLogic';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const useBattleState = () => {
  const battle = useGameStore(state => state.battle)!;
  const isProcessingEnemies = useGameStore(state => state.isProcessingEnemies);
  const showEnemyTurnBanner = useGameStore(state => state.showEnemyTurnBanner);
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const { setBattle, advancePhase, setIsProcessingEnemies, setShowEnemyTurnBanner, endTurn, setAnimation, setAnimatingParticipantId, setSelectedParticipantId } = useGameStore(state => state.actions);
  const activeParticipantId = useGameStore(state => state.battle?.activeParticipantId);
  
  const activeParticipant = useMemo(() => {
    if (!battle) return undefined;
    return battle.participants.find(p => p.id === activeParticipantId);
  }, [battle?.participants, activeParticipantId]);


  // AI Processing (Solo only)
  useEffect(() => {
    // Guard clause to prevent running on multiplayer or when not in the correct phase or already processing.
    if (multiplayerRole || !battle || battle.phase !== 'enemy_actions' || isProcessingEnemies) {
      return;
    }

    const enemyIdsToAct = battle.enemyTurnOrder.filter(id => {
      const p = battle.participants.find(p => p.id === id);
      return p && p.type === 'enemy' && p.status !== 'casualty' && p.status !== 'dazed';
    });

    const processEnemies = async () => {
      // Use a for...of loop for async iteration
      for (const enemyId of enemyIdsToAct) {
        const currentState = useGameStore.getState();
        if (!currentState.battle || currentState.battle.phase === 'battle_over') {
          break; // Exit the loop if the battle has ended during another enemy's turn
        }
        
        // Step 1: Set active participant
        setBattle(b => { b.activeParticipantId = enemyId; });
        await sleep(200);

        // Step 2: Decide Action & Set Animation
        const battleForAI = useGameStore.getState().battle!;
        const enemyInfo = battleForAI.participants.find(p => p.id === enemyId);
        
        if (!enemyInfo) {
          console.error(`AI Error: Could not find enemy data for ID ${enemyId}. Skipping turn.`);
          await sleep(500);
          continue; // next enemy
        }
        
        const actionPlan = getEnemyAIAction(enemyInfo, battleForAI, enemyInfo.status === 'stunned');
        
        let animationDuration = 500;
        let requiresAnimation = false;

        if (actionPlan.type === 'move' && actionPlan.path.length > 1) {
          animationDuration = 1000;
          requiresAnimation = true;
          setAnimatingParticipantId(enemyId);
          setAnimation({ type: 'move', path: actionPlan.path, id: `${Date.now()}-${Math.random()}` });
        } else if (actionPlan.type === 'shoot') {
          const target = battleForAI.participants.find(p => p.id === actionPlan.targetId);
          if (target) {
            animationDuration = 600;
            requiresAnimation = true;
            setAnimation({ type: 'shoot', from: enemyInfo.position, to: target.position, id: `${Date.now()}-${Math.random()}` });
          } else {
              animationDuration = 100; // no target, just a small pause
          }
        }

        // Step 3: Wait for animation to finish (or a standard delay if no animation)
        await sleep(animationDuration);

        // Step 4: Apply Game Logic
        setBattle(b => {
          const logs = applyEnemyAction(b, enemyId, actionPlan, multiplayerRole);
          b.log.push(...logs);
        });

        // Step 5: Clear Animation (after a short delay for render)
        await sleep(50);
        if (requiresAnimation) {
          setAnimation(null);
          setAnimatingParticipantId(null);
        }

        // Step 6: Pause before next enemy acts
        await sleep(500);
      }

      // After all enemies have acted
      const finalBattleState = useGameStore.getState().battle;
      if (finalBattleState && finalBattleState.phase !== 'battle_over') {
        setSelectedParticipantId(null);
        advancePhase();
      }
      setIsProcessingEnemies(false);
    };

    const startEnemyPhase = async () => {
      setIsProcessingEnemies(true);
      setShowEnemyTurnBanner(true);
      await sleep(1500);
      setShowEnemyTurnBanner(false);
      await processEnemies();
    };

    startEnemyPhase();

  }, [battle?.phase, battle?.enemyTurnOrder.join(','), isProcessingEnemies]); // Trigger only when phase or enemy order changes
  
  // Auto-end turn if the active character runs out of actions.
  useEffect(() => {
    const hasPendingFollowUp = battle.followUpState?.participantId === activeParticipant?.id;

    if (activeParticipant && activeParticipant.actionsRemaining <= 0 && !hasPendingFollowUp && battle.phase !== 'battle_over') {
        const timer = setTimeout(() => {
            const latestBattle = useGameStore.getState().battle;
            if (!latestBattle) return;

            const currentActiveParticipant = latestBattle.participants.find(p => p.id === latestBattle.activeParticipantId);
            const stillHasPendingFollowUp = latestBattle.followUpState?.participantId === currentActiveParticipant?.id;
            
            if (currentActiveParticipant && currentActiveParticipant.actionsRemaining <= 0 && !stillHasPendingFollowUp) {
                 endTurn(currentActiveParticipant.id);
            }
        }, 500);

        return () => clearTimeout(timer);
    }
  }, [activeParticipant?.actionsRemaining, activeParticipant?.id, battle.phase, battle.followUpState]);

  // Auto-advance logic for phases
  useEffect(() => {
    if (battle.phase === 'battle_over' || isProcessingEnemies) return;

    let shouldAdvance = false;

    if (battle.phase === 'end_round') {
        shouldAdvance = true;
    } else if ((battle.phase === 'quick_actions' || battle.phase === 'slow_actions') && battle.activeParticipantId === null && battle.currentTurnIndex === -1) {
       shouldAdvance = true;
    }

    if (shouldAdvance) {
        const delay = battle.phase === 'end_round' ? 1500 : 300;
        const timer = setTimeout(() => advancePhase(), delay);
        return () => clearTimeout(timer);
    }
  }, [battle.phase, battle.activeParticipantId, battle.currentTurnIndex, isProcessingEnemies, advancePhase]);

  return {
    activeParticipant,
    isProcessingEnemies,
    showEnemyTurnBanner,
    advancePhase,
  };
};