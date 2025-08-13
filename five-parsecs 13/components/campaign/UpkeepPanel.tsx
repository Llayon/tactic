

import React, { useState, useMemo } from 'react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useTranslation } from '../../i18n';
import useGameStore from '../../store';
import { Coins, AlertTriangle, UserMinus, Wrench, HeartPulse, Shield, FerrisWheel, Pill, Package, ChevronDown, ChevronUp } from 'lucide-react';
import { getWeaponById, getProtectiveDeviceById, getConsumableById } from '../../services/gameLogic';
import { Character } from '../../types';

const UpkeepPanel: React.FC = () => {
  const { t } = useTranslation();
  const crew = useGameStore(state => state.crew);
  const campaign = useGameStore(state => state.campaign);
  const { finalizeUpkeep, sellItemForUpkeep, dismissCharacter, payForMedical } = useGameStore(state => state.actions);

  const [debtPayment, setDebtPayment] = useState('');
  const [repairPayment, setRepairPayment] = useState('');
  const [dismissingChar, setDismissingChar] = useState<Character | null>(null);
  const [itemToKeep, setItemToKeep] = useState<string | null>(null);
  const [expandedCharId, setExpandedCharId] = useState<string | null>(null);
  
  const activeCrew = useMemo(() => crew?.members.filter(m => !m.injuries.some(i => i.recoveryTurns > 0)) || [], [crew]);
  const upkeepCost = useMemo(() => {
    let cost = 0;
    if (activeCrew.length >= 4) {
      if (activeCrew.length <= 6) {
        cost = 1;
      } else {
        cost = 1 + (activeCrew.length - 6);
      }
    }
    return cost;
  }, [activeCrew]);

  const healingCrew = useMemo(() => crew?.members.filter(m => m.injuries.some(i => i.recoveryTurns > 0)) || [], [crew]);

  const canAffordUpkeep = (campaign?.credits || 0) >= upkeepCost;

  if (!crew || !campaign) return null;

  const handleFinalize = () => {
    finalizeUpkeep({
      debt: parseInt(debtPayment, 10) || 0,
      repairs: parseInt(repairPayment, 10) || 0,
    });
  };
  
  const handleDismissConfirm = () => {
    if (!dismissingChar) return;
    const item = itemToKeep ? JSON.parse(itemToKeep) : undefined;
    dismissCharacter(dismissingChar.id, item);
    setDismissingChar(null);
    setItemToKeep(null);
  };
  
  const getDismissableItems = (char: Character) => {
    const items: {id: string, type: string, name: string}[] = [];
    char.weapons.forEach(cw => items.push({id: cw.instanceId, type: 'weapon', name: t(`weapons.${cw.weaponId}`)}));
    if (char.armor) items.push({id: char.armor, type: 'armor', name: t(`protective_devices.${char.armor}`)});
    if (char.screen) items.push({id: char.screen, type: 'screen', name: t(`protective_devices.${char.screen}`)});
    char.consumables.forEach(id => items.push({id: id, type: 'consumable', name: t(`consumables.${id}`)}));
    return items;
  }

  return (
    <>
      <div className="max-w-4xl mx-auto space-y-6">
        <Card>
          <h2 className="text-2xl font-bold font-orbitron text-cyan-300 mb-2">{t('upkeep.title')}</h2>
          <p className="text-slate-400 mb-6">{t('upkeep.description')}</p>

          {/* Crew Upkeep & Roster */}
          <div className="p-4 bg-slate-900/50 rounded-lg mb-6">
            <h3 className="text-lg font-bold font-orbitron text-cyan-400 mb-3">{t('upkeep.crewManagementTitle')}</h3>
            <div className="flex justify-between items-center mb-4 p-3 bg-slate-800/50 rounded-md">
                <div>
                    <p className="font-bold">{t('upkeep.activeCrew', { count: activeCrew.length })}</p>
                    <p className="text-lg font-bold flex items-center gap-2">
                        <Coins className="text-yellow-400" size={20} />
                        <span>{t('upkeep.cost', { cost: upkeepCost })}</span>
                    </p>
                </div>
                <div className="text-right">
                    <p className="text-sm text-slate-400">Current Balance</p>
                    <p className="text-lg font-bold">{campaign.credits} Credits</p>
                </div>
            </div>
            
             {!canAffordUpkeep && (
              <div className="p-3 bg-red-900/30 text-red-300 rounded-md mb-4 flex items-start gap-3 text-sm">
                <AlertTriangle size={24} className="flex-shrink-0 mt-0.5" />
                <p>{t('upkeep.insufficientFunds')}<br/>{t('upkeep.sellGearPrompt')}</p>
              </div>
            )}
            
            <div className="space-y-2">
              {crew.members.map(char => (
                <div key={char.id} className="bg-slate-800/70 rounded-md">
                    <div className="p-3 flex justify-between items-center">
                        <span className="font-bold">{char.name}</span>
                        <div className="flex items-center gap-2">
                            <Button onClick={() => setDismissingChar(char)} variant="danger" className="text-xs py-1 px-2">
                                <UserMinus size={14} /> <span className="hidden sm:inline">{t('upkeep.dismiss')}</span>
                            </Button>
                             <Button onClick={() => setExpandedCharId(expandedCharId === char.id ? null : char.id)} variant="secondary" className="text-xs py-1 px-2">
                                {expandedCharId === char.id ? <ChevronUp size={14}/> : <ChevronDown size={14} />} <span className="hidden sm:inline">{t('upkeep.sellGearPrompt')}</span>
                            </Button>
                        </div>
                    </div>
                    {expandedCharId === char.id && (
                        <div className="px-3 pb-3 border-t border-slate-700/50 space-y-2">
                           {getDismissableItems(char).length > 0 ? getDismissableItems(char).map(item => (
                                <div key={item.id + item.type} className="flex justify-between items-center text-sm p-1">
                                    <span className="text-slate-300">{item.name}</span>
                                    <Button onClick={() => sellItemForUpkeep(char.id, item.id, item.type as any)} className="text-xs py-1 px-2">
                                        <Coins size={12}/> {t('upkeep.sell')} (+1 Credit)
                                    </Button>
                                </div>
                           )) : <p className="text-slate-500 text-xs italic text-center py-2">{t('upkeep.dismissModalNoItems')}</p>}
                        </div>
                    )}
                </div>
              ))}
            </div>
          </div>
          
           {/* Ship Management */}
          {campaign.ship && (
            <div className="p-4 bg-slate-900/50 rounded-lg mb-6">
                <h3 className="text-lg font-bold font-orbitron text-cyan-400 mb-3">{t('upkeep.shipMaintenanceTitle')}</h3>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3 bg-slate-800/50 rounded-md">
                        <label className="block text-sm font-bold text-slate-300 mb-1">{t('upkeep.debtPayment')}: {campaign.debt}</label>
                        <input type="number" min="0" max={campaign.credits} value={debtPayment} onChange={(e) => setDebtPayment(e.target.value)} className="w-full bg-slate-700 p-2 rounded-md border border-slate-600"/>
                    </div>
                    <div className="p-3 bg-slate-800/50 rounded-md">
                        <label className="block text-sm font-bold text-slate-300 mb-1">{t('upkeep.hullRepairs')}: {campaign.ship.hull}/{campaign.ship.maxHull}</label>
                        <p className="text-xs text-slate-400 mb-1">{t('upkeep.freeRepair')} {t('upkeep.repairCost')}.</p>
                        <input type="number" min="0" max={campaign.credits - (parseInt(debtPayment, 10) || 0)} value={repairPayment} onChange={(e) => setRepairPayment(e.target.value)} className="w-full bg-slate-700 p-2 rounded-md border border-slate-600"/>
                    </div>
                 </div>
            </div>
          )}

          {/* Medical Bay */}
          <div className="p-4 bg-slate-900/50 rounded-lg mb-6">
            <h3 className="text-lg font-bold font-orbitron text-cyan-400 mb-3">{t('upkeep.medicalBayTitle')}</h3>
            {healingCrew.length > 0 ? (
                <div className="space-y-2">
                    {healingCrew.map(char => (
                        <div key={char.id} className="p-3 bg-slate-800/50 rounded-md flex justify-between items-center">
                            <div>
                                <p className="font-bold">{char.name}</p>
                                <p className="text-sm text-slate-400">{t('upkeep.remaining', { turns: char.injuries[0].recoveryTurns })}</p>
                            </div>
                            <Button onClick={() => payForMedical(char.id)} disabled={campaign.credits < 4} className="text-xs py-1 px-2">
                                <HeartPulse size={14}/> {t('upkeep.expressTreatment')} {t('upkeep.costFourCreds')}
                            </Button>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-slate-500 italic text-center py-2">{t('upkeep.noInjured')}</p>
            )}
          </div>

          <div className="text-center mt-6">
            <Button onClick={handleFinalize} variant="primary" className="py-3 px-8 text-lg">
                {t('upkeep.finalizeButton')}
            </Button>
          </div>
        </Card>
      </div>

      {dismissingChar && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" aria-modal="true" role="dialog">
            <Card className="w-full max-w-md bg-slate-800 flex flex-col">
                <h3 className="text-xl font-bold font-orbitron text-cyan-300 mb-2">{t('upkeep.dismissModalTitle', {name: dismissingChar.name})}</h3>
                <p className="text-slate-400 mb-4">{t('upkeep.dismissModalPrompt')}</p>
                
                <div className="space-y-2 my-4 max-h-60 overflow-y-auto">
                    {getDismissableItems(dismissingChar).length > 0 ? getDismissableItems(dismissingChar).map(item => (
                        <label key={item.id} className="flex items-center gap-3 p-2 bg-slate-700 rounded-md">
                            <input type="radio" name="itemToKeep" value={JSON.stringify(item)} onChange={(e) => setItemToKeep(e.target.value)} className="form-radio h-4 w-4 text-cyan-600 bg-slate-800 border-slate-600 focus:ring-cyan-500" />
                            <span>{item.name}</span>
                        </label>
                    )) : (
                        <p className="text-slate-500 italic text-center py-4">{t('upkeep.dismissModalNoItems')}</p>
                    )}
                </div>

                <div className="mt-6 flex justify-end gap-3 border-t border-slate-600 pt-4">
                    <Button onClick={() => setDismissingChar(null)} variant="secondary">{t('buttons.cancel')}</Button>
                    <Button onClick={handleDismissConfirm} variant="danger">{t('upkeep.confirmDismiss')}</Button>
                </div>
            </Card>
        </div>
      )}
    </>
  );
};

export default UpkeepPanel;