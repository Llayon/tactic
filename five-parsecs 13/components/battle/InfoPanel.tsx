



import React, { useMemo } from 'react';
import { usePlayerActions } from '../../hooks/usePlayerActions';
import { useTranslation } from '../../i18n';
import ReactionRollPanel from './ReactionRollPanel';
import ParticipantInfo from './ParticipantInfo';
import ActionControls from './ActionControls';
import Button from '../ui/Button';
import { Loader } from 'lucide-react';
import useGameStore from '../../store';

const InfoPanel: React.FC = () => {
  const { t } = useTranslation();

  const battle = useGameStore(state => state.battle)!;
  const isProcessingEnemies = useGameStore(state => state.isProcessingEnemies);
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const selectedParticipantId = useGameStore(state => state.selectedParticipantId);
  const { setSelectedParticipantId, endTurn } = useGameStore(state => state.actions);

  const activeParticipantId = useGameStore(state => state.battle?.activeParticipantId);
  const participants = useGameStore(state => state.battle?.participants);

  const activeParticipant = useMemo(() => {
    return participants?.find(p => p.id === activeParticipantId);
  }, [participants, activeParticipantId]);
  
  const selectedParticipant = useMemo(() => {
    return participants?.find(p => p.id === selectedParticipantId);
  }, [participants, selectedParticipantId]);

  const { uiState } = usePlayerActions();
  
  const participantToDisplay = selectedParticipant || activeParticipant;

  const canPerformAction = useMemo(() => {
    if (!participantToDisplay) return false;
    if (multiplayerRole) {
      // In multiplayer, you can only control your own characters when it's your turn.
      return battle.activePlayerRole === multiplayerRole && participantToDisplay.id.startsWith(multiplayerRole);
    }
    // In solo, you can only control characters when it's their turn.
    return activeParticipant && participantToDisplay.id === activeParticipant.id;
  },[participantToDisplay, activeParticipant, battle.activePlayerRole, multiplayerRole]);


  const instructionText = useMemo(() => {
    if (!canPerformAction || !activeParticipant) return '';
    
    const actor = activeParticipant;
    
    const isPanicked = actor.activeEffects.some(e => e.sourceId === 'terrifying');
    if (isPanicked) return t('battle.infoPanel.panickedInstruction');

    if (battle.followUpState?.participantId === actor.id) {
        return t('battle.infoPanel.instructionFollowUp');
    }

    switch (uiState.mode) {
        case 'move':
            return uiState.isDash ? t('battle.infoPanel.instructionDash') : t('battle.infoPanel.instructionMove');
        case 'shoot':
            return t('battle.infoPanel.instructionShoot');
        case 'brawling':
        case 'selectingBrawlWeapon':
            return t('battle.infoPanel.instructionBrawl');
        default: return '';
    }
  }, [uiState, activeParticipant, canPerformAction, battle.followUpState, t]);


  if (battle.phase === 'reaction_roll') {
    return <ReactionRollPanel />;
  }

  const isOpponentTurn = multiplayerRole 
    ? battle.activePlayerRole !== multiplayerRole && battle.activePlayerRole !== null
    : battle.phase === 'enemy_actions';


  if (isOpponentTurn) {
    return (
      <div className="text-center p-4 bg-slate-900/50 rounded-md">
        <p className="font-bold text-red-400 font-orbitron">{t(multiplayerRole ? 'battle.phase.opponent_turn' : 'battle.phase.enemy_turn')}</p>
        {!multiplayerRole && <div className="flex items-center justify-center gap-2 mt-1">
          <Loader size={16} className="animate-spin text-red-400" />
        </div>}
      </div>
    );
  }

  if (!participantToDisplay) {
     if (multiplayerRole && battle.activePlayerRole === multiplayerRole) {
        return (
             <div className="text-center p-4 bg-slate-900/50 rounded-md">
                 <p className="font-bold text-green-400 font-orbitron">{t('battle.phase.your_turn')}</p>
                 <p className="text-slate-300 mt-2">{t('battle.infoPanel.selectCharacterToActivate')}</p>
                 <Button onClick={() => endTurn(null)} variant="primary" className="w-full mt-4">{t('buttons.endTurn')}</Button>
             </div>
        )
     }
    return (
      <div className="text-center p-4 bg-slate-900/50 rounded-md">
        {isProcessingEnemies ? <Loader size={16} className="animate-spin text-red-400" /> : t('battle.infoPanel.waiting')}
      </div>
    );
  }

  const isOpponent = multiplayerRole ? !participantToDisplay.id.startsWith(multiplayerRole) : participantToDisplay.type === 'enemy';

  return (
    <div className={`bg-slate-900/50 rounded-md p-3 border ${isOpponent ? 'border-red-500/30' : 'border-transparent'}`}>
      <ParticipantInfo participant={participantToDisplay} battle={battle} multiplayerRole={multiplayerRole} />

      <div className="border-t border-slate-700 pt-3 mt-3">
        {canPerformAction ? (
          <ActionControls
            participant={participantToDisplay}
          />
        ) : (
          <Button onClick={() => setSelectedParticipantId(null)} variant="secondary" className="w-full mt-4">
            {t('buttons.close')}
          </Button>
        )}
      </div>
       <div className="h-6 mt-2 text-center text-cyan-300 text-sm flex items-center justify-center transition-opacity duration-300" style={{ opacity: instructionText ? 1 : 0 }}>
         {instructionText}
      </div>
    </div>
  );
};

export default InfoPanel;
