import React, { useState, useEffect, useRef } from 'react';
import { Position, PlayerAction } from '../../types';
import Card from '../ui/Card';
import { useTranslation } from '../../i18n';
import { useBattleState } from '../../hooks/useBattleState';
import BattleGrid from './BattleGrid';
import InfoPanel from './InfoPanel';
import MissionPanel from './MissionPanel';
import BattleLog from './BattleLog';
import AnimationLayer from './AnimationLayer';
import { multiplayerService } from '../../services/multiplayerService';
import useGameStore from '../../store';
import { Loader } from 'lucide-react';

const BattleView: React.FC = () => {
  const { t } = useTranslation();
  const [hoveredPos, setHoveredPos] = useState<Position | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const gridContainerRef = useRef<HTMLDivElement>(null);

  // This hook now only contains the side effects for battle progression (e.g., AI turns)
  useBattleState(); 

  const battle = useGameStore(state => state.battle);
  const showEnemyTurnBanner = useGameStore(state => state.showEnemyTurnBanner);
  const endBattle = useGameStore(state => state.actions.endBattle);
  const abortMultiplayerBattle = useGameStore(state => state.actions.abortMultiplayerBattle);

  
  // Multiplayer data handling - still needs to live here to dispatch actions
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const dispatchAction = useGameStore(state => state.actions.dispatchAction);
  const setBattle = useGameStore(state => state.actions.setBattle);
  
  useEffect(() => {
    if (!multiplayerRole) return;

    const handleData = (message: any) => {
        if (message.type === 'PLAYER_ACTION' && multiplayerRole === 'host') {
            dispatchAction(message.payload as PlayerAction);
        } else if (message.type === 'BATTLE_UPDATE' && multiplayerRole === 'guest') {
            setBattle(draft => {
                // The host sends the entire battle object as the source of truth.
                // We merge it into our draft state to ensure perfect synchronization.
                Object.assign(draft, message.payload);
            });
        }
    };

    const handlePeerError = (err: any) => {
        if (err.message === 'connection-failed' || err.type === 'peer-unavailable') {
            // Give up and return to dashboard after showing an error
            // This is a terminal state
            abortMultiplayerBattle();
        }
    };

    const unsubData = multiplayerService.onData(handleData);
    const unsubReconnecting = multiplayerService.onReconnecting(() => setIsReconnecting(true));
    const unsubConnect = multiplayerService.onConnect(() => setIsReconnecting(false));
    const unsubError = multiplayerService.onPeerError(handlePeerError);

    return () => {
        unsubData();
        unsubReconnecting();
        unsubConnect();
        unsubError();
    };

  }, [multiplayerRole, dispatchAction, setBattle, abortMultiplayerBattle]);


  if (!battle) {
      return <div>Loading battle...</div>;
  }
  
  const BattleEndScreen = () => {
    if (battle.phase !== 'battle_over' || (battle.mission.status !== 'success' && battle.mission.status !== 'failure')) {
      return null;
    }

    const outcome = battle.mission.status;

    const titleKey = outcome === 'success' ? 'battle.victory' : 'battle.defeat';
    const messageKey = `missions.results.${battle.mission.type}.${outcome}`;
    
    return (
      <Card className="text-center py-10 lg:col-span-3">
        <h2 className={`text-5xl font-bold font-orbitron mb-4 ${outcome === 'success' ? 'text-green-400' : 'text-red-500'}`}>{t(titleKey)}</h2>
        <p className="text-slate-300 mb-8 max-w-md mx-auto">{t(messageKey)}</p>
        <button onClick={() => endBattle()} className="py-3 px-6 text-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-md">{t('buttons.returnToCampaign')}</button>
      </Card>
    );
  };

  if (battle.phase === 'battle_over') return <BattleEndScreen />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {isReconnecting && (
          <div className="fixed inset-0 bg-slate-900/80 flex flex-col items-center justify-center z-50 text-cyan-300 text-2xl font-orbitron animate-pulse backdrop-blur-sm">
              <Loader size={48} className="animate-spin mb-4" />
              {t('battle.multiplayerLobby.reconnecting')}
          </div>
      )}
      {showEnemyTurnBanner && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 text-red-500 text-6xl font-orbitron enemy-turn-banner pointer-events-none animate-fade-out">
          {t('battle.infoPanel.enemyTurnBanner')}
        </div>
      )}
      <div ref={gridContainerRef} className="lg:col-span-2 overflow-x-auto relative">
        <BattleGrid
            hoveredPos={hoveredPos}
            setHoveredPos={setHoveredPos}
        />
        <AnimationLayer gridRef={gridContainerRef} />
      </div>
      <div>
        <Card className="flex flex-col gap-4 h-full">
          <h3 className="text-xl font-bold font-orbitron">
            {t('battle.round')} {battle.round} <span className="text-cyan-400">|</span> {t(`battle.phase.${battle.phase}`)}
          </h3>
          <MissionPanel mission={battle.mission} />
          <InfoPanel />
          <BattleLog log={battle.log} />
        </Card>
      </div>
    </div>
  );
};

export default BattleView;