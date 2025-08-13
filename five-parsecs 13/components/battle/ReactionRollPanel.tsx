


import React, { useCallback, useMemo, useState } from 'react';
import { BattleParticipant } from '../../types';
import Button from '../ui/Button';
import { useTranslation } from '../../i18n';
import { Dices, RotateCw, Loader } from 'lucide-react';
import { calculateEffectiveStats } from '../../services/participantUtils';
import useGameStore from '../../store';

type ReactionRollPanelProps = {};

const ReactionRollPanel: React.FC<ReactionRollPanelProps> = () => {
  const { t } = useTranslation();
  
  const battle = useGameStore(state => state.battle)!;
  const campaign = useGameStore(state => state.campaign)!;
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const { updateCampaign, setBattle, dispatchAction, advancePhase } = useGameStore(state => state.actions);

  const [isRolling, setIsRolling] = useState(false);
  
  const handleRollInitiative = useCallback(() => {
    if (multiplayerRole) {
      setIsRolling(true);
      // Fallback to reset loading state in case of an error
      setTimeout(() => setIsRolling(false), 5000);
    }
    dispatchAction({ type: 'roll_initiative', payload: {} });
  }, [dispatchAction, multiplayerRole]);

  const handleSeizeInitiative = useCallback(() => {
    if (campaign.storyPoints > 0 && !battle.reactionRerollsUsed) {
      updateCampaign(c => { c.storyPoints -= 1; });
      setBattle(b => {
          b.reactionRerollsUsed = true;
          b.log.push({ key: 'log.info.initiativeReroll' });
          b.reactionRolls = {};
          b.quickActionOrder = [];
          b.slowActionOrder = [];
      });
      setTimeout(() => handleRollInitiative(), 50);
    }
  }, [campaign, battle.reactionRerollsUsed, updateCampaign, setBattle, handleRollInitiative]);
  
  const renderMultiplayerPanel = () => {
    const hostChars = useMemo(() => battle.participants.filter(p => p.id.startsWith('host')), [battle.participants]);
    const guestChars = useMemo(() => battle.participants.filter(p => p.id.startsWith('guest')), [battle.participants]);

    const hostTeamHasRolled = hostChars.some(p => battle.reactionRolls[p.id]);
    const guestTeamHasRolled = guestChars.some(p => battle.reactionRolls[p.id]);

    const myTeamHasRolled = multiplayerRole === 'host' ? hostTeamHasRolled : guestTeamHasRolled;
    const firstPlayerHasRolled = battle.firstPlayerRole === 'host' ? hostTeamHasRolled : guestTeamHasRolled;

    const isMyTurnToRoll = 
      (multiplayerRole === battle.firstPlayerRole && !myTeamHasRolled) || 
      (multiplayerRole !== battle.firstPlayerRole && firstPlayerHasRolled && !myTeamHasRolled);
    
    const bothHaveRolled = hostTeamHasRolled && guestTeamHasRolled;

    let statusMessage = '';
    if (!isMyTurnToRoll && !bothHaveRolled) {
        if (myTeamHasRolled) {
             statusMessage = t('battle.reactionPhase.waitingFor.secondPlayer');
        } else {
             statusMessage = t('battle.reactionPhase.waitingFor.firstPlayer');
        }
    }
    
    const RollDisplay = ({ title, characters }: {title: string, characters: BattleParticipant[]}) => (
        <div className="text-left space-y-2 text-sm p-3 bg-slate-800/50 rounded-md max-h-32 overflow-y-auto">
            <h5 className="font-bold text-slate-300 border-b border-slate-700 pb-1 mb-2 sticky top-0 bg-slate-800/50 backdrop-blur-sm">{title}</h5>
            {characters.map(char => {
                const result = battle.reactionRolls[char.id];
                if (!result) {
                    return (
                        <div key={char.id} className="flex justify-between items-center opacity-50">
                            <span>{char.name}</span>
                            <span>...</span>
                        </div>
                    );
                }
                
                const effectiveStats = calculateEffectiveStats(char, 'reaction_roll');
                const reactionStat = effectiveStats.reactions;

                return (
                    <div key={char.id} className="flex justify-between items-center animate-fade-in">
                        <span>{char.name}</span>
                        <div className="flex items-center gap-3">
                            <span className="text-slate-400 text-xs">(Roll: {result.roll} vs {reactionStat})</span>
                            {result.success ? 
                                <span className="font-bold text-green-400">{t('battle.reactionPhase.success')}</span> :
                                <span className="font-bold text-red-500">{t('battle.reactionPhase.fail')}</span>
                            }
                        </div>
                    </div>
                );
            })}
        </div>
    );
    
    const yourTitle = t('battle.multiplayerLobby.yourCrew');
    const opponentTitle = t('battle.multiplayerLobby.opponentCrew');
    const anyoneHasRolled = hostTeamHasRolled || guestTeamHasRolled;

    return (
        <div className="space-y-4">
            {anyoneHasRolled && (
                <>
                    <RollDisplay 
                        title={multiplayerRole === 'host' ? yourTitle : opponentTitle} 
                        characters={hostChars}
                    />
                    <RollDisplay 
                        title={multiplayerRole === 'guest' ? yourTitle : opponentTitle} 
                        characters={guestChars}
                    />
                </>
            )}

            <div className="min-h-[50px] flex items-center justify-center">
              {isMyTurnToRoll && !bothHaveRolled && (
                  <div className="flex flex-wrap gap-2 justify-center">
                      <Button onClick={handleRollInitiative} variant="primary" isLoading={isRolling} disabled={isRolling}>
                          <Dices size={16} /> {t('buttons.rollInitiative')}
                      </Button>
                  </div>
              )}
              {statusMessage && (
                  <div className="flex items-center justify-center gap-2 text-slate-400 pt-2 animate-fade-in">
                      <Loader size={16} className="animate-spin" />
                      <span>{statusMessage}</span>
                  </div>
              )}
            </div>
        </div>
    );
  }

  const renderSoloPanel = () => {
    const hasRolled = Object.keys(battle.reactionRolls).length > 0;
    const playerCharacters = useMemo(() => battle.participants.filter(p => p.type === 'character'), [battle.participants]);

    return !hasRolled ? (
      <div className="flex flex-wrap gap-2 justify-center">
        <Button onClick={handleRollInitiative}><Dices size={16} /> {t('buttons.rollInitiative')}</Button>
        <Button onClick={handleSeizeInitiative} disabled={campaign.storyPoints <= 0 || battle.reactionRerollsUsed}>
            <RotateCw size={16} /> {t('buttons.seizeInitiative', { storyPoints: campaign.storyPoints })}
        </Button>
      </div>
    ) : (
      <div className="space-y-4">
        <div className="text-left space-y-2 text-sm max-h-48 overflow-y-auto p-2 bg-slate-800/50 rounded-md">
            {playerCharacters.map(char => {
                const result = battle.reactionRolls[char.id];
                if (!result) return null;
                
                const effectiveStats = calculateEffectiveStats(char, 'reaction_roll');
                const reactionStat = effectiveStats.reactions;

                return (
                    <div key={char.id} className="flex justify-between items-center animate-fade-in">
                        <span>{char.name}</span>
                        <div className="flex items-center gap-3">
                            <span className="text-slate-400 text-xs">(Roll: {result.roll} vs {reactionStat})</span>
                            {result.success ? 
                                <span className="font-bold text-green-400">{t('battle.reactionPhase.success')}</span> :
                                <span className="font-bold text-red-500">{t('battle.reactionPhase.fail')}</span>
                            }
                        </div>
                    </div>
                )
            })}
        </div>
        <div className="flex flex-wrap gap-2 justify-center">
          <Button onClick={() => advancePhase()} variant="primary">{t('buttons.startRound')}</Button>
          <Button onClick={handleSeizeInitiative} disabled={campaign.storyPoints <= 0 || battle.reactionRerollsUsed}>
            <RotateCw size={16} /> {t('buttons.seizeInitiative', { storyPoints: campaign.storyPoints })}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-900/50 rounded-md p-4 text-center">
      <h4 className="font-bold text-lg font-orbitron text-cyan-400 mb-3">{t('battle.reactionPhase.title')}</h4>
      {multiplayerRole ? renderMultiplayerPanel() : renderSoloPanel()}
    </div>
  );
};

export default ReactionRollPanel;