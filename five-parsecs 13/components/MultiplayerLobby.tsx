

import React, { useState, useEffect, useRef } from 'react';
import { multiplayerService } from '../services/multiplayerService';
import Card from './ui/Card';
import Button from './ui/Button';
import { useTranslation } from '../i18n';
import { Loader, Link, Wifi, WifiOff, Users } from 'lucide-react';
import { Crew } from '../types';
import useGameStore from '../store';

const MultiplayerLobby: React.FC = () => {
  const { t } = useTranslation();
  const [hostId, setHostId] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opponentCrew, setOpponentCrew] = useState<Crew | null>(null);
  
  const isHost = useGameStore(state => state.multiplayerRole === 'host');
  const joinId = useGameStore(state => state.joinId);
  const crew = useGameStore(state => state.crew);
  const { startMultiplayerBattle, setBattleFromLobby, sendFullBattleSync, abortMultiplayerBattle } = useGameStore(state => state.actions);

  const crewRef = useRef(crew);
  useEffect(() => {
    crewRef.current = crew;
  }, [crew]);
  
  const joinUrl = hostId ? `${window.location.origin}${window.location.pathname}?join=${hostId}` : '';

  useEffect(() => {
    const cleanups: (() => void)[] = [];
    if (!crew) return;

    const setup = async () => {
      cleanups.push(multiplayerService.onConnect(() => {
        setIsConnected(true);
        setError(null); // Clear errors on successful connection
        if (isHost) {
          multiplayerService.send({ type: 'CREW_SHARE', payload: crewRef.current! });
        }
      }));

      cleanups.push(multiplayerService.onServerDisconnect(() => {
        // This is a soft disconnect from the server, reconnect is automatic
        setIsConnected(false);
        setError(t('battle.multiplayerLobby.reconnecting'));
      }));

      cleanups.push(multiplayerService.onDisconnect(() => {
        // This is a hard disconnect from the peer
        setIsConnected(false);
        setOpponentCrew(null);
      }));
      
      cleanups.push(multiplayerService.onPeerError((err: any) => {
        let errorMessage;
        if (err.message === 'connection-failed') {
            errorMessage = t('battle.multiplayerLobby.connectionFailed');
            // This is a terminal error, so we should probably offer a way out.
            setTimeout(() => abortMultiplayerBattle(), 5000);
        } else if (err.type === 'peer-unavailable') {
            errorMessage = t('battle.multiplayerLobby.peerUnavailable');
        } else if (err.type === 'network' || err.type === 'server-error') {
            errorMessage = t('battle.multiplayerLobby.serverError');
        } else {
             errorMessage = t('battle.multiplayerLobby.connectionLost');
        }
        setError(errorMessage);
        setIsConnected(false);
      }));

      cleanups.push(multiplayerService.onData((message) => {
        if (message.type === 'CREW_SHARE') {
          setOpponentCrew(message.payload);
          if (!isHost) {
             multiplayerService.send({ type: 'CREW_SHARE', payload: crewRef.current! });
          }
        }
        if (message.type === 'START_BATTLE') {
          setBattleFromLobby(message.payload, 'guest');
        }
      }));

      cleanups.push(multiplayerService.onSyncRequest(() => {
        sendFullBattleSync();
      }));

      cleanups.push(multiplayerService.onReconnecting(() => {
        setError(t('battle.multiplayerLobby.reconnecting'));
        setIsConnected(false);
      }));
      
      try {
        if (isHost) {
          const id = await multiplayerService.host();
          setHostId(id);
        } else if (joinId) {
          await multiplayerService.join(joinId);
        }
      } catch (e: any) {
        let errorMessage = t('battle.multiplayerLobby.connectionLost');
        if (e.type === 'peer-unavailable') {
            errorMessage = t('battle.multiplayerLobby.peerUnavailable');
        } else if (e.type === 'network' || e.type === 'server-error') {
            errorMessage = t('battle.multiplayerLobby.serverError');
        }
        setError(errorMessage);
      }
    };
    
    setup();

    return () => {
      cleanups.forEach(cleanup => cleanup());
      // Do not disconnect here, the connection needs to persist into the battle view.
      // The connection will be properly terminated on game reset, battle end, or error.
    };
  }, [isHost, joinId, setBattleFromLobby, t, crew, sendFullBattleSync, abortMultiplayerBattle]);
  
  const handleStartBattle = () => {
     if (!isHost || !opponentCrew || !crew) return;
     startMultiplayerBattle(crew, opponentCrew);
  };

  const ConnectionStatus = () => (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm ${isConnected ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
      {isConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
      <span>{isConnected ? t('battle.multiplayerLobby.connectionStatusConnected') : t('battle.multiplayerLobby.connectionStatusDisconnected')}</span>
    </div>
  );
  
  if (!crew) return null;

  return (
    <Card className="max-w-2xl mx-auto text-center">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold font-orbitron text-cyan-300">{t('battle.multiplayerLobby.title')}</h2>
        <ConnectionStatus />
      </div>

      {isHost && !isConnected && !error && (
        <div className="space-y-4">
          <p className="text-slate-300">{t('battle.multiplayerLobby.inviteMessage')}</p>
          {hostId ? (
            <div className="p-3 bg-slate-900 rounded-md flex items-center gap-3">
              <Link size={20} className="text-cyan-400" />
              <input type="text" readOnly value={joinUrl} className="bg-transparent text-slate-100 w-full focus:outline-none" />
              <Button onClick={() => navigator.clipboard.writeText(joinUrl)}>{t('buttons.copy')}</Button>
            </div>
          ) : (
             <Loader className="animate-spin mx-auto text-cyan-400" />
          )}
          <p className="text-slate-400">{t('battle.multiplayerLobby.waitingForOpponent')}</p>
        </div>
      )}
      
      {!isHost && !isConnected && !error && (
        <div className="space-y-4">
          <Loader className="animate-spin mx-auto text-cyan-400" />
          <p className="text-slate-300">{t('battle.multiplayerLobby.connectingToHost')}</p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-900/50 text-red-300 rounded-md">
          <h3 className="font-bold">{t('battle.multiplayerLobby.connectionErrorTitle')}</h3>
          <p>{error}</p>
          {error === t('battle.multiplayerLobby.reconnecting') && <Loader className="animate-spin mx-auto text-cyan-400 mt-2" />}
          {error !== t('battle.multiplayerLobby.reconnecting') && (
            <Button onClick={() => window.location.href = window.location.pathname} className="mt-4">{t('battle.multiplayerLobby.returnToMenu')}</Button>
          )}
        </div>
      )}

      {isConnected && (
        <div className="space-y-6 animate-fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-left">
                <Card className="bg-slate-900/50 border-cyan-700">
                    <h3 className="font-bold text-lg text-cyan-400">{t(isHost ? 'battle.multiplayerLobby.yourCrew' : 'battle.multiplayerLobby.hostCrew')}</h3>
                    <p>{isHost ? crew.name : opponentCrew?.name || t('battle.multiplayerLobby.waitingForInfo')}</p>
                    <p className="text-sm text-slate-400 flex items-center gap-2 mt-1">
                        <Users size={14} /> 
                        {t('battle.multiplayerLobby.members', { count: isHost ? crew.members.length : opponentCrew?.members.length || '...' })}
                    </p>
                </Card>
                <Card className="bg-slate-900/50 border-red-700">
                    <h3 className="font-bold text-lg text-red-400">{t(!isHost ? 'battle.multiplayerLobby.yourCrew' : 'battle.multiplayerLobby.opponentCrew')}</h3>
                    <p>{!isHost ? crew.name : opponentCrew?.name || t('battle.multiplayerLobby.waitingForInfo')}</p>
                    <p className="text-sm text-slate-400 flex items-center gap-2 mt-1">
                        <Users size={14} />
                        {t('battle.multiplayerLobby.members', { count: !isHost ? crew.members.length : opponentCrew?.members.length || '...' })}
                    </p>
                </Card>
            </div>
            
            {isHost && (
                <Button onClick={handleStartBattle} disabled={!opponentCrew} variant="primary">
                    {t('battle.multiplayerLobby.startBattle')}
                </Button>
            )}

            {!isHost && (
                <p className="text-slate-300 flex items-center justify-center gap-2">
                    <Loader size={16} className="animate-spin" />
                    {t('battle.multiplayerLobby.waitingForHost')}
                </p>
            )}
        </div>
      )}
    </Card>
  );
};

export default MultiplayerLobby;