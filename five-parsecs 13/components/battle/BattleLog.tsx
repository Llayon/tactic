

import React, { useRef, useEffect } from 'react';
import { LogEntry } from '../../types';
import { useTranslation } from '../../i18n';
import { Swords, Target, Footprints, Brain, Zap, Heart, Move, Dices, RotateCw, Skull, Hand, Crosshair, Sparkles, Shield, Ban, SkipForward, Pill, Hourglass, Wind } from 'lucide-react';

type BattleLogProps = {
  log: (string | LogEntry)[];
};

const BattleLog: React.FC<BattleLogProps> = ({ log }) => {
  const { t } = useTranslation();
  const logContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [log]);

  const renderLogMessage = (logEntry: string | LogEntry, index: number) => {
    let msg: string;
    let keyForIcon = '';
    let source: 'player' | 'enemy' | 'host' | 'guest' | undefined = undefined;

    const translateName = (nameStr: string): string => {
        if (nameStr.includes('_') && nameStr.includes(' #')) {
            const nameParts = nameStr.split(' #');
            const templateId = nameParts[0];
            const number = nameParts[1];
            return `${t(`enemies.${templateId}`)} #${number}`;
        }
        return nameStr;
    };

    if (typeof logEntry === 'string') {
        msg = logEntry;
        keyForIcon = logEntry;
    } else {
        source = logEntry.source;
        const processedParams: Record<string, string|number> = {};
        if (logEntry.params) {
            for (const [paramKey, paramValue] of Object.entries(logEntry.params)) {
                let value = String(paramValue);
                if (['attacker', 'defender', 'name', 'target', 'winner', 'loser'].includes(paramKey)) {
                  value = translateName(String(paramValue));
                } else if (paramKey === 'weapon') value = t(`weapons.${paramValue}`);
                else if (paramKey === 'consumable') value = t(`consumables.${paramValue}`);
                else if (paramKey === 'device') value = t(`protective_devices.${paramValue}`);
                else if (paramKey === 'reason' && typeof paramValue === 'string') {
                    // Check if reason is a translation key, otherwise use as is
                    const translatedReason = t(paramValue);
                    value = translatedReason === paramValue ? String(paramValue) : translatedReason;
                }
                
                processedParams[paramKey] = value;
            }
        }
        msg = t(logEntry.key, processedParams);
        keyForIcon = logEntry.key;
    }
    
    const isEnemyMsg = source === 'enemy';
    const isErrorMsg = keyForIcon.includes('error');
    let icon = null;

    if (msg.startsWith('---')) {
        return <p key={index} className="font-bold text-cyan-400 text-center tracking-wider py-1 opacity-70 my-1">{msg}</p>;
    }
    
    const lowerCaseMsg = msg.toLowerCase();
    
    // Icon Logic
    if (isErrorMsg) icon = <Ban size={14} className="inline-block mr-2 text-orange-400" />;
    else if (keyForIcon.includes('casualty') || lowerCaseMsg.includes(t('battle.infoPanel.casualty').toLowerCase())) icon = <Skull size={14} className="inline-block mr-2 text-red-500" />;
    else if (keyForIcon.includes('stun') || lowerCaseMsg.includes('stunned')) icon = <Zap size={14} className="inline-block mr-2 text-yellow-400" />;
    else if (keyForIcon.includes('dazed') || lowerCaseMsg.includes(t('battle.infoPanel.status.dazed').toLowerCase())) icon = <Brain size={14} className="inline-block mr-2 text-purple-400" />;
    else if (keyForIcon.includes('panicked') || lowerCaseMsg.includes(t('battle.infoPanel.status.panicked').toLowerCase())) icon = <Wind size={14} className="inline-block mr-2 text-orange-400" />;
    else if (keyForIcon.includes('shoot') || lowerCaseMsg.includes('shot')) icon = <Target size={14} className="inline-block mr-2" />;
    else if (keyForIcon.includes('brawl')) icon = <Swords size={14} className="inline-block mr-2" />;
    else if (keyForIcon.includes('move') || keyForIcon.includes('dash') || keyForIcon.includes('flee') || keyForIcon.includes('push')) icon = <Footprints size={14} className="inline-block mr-2" />;
    else if (keyForIcon.includes('hit') || lowerCaseMsg.includes('hit!')) icon = <Crosshair size={14} className="inline-block mr-2 text-green-400" />;
    else if (keyForIcon.includes('miss')) icon = <Ban size={14} className="inline-block mr-2 text-slate-500" />;
    else if (keyForIcon.includes('save')) icon = <Shield size={14} className="inline-block mr-2 text-blue-400" />;
    else if (keyForIcon.includes('uses') || keyForIcon.includes('consumable')) icon = <Pill size={14} className="inline-block mr-2" />;

    return (
        <div key={index} className={`${isErrorMsg ? 'text-orange-400' : isEnemyMsg ? 'text-red-400/90' : 'text-slate-300'} whitespace-pre-wrap flex items-start`}>
            <span className="w-5 shrink-0 pt-0.5">{icon}</span>
            <span className="flex-1">{msg}</span>
        </div>
    );
  };

  return (
    <div className="flex-grow flex flex-col bg-slate-900/50 rounded-md p-2 mt-auto">
      <h4 className="font-bold mb-2 p-2 border-b border-slate-700">{t('battle.battleLog')}</h4>
      <div ref={logContainerRef} className="flex-grow overflow-y-auto h-64 pr-2 text-sm space-y-1">
        {log.map(renderLogMessage)}
      </div>
    </div>
  );
};

export default BattleLog;
