


import React from 'react';
import { Character, Weapon } from '../types';
import Card from './ui/Card';
import { Zap, Shield, Heart, Brain, Footprints, Target, Dices, Package } from 'lucide-react';
import { getWeaponById, getConsumableById, getProtectiveDeviceById } from '../services/gameLogic';
import { useTranslation } from '../i18n';
import Tooltip from './ui/Tooltip';

interface CharacterCardProps {
  character: Character;
}

export const StatDisplay: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode, tooltip: string }> = ({ icon, label, value, tooltip }) => (
    <Tooltip content={tooltip}>
        <div className="flex flex-col items-center text-center p-2 bg-slate-900/50 rounded-md" tabIndex={0} aria-label={`${label}: ${value}`}>
            <div className="text-cyan-400">{icon}</div>
            <span className="text-xl font-bold">{value}</span>
            <span className="text-xs text-slate-400 uppercase">{label}</span>
        </div>
    </Tooltip>
);


const CharacterCard: React.FC<CharacterCardProps> = ({ character }) => {
  const { t } = useTranslation();
  const charWeapons: (Weapon | undefined)[] = character.weapons.map(cw => getWeaponById(cw.weaponId));

  const getTraitTooltip = (trait: string) => {
    const key = `tooltips.traits.${trait.toLowerCase()}`;
    const translation = t(key);
    // Fallback if translation not found
    return translation === key ? `No description available for ${trait}.` : translation;
  };

  const getDeviceTooltip = (deviceId: string) => {
      const key = `tooltips.devices.${deviceId.toLowerCase()}`;
      const translation = t(key);
      return translation === key ? `No description available.` : translation;
  }

  return (
    <Card className="flex flex-col h-full overflow-hidden">
      {/* Top Section: Info & XP */}
      <div className="flex justify-between items-start mb-4">
        <div>
          <h4 className="text-xl font-bold font-orbitron text-cyan-400">{character.name}</h4>
          <p className="text-sm text-slate-300">{t(`classes.${character.classId}`)} / {t(`backgrounds.${character.backgroundId}`)} ({character.pronouns})</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-400 uppercase tracking-wider">XP</p>
          <p className="text-2xl font-bold font-orbitron text-amber-400">{character.xp}</p>
        </div>
      </div>

      {/* Main Content: Bio, Stats, Weapons, Gear */}
      <div className="flex-grow space-y-6">
        {/* Bio */}
        <div>
          <p className="text-sm text-slate-400 mt-2 italic mb-2">"{character.motivation}"</p>
          <p className="text-sm text-slate-300 leading-relaxed">{character.backstory}</p>
        </div>

        {/* Stats */}
        <div>
          <h5 className="font-bold text-slate-400 uppercase text-xs tracking-wider mb-2">{t('characterCard.stats')}</h5>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            <StatDisplay icon={<Zap size={20}/>} label={t('characterCard.react')} value={character.stats.reactions} tooltip={t('tooltips.stats.reactions')} />
            <StatDisplay icon={<Footprints size={20}/>} label={t('characterCard.speed')} value={character.stats.speed} tooltip={t('tooltips.stats.speed')} />
            <StatDisplay icon={<Target size={20}/>} label={t('characterCard.combat')} value={character.stats.combat} tooltip={t('tooltips.stats.combat')} />
            <StatDisplay icon={<Heart size={20}/>} label={t('characterCard.tough')} value={character.stats.toughness} tooltip={t('tooltips.stats.toughness')} />
            <StatDisplay icon={<Brain size={20}/>} label={t('characterCard.savvy')} value={character.stats.savvy} tooltip={t('tooltips.stats.savvy')} />
            <StatDisplay icon={<Dices size={20}/>} label={t('characterCard.luck')} value={character.stats.luck} tooltip={t('tooltips.stats.luck')} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Weapons */}
            <div>
              <h5 className="font-bold text-slate-400 uppercase text-xs tracking-wider mb-2">{t('characterCard.weapons')}</h5>
              <div className="space-y-2 text-sm">
                {charWeapons.map((w, i) => w ? (
                  <div key={character.weapons[i].instanceId} className="p-3 bg-slate-900/50 rounded-md border border-slate-700/50">
                    <p className="font-bold text-cyan-400">{t(`weapons.${w.id}`)}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 mt-1 text-xs">
                      <div><span className="text-slate-400">Range:</span> <span className="font-semibold">{w.range}</span></div>
                      <div><span className="text-slate-400">Shots:</span> <span className="font-semibold">{w.shots}</span></div>
                      <div><span className="text-slate-400">Damage:</span> <span className="font-semibold">+{w.damage}</span></div>
                      <div className="col-span-2 sm:col-span-4"><span className="text-slate-400">Traits:</span> <span className="font-semibold italic">{
                        w.traits.length > 0 
                        ? w.traits.map((trait, i) => (
                            <React.Fragment key={trait}>
                                <Tooltip content={getTraitTooltip(trait)}>
                                    <span className="underline decoration-dotted cursor-help">{trait}</span>
                                </Tooltip>
                                {i < w.traits.length - 1 && ', '}
                            </React.Fragment>
                        ))
                        : 'None'
                      }</span></div>
                    </div>
                  </div>
                ) : null)}
                 {charWeapons.length === 0 && <p className="text-slate-500 italic text-xs">{t('characterCard.unarmed')}</p>}
              </div>
            </div>
            
            {/* Equipment */}
            <div>
              <h5 className="font-bold text-slate-400 uppercase text-xs tracking-wider mb-2 flex items-center gap-2"><Package size={14}/> {t('characterCard.equipment')}</h5>
               <div className="space-y-1 text-sm">
                 {character.armor && 
                    <Tooltip content={getDeviceTooltip(character.armor)}>
                        <div className="flex items-center gap-2 underline decoration-dotted cursor-help"><Shield size={12} className="text-cyan-400"/><span>{t(`protective_devices.${character.armor}`)}</span></div>
                    </Tooltip>
                 }
                 {character.screen && 
                    <Tooltip content={getDeviceTooltip(character.screen)}>
                        <div className="flex items-center gap-2 underline decoration-dotted cursor-help"><Zap size={12} className="text-cyan-400"/><span>{t(`protective_devices.${character.screen}`)}</span></div>
                    </Tooltip>
                 }
                {character.consumables.map(cId => {
                    return <div key={cId} className="flex items-center gap-2 ml-1">{t(`consumables.${cId}`)}</div>
                })}
                 {(!character.armor && !character.screen && character.consumables.length === 0) && <p className="text-slate-500 italic">{t('characterCard.none')}</p>}
              </div>
            </div>
        </div>
      </div>
    </Card>
  );
};

export default CharacterCard;