

import React, { useState, useCallback, useMemo } from 'react';
import { Crew, Character, Weapon, Campaign, Consumable, ProtectiveDevice, Patron, Rumor, TaskType, Ship, CharacterWeapon } from '../types';
import { generateCharacter, CampaignBonuses, getWeaponById, getConsumableById, getProtectiveDeviceById, generateStartingShip, EquipmentPool, generateStartingEquipment } from '../services/gameLogic';
import { generateCharacterDetails } from '../services/geminiService';
import Button from './ui/Button';
import Card from './ui/Card';
import { Bot, Zap, Users, Dices, ChevronRight, PackagePlus, Briefcase, Coins, BookOpen, Shield, Pill, FerrisWheel, Rocket, Cuboid } from 'lucide-react';
import { WEAPONS, CONSUMABLES, PROTECTIVE_DEVICES } from '../constants/items';
import { useTranslation } from '../i18n';
import useGameStore from '../store';
import Tooltip from './ui/Tooltip';


type PartialCharacter = Partial<Character> & Pick<Character, 'id' | 'classId'>;

const CrewCreator: React.FC = () => {
  const [crewName, setCrewName] = useState('The Wanderers');
  const [characters, setCharacters] = useState<PartialCharacter[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [editingGearFor, setEditingGearFor] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'weapons' | 'consumables' | 'protective'>('weapons');
  const [campaignBonuses, setCampaignBonuses] = useState<CampaignBonuses>({ credits: 0, storyPoints: 0, patrons: [], questRumors: 0 });
  const [equipmentPool, setEquipmentPool] = useState<EquipmentPool>({ weapons: [], armor: [], screen: [], consumables: [] });
  const [isEquipmentGenerated, setIsEquipmentGenerated] = useState(false);

  const [shipInfo, setShipInfo] = useState<{ ship: Ship; debt: number } | null>(null);
  const { t } = useTranslation();
  const startCampaign = useGameStore(state => state.actions.startCampaign);

  const addCharacter = useCallback(async () => {
    if (characters.length >= 6) return;
    setIsLoading(true);
    const { character: baseChar, campaignBonuses: bonuses, savvyIncreased } = generateCharacter();
    
    const details = await generateCharacterDetails({
      classId: baseChar.classId,
      backgroundId: baseChar.backgroundId,
      pronouns: baseChar.pronouns,
    });
    const fullChar = { ...baseChar, ...details, savvyIncreased };

    const updatedChars = [...characters, fullChar];
    setCharacters(updatedChars);

    const totalBonuses = updatedChars.reduce((acc, char) => {
        const charBonuses = (char as any).bonuses as CampaignBonuses;
        if (charBonuses) {
            acc.storyPoints += charBonuses.storyPoints;
            acc.patrons.push(...charBonuses.patrons);
            acc.questRumors += charBonuses.questRumors;
        }
        return acc;
    }, { credits: 0, storyPoints: 0, patrons: [], questRumors: 0 });

    totalBonuses.storyPoints += bonuses.storyPoints;
    totalBonuses.patrons.push(...bonuses.patrons);
    totalBonuses.questRumors += bonuses.questRumors;

    setCampaignBonuses(totalBonuses);
    
    if (updatedChars.length >= 4 && !isEquipmentGenerated) {
        const savvyIncreases = updatedChars.filter(c => (c as any).savvyIncreased).length;
        const newPool = generateStartingEquipment(savvyIncreases);
        setEquipmentPool(newPool);
        setIsEquipmentGenerated(true);
    }

    setIsLoading(false);
  }, [characters, isEquipmentGenerated]);
  
  const generateFullCrew = useCallback(async () => {
    setIsLoading(true);
    let newChars: (PartialCharacter & {savvyIncreased: boolean, bonuses: CampaignBonuses})[] = [];
    
    for (let i = 0; i < 4; i++) {
        const { character: baseChar, campaignBonuses: bonuses, savvyIncreased } = generateCharacter();
        newChars.push({ ...baseChar, savvyIncreased, bonuses });
    }

    const enrichedChars = await Promise.all(
        newChars.map(async (char) => {
            if (!char.classId || !char.backgroundId || !char.pronouns) return char;
            const details = await generateCharacterDetails({
                classId: char.classId,
                backgroundId: char.backgroundId,
                pronouns: char.pronouns,
            });
            return { ...char, ...details };
        })
    );
    
    setCharacters(enrichedChars);
    
    const totalBonuses = enrichedChars.reduce((acc, char) => {
        acc.storyPoints += char.bonuses.storyPoints;
        acc.patrons.push(...char.bonuses.patrons);
        acc.questRumors += char.bonuses.questRumors;
        return acc;
    }, { credits: 0, storyPoints: 0, patrons: [], questRumors: 0 });
    setCampaignBonuses(totalBonuses);

    const savvyIncreases = enrichedChars.filter(c => c.savvyIncreased).length;
    const newPool = generateStartingEquipment(savvyIncreases);
    setEquipmentPool(newPool);
    setIsEquipmentGenerated(true);

    setIsLoading(false);
  }, []);

  const handleGenerateShip = () => {
    const newShipInfo = generateStartingShip();
    setShipInfo(newShipInfo);
  };

  const handleStartCampaign = () => {
    if (!shipInfo) return;

    const fullCrew: Crew = {
      name: crewName,
      members: characters as Character[],
    };
    const initialCampaign: Campaign = {
        turn: 1,
        campaignPhase: 'actions',
        log: [{ key: 'log.info.campaignStarted', turn: 1 }],
        credits: characters.length,
        storyPoints: 2 + campaignBonuses.storyPoints,
        debt: shipInfo.debt,
        ship: shipInfo.ship,
        patrons: campaignBonuses.patrons,
        questRumors: Array.from({ length: campaignBonuses.questRumors }, (_, i): Rumor => ({
            id: `rumor_${Date.now()}_${i}`,
            description: `A mysterious rumor #${i+1}`,
            type: 'generic'
        })),
        rivals: [],
        jobOffers: [],
        activeMission: null,
        activeQuest: null,
        stash: {
            weapons: equipmentPool.weapons.map(wId => ({ instanceId: `stash_${wId}_${Math.random()}`, weaponId: wId })),
            armor: equipmentPool.armor,
            screen: equipmentPool.screen,
            consumables: equipmentPool.consumables,
        },
        tasksFinalized: false,
    };
    startCampaign(fullCrew, initialCampaign);
  };

  const canStartCampaign = characters.length >= 4 && isEquipmentGenerated;

  const handleOpenGearModal = (charId: string) => {
    setEditingGearFor(charId);
    setModalTab('weapons');
  };

  const handleItemChange = (charId: string, itemId: string, type: 'weapon' | 'consumable', equip: boolean) => {
      setCharacters(prev => prev.map(c => {
          if (c.id !== charId) return c;
          
          if (type === 'weapon') {
              const weapons = (c.weapons as CharacterWeapon[] | undefined) || [];
              let newWeapons: CharacterWeapon[];

              if (equip) {
                  if (weapons.length >= 3) return c;
                  const newWeapon: CharacterWeapon = {
                      instanceId: `cw_${Date.now()}_${Math.random()}`,
                      weaponId: itemId,
                  };
                  newWeapons = [...weapons, newWeapon];
              } else {
                  // This logic is currently unused but fixed for type safety
                  const itemIndex = weapons.findIndex(w => w.weaponId === itemId);
                  if (itemIndex > -1) {
                      newWeapons = [...weapons];
                      newWeapons.splice(itemIndex, 1);
                  } else {
                      newWeapons = weapons;
                  }
              }
               return { ...c, weapons: newWeapons };
          } else { // consumable
              const consumables = c.consumables || [];
              let newConsumables: string[];

              if (equip) {
                  if (consumables.length >= 3) return c;
                  newConsumables = [...consumables, itemId];
              } else {
                  const itemIndex = consumables.indexOf(itemId);
                  if (itemIndex > -1) {
                      newConsumables = [...consumables];
                      newConsumables.splice(itemIndex, 1);
                  } else {
                      newConsumables = consumables;
                  }
              }
               return { ...c, consumables: newConsumables };
          }
      }));

      setEquipmentPool(prev => {
          const newPool = { ...prev };
          const poolKey = type === 'weapon' ? 'weapons' : 'consumables';
          if (equip) {
              const itemIndex = newPool[poolKey].indexOf(itemId);
              if (itemIndex > -1) {
                  newPool[poolKey] = [...newPool[poolKey]];
                  newPool[poolKey].splice(itemIndex, 1);
              }
          } else {
              newPool[poolKey] = [...newPool[poolKey], itemId];
          }
          return newPool;
      });
  };

  const handleProtectiveDeviceChange = (charId: string, device: ProtectiveDevice) => {
      const char = characters.find(c => c.id === charId);
      if (!char) return;

      const currentlyEquippedId = device.type === 'armor' ? char.armor : char.screen;
      const equip = currentlyEquippedId !== device.id;

      setCharacters(prev => prev.map(c => {
          if (c.id !== charId) return c;
          const newChar = { ...c };
          if (equip) {
              if (device.type === 'armor') newChar.armor = device.id;
              if (device.type === 'screen') newChar.screen = device.id;
          } else {
              if (device.type === 'armor') newChar.armor = undefined;
              if (device.type === 'screen') newChar.screen = undefined;
          }
          return newChar;
      }));

      setEquipmentPool(prev => {
          const newPool = { ...prev };
          const poolKey = device.type; // 'armor' or 'screen'
          if (equip) {
              const itemIndex = newPool[poolKey].indexOf(device.id);
              if (itemIndex > -1) {
                  newPool[poolKey] = [...newPool[poolKey]];
                  newPool[poolKey].splice(itemIndex, 1);
              }
          } else {
              newPool[poolKey] = [...newPool[poolKey], device.id];
          }
          return newPool;
      });
  };

  const handleCloseGearModal = () => {
      setEditingGearFor(null);
  };


  return (
    <>
      <Card className="max-w-4xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-2 font-orbitron text-cyan-300">{t('crewCreator.title')}</h2>
        <p className="text-center text-slate-400 mb-6">{t('crewCreator.subtitle')}</p>
        
        <div className="mb-6">
          <label htmlFor="crewName" className="block text-sm font-medium text-slate-300 mb-2">{t('crewCreator.crewNameLabel')}</label>
          <input
            type="text"
            id="crewName"
            value={crewName}
            onChange={(e) => setCrewName(e.target.value)}
            className="w-full bg-slate-700 border border-slate-600 rounded-md py-2 px-3 text-white focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap gap-4 mb-6 justify-center">
          <Button onClick={generateFullCrew} disabled={isLoading || characters.length > 0} isLoading={isLoading}>
              <Dices size={18} /> {t('buttons.generateCrew')}
          </Button>
          <Button onClick={addCharacter} disabled={isLoading || characters.length >= 6} isLoading={isLoading}>
              <Users size={18} /> {t('buttons.addCharacter')}
          </Button>
        </div>
        
        {characters.length > 0 && (
          <Card className="mb-8 bg-slate-900/40">
            <h3 className="text-lg font-bold text-cyan-300 font-orbitron mb-3">{t('crewCreator.campaignBonusesTitle')}</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div className="p-2 bg-slate-800/50 rounded-md">
                <p className="text-2xl font-bold text-cyan-400 flex items-center justify-center gap-2"><Coins size={20}/> {characters.length}</p>
                <h4 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.startingCredits')}</h4>
              </div>
              <div className="p-2 bg-slate-800/50 rounded-md">
                <p className="text-2xl font-bold text-cyan-400 flex items-center justify-center gap-2"><BookOpen size={20}/> {2 + campaignBonuses.storyPoints}</p>
                <h4 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.storyPoints')}</h4>
              </div>
              <div className="p-2 bg-slate-800/50 rounded-md">
                <p className="text-2xl font-bold text-cyan-400 flex items-center justify-center gap-2"><Briefcase size={20}/> {campaignBonuses.patrons.length}</p>
                <h4 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.patrons')}</h4>
              </div>
              <div className="p-2 bg-slate-800/50 rounded-md">
                 <p className="text-2xl font-bold text-cyan-400 flex items-center justify-center gap-2"><Dices size={20}/> {campaignBonuses.questRumors}</p>
                <h4 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.questRumors')}</h4>
              </div>
            </div>
          </Card>
        )}

        {isEquipmentGenerated && (
            <Card className="mb-8 bg-slate-900/40">
                <h3 className="text-lg font-bold text-cyan-300 font-orbitron mb-3 flex items-center gap-2"><Cuboid size={18} /> Equipment Pool</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2 text-sm">
                    <div>
                        <h4 className="font-bold text-slate-400 uppercase tracking-wider text-xs">Weapons</h4>
                        <ul className="list-disc list-inside marker:text-cyan-400 pl-2">
                           {equipmentPool.weapons.map((id, i) => <li key={`${id}-${i}`}>{t(`weapons.${id}`)}</li>)}
                           {equipmentPool.weapons.length === 0 && <li className="text-slate-500 italic">None</li>}
                        </ul>
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-400 uppercase tracking-wider text-xs">Protective Gear</h4>
                        <ul className="list-disc list-inside marker:text-cyan-400 pl-2">
                           {equipmentPool.armor.map((id, i) => <li key={`${id}-${i}`}>{t(`protective_devices.${id}`)} (Armor)</li>)}
                           {equipmentPool.screen.map((id, i) => <li key={`${id}-${i}`}>{t(`protective_devices.${id}`)} (Screen)</li>)}
                           {(equipmentPool.armor.length + equipmentPool.screen.length) === 0 && <li className="text-slate-500 italic">None</li>}
                        </ul>
                    </div>
                     <div>
                        <h4 className="font-bold text-slate-400 uppercase tracking-wider text-xs">Consumables</h4>
                        <ul className="list-disc list-inside marker:text-cyan-400 pl-2">
                           {equipmentPool.consumables.map((id, i) => <li key={`${id}-${i}`}>{t(`consumables.${id}`)}</li>)}
                           {equipmentPool.consumables.length === 0 && <li className="text-slate-500 italic">None</li>}
                        </ul>
                    </div>
                </div>
            </Card>
        )}

        <div className="space-y-4 mb-8">
          {characters.map((char) => (
            <Card key={char.id} className="bg-slate-900/60 flex flex-col sm:flex-row items-start justify-between gap-4">
              <div className="flex-grow">
                  <h4 className="font-bold text-lg text-cyan-400">{char.name || `Member...`}</h4>
                  <p className="text-sm text-slate-300">{t(`classes.${char.classId}`)} / {char.backgroundId ? t(`backgrounds.${char.backgroundId}`) : ''}</p>
                  {char.backstory && <p className="text-xs text-slate-400 mt-1 italic">"{char.motivation}"</p>}
                   <div className="mt-2 text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                    <div>
                        <h5 className="font-bold text-slate-400 uppercase tracking-wider">{t('characterCard.weapons')}</h5>
                        <ul className="list-disc list-inside marker:text-cyan-400 pl-2">
                            {(char.weapons || []).map(w => <li key={w.instanceId}>{t(`weapons.${w.weaponId}`)}</li>)}
                            {(char.weapons || []).length === 0 && <li className="text-slate-500 italic">{t('characterCard.none')}</li>}
                        </ul>
                    </div>
                     <div>
                        <h5 className="font-bold text-slate-400 uppercase tracking-wider">{t('characterCard.equipment')}</h5>
                        <ul className="list-disc list-inside marker:text-cyan-400 pl-2">
                            {char.armor && <li>{t(`protective_devices.${char.armor}`)}</li>}
                            {char.screen && <li>{t(`protective_devices.${char.screen}`)}</li>}
                            {(char.consumables || []).map(cId => <li key={cId}>{t(`consumables.${cId}`)}</li>)}
                            {(!char.armor && !char.screen && (char.consumables || []).length === 0) && <li className="text-slate-500 italic">{t('characterCard.none')}</li>}
                        </ul>
                    </div>
                  </div>
              </div>
              <div className="flex flex-col gap-2 min-w-[180px] self-start sm:self-center">
                <Button onClick={() => handleOpenGearModal(char.id!)} variant="secondary" disabled={!isEquipmentGenerated}>
                    <PackagePlus size={16} /> {t('buttons.manageLoadout')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
        
        {canStartCampaign && (
            <div className="text-center border-t border-slate-700 pt-6">
                {!shipInfo ? (
                    <>
                        <h3 className="text-xl font-bold mb-2 text-cyan-400">{t('crewCreator.shipSectionTitle')}</h3>
                        <p className="text-slate-400 mb-4">{t('crewCreator.shipSectionSubtitle')}</p>
                        <Button onClick={handleGenerateShip}>
                            <Rocket size={18} /> {t('buttons.generateShip')}
                        </Button>
                    </>
                ) : (
                    <div className="space-y-4">
                        <Card className="text-left bg-slate-900/40">
                             <h3 className="text-xl font-bold font-orbitron text-cyan-300 mb-3 flex items-center gap-2">
                                <Rocket size={20}/> {t('crewCreator.shipSectionTitle')}
                             </h3>
                             <p className="text-lg font-bold text-cyan-400">{t(shipInfo.ship.nameKey)}</p>
                             <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4 text-center">
                                <div className="p-2 bg-slate-800/50 rounded-md">
                                    <p className="text-2xl font-bold text-cyan-400">{shipInfo.ship.hull}/{shipInfo.ship.maxHull}</p>
                                    <h4 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.hull')}</h4>
                                </div>
                                <div className="p-2 bg-slate-800/50 rounded-md">
                                    <p className="text-2xl font-bold text-red-400">{shipInfo.debt}</p>
                                    <h4 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.debt')}</h4>
                                </div>
                                <div className="p-2 bg-slate-800/50 rounded-md col-span-2 md:col-span-1">
                                    <h4 className="text-sm text-slate-400 uppercase tracking-wider mb-1">{t('crewCreator.traits')}</h4>
                                    <div className="text-cyan-300 text-sm font-semibold">
                                        {shipInfo.ship.traits.length > 0 ? shipInfo.ship.traits.map(trait => (
                                            <Tooltip key={trait} content={t(`tooltips.ship_traits.${trait}`)}>
                                                <p className="underline decoration-dotted cursor-help">{t(`ship_traits.${trait}`)}</p>
                                            </Tooltip>
                                        )) : <p className="text-slate-500 italic">{t('crewCreator.noTraits')}</p>}
                                    </div>
                                </div>
                             </div>
                        </Card>
                         <h3 className="text-xl font-bold mb-2 text-green-400 pt-4">{t('crewCreator.readyMessage')}</h3>
                         <p className="text-slate-400 mb-4">{t('crewCreator.readySubtitle')}</p>
                        <Button onClick={handleStartCampaign} disabled={isLoading}>
                            {t('buttons.startCampaign')} <ChevronRight size={20} />
                        </Button>
                    </div>
                )}
            </div>
        )}
      </Card>

      {editingGearFor && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" aria-modal="true" role="dialog">
            <Card className="w-full max-w-sm md:max-w-2xl lg:max-w-4xl bg-slate-800 max-h-[90vh] flex flex-col">
                <h3 className="text-xl font-bold font-orbitron text-cyan-300 mb-2">{t('crewCreator.loadoutModalTitle')}</h3>
                <p className="text-slate-400 mb-4">{t('crewCreator.loadoutModalSubtitle', {name: characters.find(c => c.id === editingGearFor)?.name || ''})}</p>
                
                <div className="border-b border-slate-600 mb-4">
                    <nav className="-mb-px flex space-x-6">
                        <button onClick={() => setModalTab('weapons')} className={`whitespace-nowrap pb-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${modalTab === 'weapons' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-400'}`}>
                            <FerrisWheel size={16} /> {t('crewCreator.weaponsTab')}
                        </button>
                        <button onClick={() => setModalTab('protective')} className={`whitespace-nowrap pb-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${modalTab === 'protective' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-400'}`}>
                            <Shield size={16} /> {t('crewCreator.protectiveTab')}
                        </button>
                        <button onClick={() => setModalTab('consumables')} className={`whitespace-nowrap pb-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${modalTab === 'consumables' ? 'border-cyan-500 text-cyan-400' : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-400'}`}>
                            <Pill size={16} /> {t('crewCreator.consumablesTab')}
                        </button>
                    </nav>
                </div>

                <div className="overflow-y-auto flex-grow pr-2 -mr-2">
                    {modalTab === 'weapons' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {equipmentPool.weapons.map((weaponId, index) => {
                                const weapon = getWeaponById(weaponId)!;
                                const character = characters.find(c => c.id === editingGearFor);
                                const isDisabled = (character?.weapons?.length || 0) >= 3;

                                return (
                                    <div key={`${weapon.id}-${index}`} className={`p-3 rounded-md border transition-all bg-slate-700/50 border-slate-600 ${isDisabled ? 'opacity-50' : 'hover:border-cyan-500'}`}>
                                        <div className="flex justify-between items-start">
                                            <div>
                                                <h5 className="font-bold text-cyan-400">{t(`weapons.${weapon.id}`)}</h5>
                                                <p className="text-xs text-slate-400 italic">{weapon.traits.join(', ') || 'No traits'}</p>
                                            </div>
                                            <Button onClick={() => handleItemChange(editingGearFor, weapon.id, 'weapon', true)} disabled={isDisabled} variant='secondary' className="text-xs px-3 py-1">
                                                {t('buttons.equip')}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    {modalTab === 'protective' && (
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {[...equipmentPool.armor, ...equipmentPool.screen].map((deviceId, index) => {
                                const device = getProtectiveDeviceById(deviceId)!;
                                const character = characters.find(c => c.id === editingGearFor);
                                let isDisabled = false;
                                if (device.type === 'armor' && character?.armor) isDisabled = true;
                                if (device.type === 'screen' && character?.screen) isDisabled = true;

                                return (
                                    <div key={`${device.id}-${index}`} className={`p-3 rounded-md border transition-all bg-slate-700/50 border-slate-600 ${isDisabled ? 'opacity-50' : 'hover:border-cyan-500'}`}>
                                        <div className="flex justify-between items-start">
                                            <div>
                                                <h5 className="font-bold text-cyan-400">{t(`protective_devices.${device.id}`)}</h5>
                                                <p className="text-sm text-slate-300 capitalize">{device.type}</p>
                                            </div>
                                            <Button onClick={() => handleProtectiveDeviceChange(editingGearFor, device)} disabled={isDisabled} variant='secondary' className="text-xs px-3 py-1">
                                                {t('buttons.equip')}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                     {modalTab === 'consumables' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {equipmentPool.consumables.map((consumableId, index) => {
                                const character = characters.find(c => c.id === editingGearFor);
                                const isDisabled = (character?.consumables?.length || 0) >= 3;
                                return (
                                    <div key={`${consumableId}-${index}`} className={`p-3 rounded-md border transition-all bg-slate-700/50 border-slate-600 ${isDisabled ? 'opacity-50' : 'hover:border-cyan-500'}`}>
                                        <div className="flex justify-between items-start">
                                            <h5 className="font-bold text-cyan-400">{t(`consumables.${consumableId}`)}</h5>
                                            <Button onClick={() => handleItemChange(editingGearFor, consumableId, 'consumable', true)} disabled={isDisabled} variant='secondary' className="text-xs px-3 py-1">
                                                {t('buttons.equip')}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="mt-6 text-right border-t border-slate-600 pt-4">
                    <Button onClick={handleCloseGearModal} variant="primary">{t('buttons.done')}</Button>
                </div>
            </Card>
        </div>
      )}
    </>
  );
};

export default CrewCreator;