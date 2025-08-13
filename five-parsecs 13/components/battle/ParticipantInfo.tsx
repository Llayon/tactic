

import React, { useState, useMemo } from 'react';
import { Battle, BattleParticipant, Weapon, MultiplayerRole } from '../../types';
import { useTranslation } from '../../i18n';
import { getWeaponById, getConsumableById, getProtectiveDeviceById } from '../../services/gameLogic';
import { calculateEffectiveStats } from '../../services/participantUtils';
import { StatDisplay } from '../CharacterCard';
import { Zap, Footprints, Target, Heart, Brain, Dices, Package, Shield, Sparkles, Hourglass, BarChart3 } from 'lucide-react';
import { distance } from '../../services/gridUtils';
import Tooltip from '../ui/Tooltip';

type ParticipantInfoProps = {
  participant: BattleParticipant;
  battle: Battle;
  multiplayerRole: MultiplayerRole | null;
};

const ParticipantInfo: React.FC<ParticipantInfoProps> = ({ participant, battle, multiplayerRole }) => {
  const { t } = useTranslation();
  const [infoPanelTab, setInfoPanelTab] = useState<'stats' | 'loadout' | 'effects'>('stats');

  const effectiveStats = useMemo(() => calculateEffectiveStats(participant), [participant]);
  const p = participant;

  let participantName: string;
  if (p.type === 'character') {
    participantName = p.name;
  } else {
    const nameParts = (p.name || '').split(' #');
    const templateId = nameParts[0];
    const number = nameParts[1];
    participantName = `${t(`enemies.${templateId}`)} #${number}`;
  }

  const isItemCarrier = useMemo(() => {
    return battle.mission.itemCarrierId === participant.id;
  }, [battle.mission.itemCarrierId, participant.id]);

  const isEngaged = useMemo(() => battle.participants.some(other =>
    other.id !== p.id &&
    (multiplayerRole ? !other.id.startsWith(multiplayerRole) : other.type !== p.type) &&
    other.status !== 'casualty' &&
    distance(p.position, other.position) <= 1
  ), [battle.participants, p, multiplayerRole]);
  
  const isPanicked = p.activeEffects.some(e => e.sourceId === 'terrifying');
  const isOpponent = multiplayerRole ? !p.id.startsWith(multiplayerRole) : p.type === 'enemy';


  const TabButton: React.FC<{ name: string; icon: React.ReactNode; activeTab: 'stats' | 'loadout' | 'effects'; onClick: () => void; }> = ({ name, icon, activeTab, onClick }) => {
    const isActive = name.toLowerCase() === activeTab;
    return (
      <button
        onClick={onClick}
        className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium border-b-2 transition-colors ${isActive ? 'border-cyan-400 text-cyan-400' : 'border-transparent text-slate-400 hover:text-white hover:border-slate-500'}`}
      >
        {icon}
        <span className="hidden sm:inline">{name}</span>
      </button>
    );
  };

  return (
    <div>
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-2">
            <h4 className={`font-bold text-lg ${isOpponent ? 'text-red-400' : 'text-cyan-400'}`}>{participantName}</h4>
            {isItemCarrier && (
                <Tooltip content={t('missions.tooltips.itemCarrier')}>
                    <Package size={18} className="text-amber-400" />
                </Tooltip>
            )}
        </div>
        {p.type === 'character' && (
          <div className="text-right -mt-1">
            <p className="text-xs text-slate-400 uppercase">XP</p>
            <p className="text-lg font-bold font-orbitron text-amber-400">{p.xp}</p>
          </div>
        )}
      </div>
      <div className="text-sm text-slate-300 mb-3 -mt-2 h-4 flex items-center gap-2 flex-wrap">
        {p.status === 'stunned' && 
          <Tooltip content={t('tooltips.statuses.stunned')}>
              <span className="text-yellow-400 font-bold text-sm underline decoration-dotted cursor-help">{t('battle.infoPanel.status.stunned', { tokens: p.stunTokens })}</span>
          </Tooltip>
        }
        {p.status === 'dazed' && 
          <Tooltip content={t('tooltips.statuses.dazed')}>
            <span className="text-purple-400 font-bold text-sm underline decoration-dotted cursor-help">{t('battle.infoPanel.status.dazed')}</span>
          </Tooltip>
        }
        {isPanicked && 
          <Tooltip content={t('tooltips.statuses.panicked')}>
            <span className="text-orange-400 font-bold text-sm underline decoration-dotted cursor-help">{t('battle.infoPanel.status.panicked')}</span>
          </Tooltip>
        }
        {isEngaged && 
          <Tooltip content={t('tooltips.statuses.engaged')}>
            <span className="text-red-400 font-bold text-sm underline decoration-dotted cursor-help">{t('battle.infoPanel.status.engaged')}</span>
          </Tooltip>
        }
      </div>

      <div className="border-b border-slate-700 -mx-3">
        <nav className="flex justify-around">
          <TabButton name={t('battle.infoPanel.statsTab')} icon={<BarChart3 size={16} />} activeTab={infoPanelTab} onClick={() => setInfoPanelTab('stats')} />
          <TabButton name={t('battle.infoPanel.loadoutTab')} icon={<Package size={16} />} activeTab={infoPanelTab} onClick={() => setInfoPanelTab('loadout')} />
          <TabButton name={t('battle.infoPanel.effectsTab')} icon={<Sparkles size={16} />} activeTab={infoPanelTab} onClick={() => setInfoPanelTab('effects')} />
        </nav>
      </div>

      <div className="py-3 min-h-[160px]">
        {infoPanelTab === 'stats' && (
          <div className="grid grid-cols-3 gap-1 my-3 animate-fade-in">
            <StatDisplay icon={<Zap size={16} />} label={t('characterCard.react')} value={effectiveStats.reactions} tooltip={t('tooltips.stats.reactions')} />
            <StatDisplay icon={<Footprints size={16} />} label={t('characterCard.speed')} value={effectiveStats.speed} tooltip={t('tooltips.stats.speed')} />
            <StatDisplay icon={<Target size={16} />} label={t('characterCard.combat')} value={effectiveStats.combat} tooltip={t('tooltips.stats.combat')} />
            <StatDisplay icon={<Heart size={16} />} label={t('characterCard.tough')} value={effectiveStats.toughness} tooltip={t('tooltips.stats.toughness')} />
            <StatDisplay icon={<Brain size={16} />} label={t('characterCard.savvy')} value={effectiveStats.savvy} tooltip={t('tooltips.stats.savvy')} />
            <StatDisplay icon={<Dices size={16} />} label={t('characterCard.luck')} value={`${p.currentLuck}/${p.stats.luck}`} tooltip={t('tooltips.stats.luck')} />
          </div>
        )}
        {infoPanelTab === 'loadout' && (
          <div className="space-y-3 my-3 animate-fade-in">
            <div className="space-y-1 text-xs">
              {p.weapons.map(cw => {
                const w = getWeaponById(cw.weaponId);
                return w ? (
                  <div key={cw.instanceId} className="p-2 bg-slate-900/70 rounded-md border border-slate-700/50">
                    <p className="font-bold text-cyan-400/90">{t(`weapons.${w.id}`)}</p>
                    <div className="grid grid-cols-3 gap-x-2"><span>R: {w.range}</span><span>S: {w.shots}</span><span>D: +{w.damage}</span></div>
                    <p className="italic text-slate-400 text-[10px] truncate">{w.traits.join(', ')}</p>
                  </div>
                ) : null;
              })}
              {p.weapons.length === 0 && <p className="text-slate-500 italic text-xs">{t('characterCard.unarmed')}</p>}
              {p.armor && <div className="text-slate-300 mt-1 flex items-center gap-2 text-xs"><Shield size={12} className="text-blue-400" /> {t(`protective_devices.${p.armor}`)}</div>}
              {p.screen && <div className="text-slate-300 flex items-center gap-2 text-xs"><Sparkles size={12} className="text-purple-400" /> {t(`protective_devices.${p.screen}`)}</div>}
            </div>
          </div>
        )}
        {infoPanelTab === 'effects' && (
          <div className="my-3 animate-fade-in">
            {p.activeEffects.length > 0 ? (
              <div className="space-y-1 text-xs">
                {p.activeEffects.map(e => (
                  <div key={e.sourceId} className="flex items-center gap-2 text-yellow-300 p-2 bg-yellow-900/30 rounded-md">
                    <Hourglass size={12} />
                    <span>{e.sourceName} ({e.duration === -1 ? 'Permanent' : `${e.duration} rounds left`})</span>
                  </div>
                ))}
              </div>
            ) : <p className="text-slate-400 text-sm text-center italic py-4">{t('battle.infoPanel.noEffects')}</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export default ParticipantInfo;