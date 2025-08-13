import React, { useMemo } from 'react';
import { BattleParticipant, Weapon, Battle, MultiplayerRole } from '../../types';
import { useTranslation } from '../../i18n';
import Button from '../ui/Button';
import { getWeaponById, getConsumableById } from '../../services/gameLogic';
import { distance } from '../../services/gridUtils';
import { Move, Footprints, Swords, Target, Crosshair, Ban, Pill, SkipForward, Wind, Hand, Search } from 'lucide-react';
import { usePlayerActions } from '../../hooks/usePlayerActions';
import useGameStore from '../../store';
import Tooltip from '../ui/Tooltip';

type ActionControlsProps = {
  participant: BattleParticipant;
};

const ActionControls: React.FC<ActionControlsProps> = ({ participant }) => {
  const { t } = useTranslation();
  
  const battle = useGameStore(state => state.battle)!;
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const handleEndTurn = useGameStore(state => state.actions.endTurn);

  const playerActions = usePlayerActions();
  const { uiState, handlers } = playerActions;

  const availableRangedWeapons = useMemo(() =>
    participant.weapons
        .map(cw => {
            const weaponData = getWeaponById(cw.weaponId);
            return weaponData && weaponData.range !== 'brawl' ? { ...weaponData, instanceId: cw.instanceId } : null;
        })
        .filter((w): w is Weapon & { instanceId: string } => !!w),
    [participant.weapons]
  );

  const availableBrawlWeapons = useMemo(() =>
    participant.weapons
        .map(cw => {
            const weaponData = getWeaponById(cw.weaponId);
            return weaponData && (weaponData.traits.includes('melee') || weaponData.traits.includes('pistol')) ? { ...weaponData, instanceId: cw.instanceId } : null;
        })
        .filter((w): w is Weapon & { instanceId: string } => !!w),
    [participant.weapons]
  );
    
  const isEngaged = useMemo(() => battle.participants.some(other => {
    if (other.id === participant.id || other.status === 'casualty') return false;
    
    const isOpponent = multiplayerRole
      ? !other.id.startsWith(multiplayerRole) // Multiplayer: opponent is not on my team
      : other.type !== participant.type;      // Solo: opponent is a different type
      
    return isOpponent && distance(participant.position, other.position) <= 1;
  }), [battle.participants, participant, multiplayerRole]);
  
  const interaction = useMemo(() => {
    if (participant.actionsTaken.combat || participant.actionsTaken.dash) return null;
    const { mission } = battle;
    const objectivePos = mission.objectivePosition;

    // Check for item pickup first, as it's a common interaction for multiple mission types
    if ((mission.type === 'Acquire' || mission.type === 'Deliver') && mission.itemPosition && distance(participant.position, mission.itemPosition) <= 1) {
      return { textKey: 'buttons.pickupItem', icon: Hand };
    }
    
    switch (mission.type) {
      case 'Access': {
        if (objectivePos) {
          const distToObjective = distance(participant.position, objectivePos);
          const canAccessRemotely = participant.type === 'character' && participant.classId === 'engineer' && distToObjective <= 6;
          if (distToObjective === 0 || canAccessRemotely) {
            return { textKey: 'buttons.accessConsole', icon: Hand };
          }
        }
        break;
      }
      case 'Acquire': {
        // This is now handled by the common check above, but we keep the case for clarity
        break;
      }
       case 'Deliver': {
        if (objectivePos && mission.itemCarrierId === participant.id && distance(participant.position, objectivePos) === 0) {
            return { textKey: 'buttons.placePackage', icon: Hand };
        }
        break;
      }
      case 'Patrol': {
        const patrolableTerrain = battle.terrain.find(t => 
            mission.patrolPoints?.some(p => !p.visited && p.id === t.id) &&
            distance(participant.position, {x: t.position.x + Math.floor(t.size.width/2), y: t.position.y + Math.floor(t.size.height/2)}) <= 2
        );
        if(patrolableTerrain) {
            return { textKey: 'buttons.scanArea', icon: Hand };
        }
        break;
      }
      case 'Search': {
        if (objectivePos && mission.searchRadius && distance(participant.position, objectivePos) <= mission.searchRadius) {
            const isAlreadySearched = mission.searchedPositions?.some(p => p.x === participant.position.x && p.y === participant.position.y);
            if (!isAlreadySearched) {
                return { textKey: 'buttons.search', icon: Search };
            }
        }
        break;
      }
      default: return null;
    }
    return null;
  }, [participant, battle]);

  const canFollowUp = battle.followUpState?.participantId === participant.id;
  const isPanicked = participant.activeEffects.some(e => e.sourceId === 'terrifying');
  const hasStillEffect = participant.activeEffects.some(e => e.sourceId === 'still');
  const hasPreventMoveEffect = participant.activeEffects.some(e => e.preventMovement);
  const actionsLeft = participant.actionsRemaining;
  
  const characterConsumables = participant.type === 'character' ? participant.consumables.map(cId => getConsumableById(cId)).filter(c => c && c.id !== 'stim-pack') : [];
  const combatActionForConsumableNeeded = (participant.consumablesUsedThisTurn || 0) > 0;

  if (isPanicked) {
    return (
      <div className="bg-orange-900/30 p-2 rounded-md">
        <p className="text-xs text-orange-400 uppercase font-bold mb-2">{t('battle.infoPanel.panickedTitle')}</p>
        <p className="text-sm mb-3">{t('battle.infoPanel.panickedDesc')}</p>
        <Button onClick={() => handlers.selectMoveAction(participant.id, false)} selected={uiState.mode === 'move'} variant='danger' className="w-full">
          <Wind size={16} /> {t('buttons.flee')}
        </Button>
      </div>
    );
  }

  if (canFollowUp) {
    return (
      <div className="bg-green-900/30 p-2 rounded-md">
        <p className="text-xs text-green-400 uppercase font-bold mb-2">{t('battle.infoPanel.brawlWonTitle')}</p>
        <p className="text-sm mb-3">{t('battle.infoPanel.brawlWonDesc')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => handlers.selectFollowUpMove(participant.id)} selected={uiState.mode === 'follow_up_move'}><Move size={16} /> {t('buttons.followUpMove')}</Button>
          <Button onClick={handlers.skipFollowUpMove} variant="secondary"><SkipForward size={16} /> {t('buttons.followUpSkip')}</Button>
        </div>
      </div>
    );
  }

  const baseActionDisabled = actionsLeft <= 0 || participant.actionsTaken.combat || participant.actionsTaken.interact;

  return (
    <div className="space-y-3">
      {/* Main Actions Panel */}
      <div>
        <p className="text-xs text-slate-400 uppercase font-bold mb-2">{t('battle.infoPanel.actionsTitle', { actionsLeft })}</p>
        <div className="grid grid-cols-2 gap-2">
          <Tooltip content={t('tooltips.actions.move')} className="flex">
            <Button className="w-full" onClick={() => handlers.selectMoveAction(participant.id, false)} disabled={baseActionDisabled || participant.actionsTaken.move || hasStillEffect || hasPreventMoveEffect} selected={uiState.mode === 'move' && !uiState.isDash}><Move size={16} /> {t('buttons.move')}</Button>
          </Tooltip>
          <Tooltip content={t('tooltips.actions.dash')} className="flex">
            <Button className="w-full" onClick={() => handlers.selectMoveAction(participant.id, true)} disabled={baseActionDisabled || participant.actionsTaken.move || hasStillEffect || hasPreventMoveEffect} selected={uiState.mode === 'move' && uiState.isDash}><Footprints size={16} /> {t('buttons.dash')}</Button>
          </Tooltip>
          
          {interaction && (
             <Tooltip content={t('tooltips.actions.interact')} className="col-span-2 flex">
               <Button className="w-full" onClick={() => handlers.selectInteractAction(participant.id)} disabled={baseActionDisabled} selected={uiState.mode === 'interact'} variant="primary">
                {React.createElement(interaction.icon, { size: 16 })}
                {t(interaction.textKey)}
                </Button>
             </Tooltip>
          )}

          {isEngaged ? (
            <Tooltip content={t('tooltips.actions.brawl')} className="col-span-2 flex">
              <Button className="w-full" onClick={() => handlers.selectBrawlAction(participant.id)} disabled={baseActionDisabled || participant.actionsTaken.dash} variant="danger" selected={uiState.mode === 'selectingBrawlWeapon' || uiState.mode === 'brawling'}><Swords size={16} /> {t('buttons.brawl')}</Button>
            </Tooltip>
          ) : (
            <>
              <Tooltip content={t('tooltips.actions.snapShot')} className="flex">
                <Button 
                  className="w-full"
                  onClick={() => handlers.selectShootAction(participant.id, false, availableRangedWeapons)} 
                  disabled={baseActionDisabled || participant.actionsTaken.dash || availableRangedWeapons.length === 0} 
                  selected={(uiState.mode === 'selectingShootWeapon' || uiState.mode === 'shoot') && !uiState.isAimed}
                >
                    <Target size={16} /> {t('buttons.snapShot')}
                </Button>
              </Tooltip>
              <Tooltip content={t('tooltips.actions.aimedShot')} className="flex">
                <Button 
                  className="w-full"
                  onClick={() => handlers.selectShootAction(participant.id, true, availableRangedWeapons)} 
                  disabled={baseActionDisabled || participant.actionsTaken.move || participant.actionsTaken.dash || availableRangedWeapons.length === 0 || actionsLeft < 2 || participant.status === 'stunned'} 
                  selected={(uiState.mode === 'selectingShootWeapon' || uiState.mode === 'shoot') && uiState.isAimed}
                >
                    <Crosshair size={16} /> {t('buttons.aimedShot')}
                </Button>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {/* Conditional Sub-Panels for Selection */}
      {(uiState.mode === 'selectingShootWeapon' || uiState.mode === 'selectingBrawlWeapon') && (
        <div className="p-2 bg-slate-800 rounded-md animate-fade-in border border-slate-700">
          {uiState.mode === 'selectingShootWeapon' && (
            <>
              <p className="text-xs text-slate-400 uppercase font-bold mb-2">{t('battle.infoPanel.selectWeaponTitle', { shotType: uiState.isAimed ? t('battle.infoPanel.shotTypeAimed') : t('battle.infoPanel.shotTypeSnap') })}</p>
              <div className="space-y-2">
                {availableRangedWeapons.map(w => (
                  <Button key={w.instanceId} onClick={() => handlers.selectWeaponForAction(w.instanceId)} variant='secondary' className="w-full justify-start text-sm py-2">
                    {t(`weapons.${w.id}`)}
                  </Button>
                ))}
              </div>
            </>
          )}

          {uiState.mode === 'selectingBrawlWeapon' && (
            <>
              <p className="text-xs text-slate-400 uppercase font-bold mb-2">{t('battle.infoPanel.chooseBrawlWeaponTitle')}</p>
              <div className="space-y-2">
                {availableBrawlWeapons.map(w => (
                  <Button key={w.instanceId} onClick={() => handlers.selectBrawlWeapon(w.instanceId)} variant='secondary' className="w-full justify-start text-sm py-2">{t(`weapons.${w.id}`)} {t('battle.infoPanel.meleeBonus', { bonus: w.traits.includes('melee') ? 2 : 1 })}</Button>
                ))}
                <Button onClick={() => handlers.selectBrawlWeapon(undefined)} variant='secondary' className="w-full justify-start text-sm py-2">{t('battle.infoPanel.unarmedBonus')}</Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Consumables Panel */}
      {characterConsumables.length > 0 && (
        <div>
          <p className="text-xs text-slate-400 uppercase font-bold mb-2">{t('battle.infoPanel.consumablesTitle', { costType: combatActionForConsumableNeeded ? t('battle.infoPanel.costTypeAction') : t('battle.infoPanel.costTypeFree') })}</p>
          <div className="grid grid-cols-2 gap-2">
            {characterConsumables.map(c => c && (
              <Button key={c.id} onClick={() => handlers.handleUseConsumable(participant.id, c.id)} variant="secondary" disabled={combatActionForConsumableNeeded && baseActionDisabled} className="text-xs py-1">
                <Pill size={14} /> {t(`consumables.${c.id}`)}
              </Button>
            ))}
          </div>
        </div>
      )}
      
      {/* Final Controls */}
      {uiState.mode !== 'idle' && <Button onClick={handlers.cancelAction} variant="danger" className="w-full mt-3"><Ban size={16} /> {t('buttons.cancel')}</Button>}
      <Button onClick={() => handleEndTurn(participant.id)} variant="primary" className="w-full mt-3">{t('buttons.endTurn')}</Button>
    </div>
  );
};

export default ActionControls;