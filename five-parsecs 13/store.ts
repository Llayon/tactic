import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Crew, Campaign, Battle, MultiplayerRole, PlayerAction, Character, BattleParticipant, PlayerActionUIState, LogEntry, AnimationState, Rumor, StatUpgrade, TaskType, MissionType, CampaignLogEntry, MissionOffer, Quest } from './types';
import { setupBattle, setupMultiplayerBattle } from './services/battleLogic';
import { rollD6, generateNewRecruit } from './services/gameLogic';
import { multiplayerService } from './services/multiplayerService';
import { processAction, advancePhaseActionResolver } from './services/actionResolvers';
import { generateJobOffers as generateOffersService } from './services/campaignService';

type GameMode = 'crew_creation' | 'dashboard' | 'lobby' | 'battle' | 'post_battle';

interface GameState {
  // State
  crew: Crew | null;
  campaign: Campaign | null;
  battle: Battle | null;
  gameMode: GameMode;
  multiplayerRole: MultiplayerRole | null;
  joinId: string | null;
  
  // Battle UI State
  selectedParticipantId: string | null;
  isProcessingEnemies: boolean;
  showEnemyTurnBanner: boolean;
  playerActionUIState: PlayerActionUIState;
  animation: AnimationState;
  animatingParticipantId: string | null;

  // Actions
  actions: {
    setGameMode: (mode: GameMode) => void;
    setJoinIdAndRole: (joinId: string) => void;
    startCampaign: (crew: Crew, campaign: Campaign) => void;
    resetGame: () => void;
    startBattle: (options?: { missionType?: MissionType, enemyCountModifier?: number, hasVip?: boolean }) => void;
    startMultiplayer: () => void;
    startMultiplayerBattle: (hostCrew: Crew, guestCrew: Crew) => void;
    setBattleFromLobby: (battle: Battle, role: MultiplayerRole) => void;
    endBattle: () => void;
    finalizeBattleResults: () => void;
    endTurn: (characterId: string | null) => void;
    updateCampaign: (recipe: (campaign: Campaign) => void) => void;
    setBattle: (recipe: (battle: Battle) => void) => void;
    dispatchAction: (action: PlayerAction) => void;
    advancePhase: () => void;
    setSelectedParticipantId: (id: string | null) => void;
    setIsProcessingEnemies: (isProcessing: boolean) => void;
    setShowEnemyTurnBanner: (show: boolean) => void;
    setPlayerActionUIState: (uiState: PlayerActionUIState) => void;
    setAnimation: (animation: AnimationState) => void;
    setAnimatingParticipantId: (id: string | null) => void;
    sendFullBattleSync: () => void;
    abortMultiplayerBattle: () => void;

    // Campaign Management actions
    startNewCampaignTurn: () => void;
    resolveCrewTasks: () => void;
    finalizeUpkeep: (payments: { debt: number; repairs: number }) => void;
    sellItemForUpkeep: (characterId: string, itemId: string, itemType: 'weapon' | 'armor' | 'screen' | 'consumable') => void;
    dismissCharacter: (characterId: string, itemToKeep?: { id: string, type: string }) => void;
    payForMedical: (characterId: string) => void;
    addCredits: (amount: number) => void;
    spendCredits: (amount: number) => void;
    addStoryPoints: (amount: number) => void;
    spendStoryPoint: (cost: number) => void;
    addXP: (characterId: string, amount: number) => void;
    spendXPForUpgrade: (characterId: string, upgrade: StatUpgrade) => void;
    addRumor: () => void;
    assignTask: (characterId: string, task: TaskType) => void;
    acceptJob: (offerId: string) => void;
    resolveRumors: () => void;
  };
}

type GameStateProperties = Omit<GameState, 'actions'>;

const initialState: GameStateProperties = {
  crew: null,
  campaign: null,
  battle: null,
  gameMode: 'crew_creation',
  multiplayerRole: null,
  joinId: null,
  selectedParticipantId: null,
  isProcessingEnemies: false,
  showEnemyTurnBanner: false,
  playerActionUIState: { mode: 'idle' },
  animation: null,
  animatingParticipantId: null,
};

const useGameStore = create<GameState>()(
  persist(
    immer((set, get) => ({
      ...initialState,

      // Actions
      actions: {
        setGameMode: (mode) => set({ gameMode: mode }),
        setJoinIdAndRole: (joinId) => {
            set(state => {
                state.joinId = joinId;
                state.multiplayerRole = 'guest';
                if (state.crew) {
                    state.gameMode = 'lobby';
                }
            });
        },
        startCampaign: (newCrew, newCampaign) => {
          set(state => {
            state.crew = newCrew;
            state.campaign = newCampaign;
            state.gameMode = state.multiplayerRole === 'guest' ? 'lobby' : 'dashboard';
          });
        },
        resetGame: () => {
            multiplayerService.disconnect();
            set(initialState);
        },
        startBattle: (options) => {
            const { crew, campaign } = get();
            if (!crew) return;

            let missionType = options?.missionType;
            let enemyCountModifier = options?.enemyCountModifier || 0;
            let hasVip = options?.hasVip || false;

            const activeMission = campaign?.activeMission;
            if (activeMission && !options?.missionType) {
                missionType = activeMission.missionType;
            }

            let enemyCount = Math.max(2, Math.floor(crew.members.length / 2) + rollD6() - 2);
            enemyCount += enemyCountModifier;
            enemyCount = Math.max(1, enemyCount);
            
            const missionModifiers = { vip: hasVip };

            const newBattle = setupBattle(crew, enemyCount, missionType, missionModifiers);
            set(state => {
                state.battle = newBattle;
                state.gameMode = 'battle';
                if (state.campaign) {
                    state.campaign.locatedRivalId = null; // Clear located rival after starting a battle
                    state.campaign.activeMission = null; // Clear active mission after starting it
                }
            });
        },
        startMultiplayer: () => {
            set(state => {
                state.multiplayerRole = 'host';
                state.gameMode = 'lobby';
            });
        },
        startMultiplayerBattle: (hostCrew, guestCrew) => {
            const newBattle = setupMultiplayerBattle(hostCrew, guestCrew);
            multiplayerService.send({type: 'START_BATTLE', payload: newBattle});
            get().actions.setBattleFromLobby(newBattle, 'host');
        },
        setBattleFromLobby: (newBattle, role) => {
            set(state => {
                state.battle = newBattle;
                state.multiplayerRole = role;
                state.gameMode = 'battle';
            });
        },
        endBattle: () => {
            const { battle, multiplayerRole } = get();
            if (!battle) return;

            if (multiplayerRole) {
                multiplayerService.disconnect();
                set(state => {
                    state.battle = null;
                    state.gameMode = 'dashboard';
                    state.multiplayerRole = null;
                    state.joinId = null;
                });
                return;
            }
            
            // For solo mode, simply transition to the post-battle sequence
            set(state => {
                state.gameMode = 'post_battle';
            });
        },
        finalizeBattleResults: () => {
            set(state => {
                const { battle } = state;
                if (!battle) { // Can happen on reload
                    state.gameMode = 'dashboard';
                    return;
                };

                const outcome = battle.mission.status;
                 if (outcome !== 'success' && outcome !== 'failure') return;

                const updatedCrewMembers = battle.participants.filter(p => p.type === 'character') as BattleParticipant[];
                
                if (state.crew) {
                    // Update crew from battle snapshot
                    state.crew.members = state.crew.members.map(m => {
                        const updatedMember = updatedCrewMembers.find(um => um.id === m.id);
                        if (updatedMember) {
                            const { type, ...charData } = updatedMember;
                            return { ...m, ...charData };
                        }
                        return m;
                    });
                }

                if (state.campaign) {
                    state.campaign.log.push({ key: 'log.mission.completed', params: { mission: t(`missions.titles.${battle.mission.type}`), outcome: outcome }, turn: state.campaign.turn });
                    
                    if (outcome === 'success') {
                         state.campaign.credits += 1;
                         if (battle.mission.type === 'Protect' && battle.round <= 4) {
                             state.campaign.credits += 2;
                         }
                    }
                }

                // Cleanup
                state.battle = null;
                state.gameMode = 'dashboard';
                state.selectedParticipantId = null;
            });
        },
        endTurn: (characterId: string | null) => {
            const battle = get().battle;
            const id = characterId || battle?.activeParticipantId;
            if(id) {
               get().actions.dispatchAction({ type: 'end_turn', payload: { characterId: id }});
            }
            set({ selectedParticipantId: null, playerActionUIState: { mode: 'idle' } });
        },
        updateCampaign: (recipe) => {
            set(state => {
                if (state.campaign) {
                    recipe(state.campaign);
                }
            });
        },
        setBattle: (recipe) => {
            const { multiplayerRole } = get();
            set(state => {
                if (state.battle) {
                    recipe(state.battle);
                    if (multiplayerRole === 'host') {
                        multiplayerService.send({ type: 'BATTLE_UPDATE', payload: state.battle });
                    }
                }
            });
        },
        dispatchAction: (action) => {
            const { multiplayerRole } = get();
            if (multiplayerRole === 'guest') {
                multiplayerService.send({ type: 'PLAYER_ACTION', payload: action });
            } else {
                set(state => {
                    if (!state.battle) return;

                    const { logs } = processAction(state.battle, action, multiplayerRole);
                    if (logs.length > 0) {
                        state.battle.log.push(...logs);
                    }
                    
                    if (multiplayerRole === 'host') {
                         multiplayerService.send({ type: 'BATTLE_UPDATE', payload: state.battle });
                    }
                });
            }
        },
        advancePhase: () => {
            set(state => {
                if (!state.battle) return;
                
                advancePhaseActionResolver(state.battle, state.multiplayerRole);

                if(get().multiplayerRole === 'host'){
                    multiplayerService.send({ type: 'BATTLE_UPDATE', payload: state.battle });
                }
            });
        },
        setSelectedParticipantId: (id) => {
          set(state => {
              state.selectedParticipantId = id;
              state.playerActionUIState = { mode: 'idle' };
          });
        },
        setIsProcessingEnemies: (isProcessing) => set({ isProcessingEnemies: isProcessing }),
        setShowEnemyTurnBanner: (show) => set({ showEnemyTurnBanner: show }),
        setPlayerActionUIState: (uiState) => set({ playerActionUIState: uiState }),
        setAnimation: (animation) => set({ animation }),
        setAnimatingParticipantId: (id) => set({ animatingParticipantId: id }),
        sendFullBattleSync: () => {
          const { battle, multiplayerRole } = get();
          if (battle && multiplayerRole === 'host') {
            console.log("Host received sync request. Sending full battle state.");
            multiplayerService.send({ type: 'BATTLE_UPDATE', payload: battle });
          }
        },
        abortMultiplayerBattle: () => {
            multiplayerService.disconnect();
            set(state => {
                state.battle = null;
                state.gameMode = 'dashboard';
                state.multiplayerRole = null;
                state.joinId = null;
            });
        },
        
        // Campaign Management actions
        startNewCampaignTurn: () => set(state => {
            if (!state.campaign || !state.crew) return;

            // Check for expired mission before doing anything else
            if (state.campaign.activeMission) {
                const mission = state.campaign.activeMission;
                if (typeof mission.timeFrame.turns === 'number') {
                    const deadline = mission.turnAccepted + mission.timeFrame.turns;
                    if (state.campaign.turn >= deadline) {
                        state.campaign.log.push({ key: 'log.campaign.mission.expired', turn: state.campaign.turn, params: { mission: t(mission.titleKey) } });
                        // Handle Vengeful condition
                        if (mission.condition?.id === 'vengeful') {
                            // TODO: Add Patron as a Rival
                        }
                        state.campaign.activeMission = null;
                    }
                }
            }
            
            // Advance turn number
            state.campaign.turn++;
            if (state.campaign.turn > 1 && (state.campaign.turn - 1) % 3 === 0) {
                state.campaign.storyPoints++;
                state.campaign.log.push({
                    key: 'log.campaign.storyPointGained',
                    params: { amount: 1 },
                    turn: state.campaign.turn
                });
            }
            state.campaign.campaignPhase = 'upkeep';
        }),
        resolveCrewTasks: () => set(state => {
            if (!state.campaign || !state.crew) return;

            const taskLog: CampaignLogEntry[] = [];
            const crew = state.crew!;
            const campaign = state.campaign!;

            // Decoy (pre-rival check)
            const decoys = crew.members.filter(m => m.task === 'decoy_rival').length;
            
            // Rival Tracking Player
            if (campaign.rivals.some(r => r.status === 'active')) {
                const rivalRoll = rollD6();
                if (rivalRoll - decoys >= 6) { // Higher roll is bad for player, decoys help
                    const rival = campaign.rivals.find(r => r.status === 'active')!;
                    taskLog.push({ key: 'log.campaign.rivalTracksCrew', params: { rivalName: rival.name }, turn: campaign.turn });
                }
            }

            // Individual tasks
            crew.members.forEach(member => {
                switch(member.task) {
                    case 'train':
                        get().actions.addXP(member.id, 1);
                        taskLog.push({ key: 'log.campaign.task.train', params: { name: member.name }, turn: campaign.turn });
                        break;
                    case 'trade':
                        const profit = rollD6();
                        campaign.credits += profit;
                        taskLog.push({ key: 'log.campaign.task.trade', params: { name: member.name, profit }, turn: campaign.turn });
                        break;
                    case 'explore':
                        if (rollD6() >= 4) {
                            get().actions.addRumor();
                            taskLog.push({ key: 'log.campaign.task.exploreSuccess', params: { name: member.name }, turn: campaign.turn });
                        } else {
                            taskLog.push({ key: 'log.campaign.task.exploreFail', params: { name: member.name }, turn: campaign.turn });
                        }
                        break;
                    case 'repair':
                        taskLog.push({ key: 'log.campaign.task.repair', params: { name: member.name }, turn: campaign.turn });
                        break;
                }
            });

            // Group tasks
            const recruiters = crew.members.filter(m => m.task === 'recruit');
            if (recruiters.length > 0) {
                if (crew.members.length < 6) {
                    const newRecruitsCount = Math.min(recruiters.length, 6 - crew.members.length);
                    for (let i = 0; i < newRecruitsCount; i++) {
                        let newRecruit = generateNewRecruit();
                        const newCharacter = {
                            ...newRecruit,
                            name: `Recruit #${crew.members.length + 1 + i}`,
                            motivation: 'Looking for a fresh start.',
                            backstory: 'A newcomer joining the crew, eager to prove their worth.',
                        };
                        crew.members.push(newCharacter as Character);
                        taskLog.push({ key: 'log.campaign.task.recruitSuccess', params: { name: newCharacter.name }, turn: campaign.turn });
                    }
                } else {
                    const roll = rollD6() + recruiters.length;
                    if (roll >= 6) {
                        let newRecruit = generateNewRecruit();
                        const newCharacter = {
                            ...newRecruit,
                            name: `Recruit #${crew.members.length + 1}`,
                            motivation: 'Looking for a fresh start.',
                            backstory: 'A newcomer joining the crew, eager to prove their worth.',
                        };
                        crew.members.push(newCharacter as Character);
                        taskLog.push({ key: 'log.campaign.task.recruitSuccess', params: { name: newCharacter.name }, turn: campaign.turn });
                    } else {
                        taskLog.push({ key: 'log.campaign.task.recruitFail', params: {}, turn: campaign.turn });
                    }
                }
            }
            
            const patronFinders = crew.members.filter(m => m.task === 'find_patron');
            if (patronFinders.length > 0) {
                const roll = rollD6() + patronFinders.length + campaign.patrons.length;
                if (roll >= 6) {
                    campaign.patronJobsToGenerate = 2;
                    taskLog.push({ key: 'log.campaign.task.findPatronSuccess', params: { count: 2 }, turn: campaign.turn });
                } else if (roll >= 5) {
                    campaign.patronJobsToGenerate = 1;
                    taskLog.push({ key: 'log.campaign.task.findPatronSuccess', params: { count: 1 }, turn: campaign.turn });
                } else {
                    taskLog.push({ key: 'log.campaign.task.findPatronFail', params: {}, turn: campaign.turn });
                }
            }

            const rivalTrackers = crew.members.filter(m => m.task === 'track_rival');
            if (rivalTrackers.length > 0 && campaign.rivals.some(r => r.status === 'active')) {
                const roll = rollD6() + rivalTrackers.length;
                if (roll >= 6) {
                    const activeRival = campaign.rivals.find(r => r.status === 'active')!;
                    campaign.locatedRivalId = activeRival.id;
                    taskLog.push({ key: 'log.campaign.task.trackRivalSuccess', params: { rivalName: activeRival.name }, turn: campaign.turn });
                } else {
                    taskLog.push({ key: 'log.campaign.task.trackRivalFail', params: {}, turn: campaign.turn });
                }
            }

            campaign.log.push(...taskLog);

            // Regenerate job offers if "Find Patron" was successful
            if (campaign.patronJobsToGenerate > 0) {
                campaign.jobOffers = generateOffersService(campaign);
                campaign.patronJobsToGenerate = 0; // Reset after use
            }
            
            // Reset tasks and finalize
            crew.members.forEach(member => {
                member.task = 'idle';
            });
            campaign.tasksFinalized = true;
        }),
        finalizeUpkeep: (payments: { debt: number; repairs: number }) => set(state => {
            if (!state.campaign || !state.crew) return;
        
            // --- SPEND CREDITS ---
            const debtToPay = Math.min(payments.debt, state.campaign.credits);
            if (debtToPay > 0) {
                state.campaign.debt -= debtToPay;
                state.campaign.credits -= debtToPay;
            }
            
            const repairToPay = Math.min(payments.repairs, state.campaign.credits);
            if (state.campaign.ship && repairToPay > 0) {
                const pointsToRepair = repairToPay;
                state.campaign.ship.hull = Math.min(state.campaign.ship.maxHull, state.campaign.ship.hull + pointsToRepair);
                state.campaign.credits -= repairToPay;
            }
        
            // --- RESOLVE TURN EVENTS ---
            const activeCrewForUpkeep = state.crew.members.filter(m => !m.injuries.some(i => i.recoveryTurns > 0));
            let upkeepCost = 0;
            if (activeCrewForUpkeep.length >= 4) {
                if (activeCrewForUpkeep.length <= 6) {
                    upkeepCost = 1;
                } else {
                    upkeepCost = 1 + (activeCrewForUpkeep.length - 6);
                }
            }
            
            state.crew.members.forEach(m => { m.isUnavailableForTasks = false; });
            
            if (state.campaign.credits >= upkeepCost) {
                state.campaign.credits -= upkeepCost;
                state.campaign.log.push({ key: 'log.campaign.upkeepPaid', params: { cost: upkeepCost }, turn: state.campaign.turn });
            } else {
                const shortfall = upkeepCost - state.campaign.credits;
                state.campaign.credits = 0;
                state.campaign.log.push({ key: 'log.campaign.upkeepFailed', params: { cost: upkeepCost }, turn: state.campaign.turn });
                
                const availableToDisgruntle = state.crew.members.filter(m => !m.injuries.some(i => i.recoveryTurns > 0));
                availableToDisgruntle.sort(() => 0.5 - Math.random()); 
                
                for (let i = 0; i < shortfall && i < availableToDisgruntle.length; i++) {
                    const memberToDisgruntle = state.crew.members.find(m => m.id === availableToDisgruntle[i].id);
                    if (memberToDisgruntle) {
                        memberToDisgruntle.isUnavailableForTasks = true;
                    }
                }
            }
        
            if (state.campaign.debt > 0) {
                const interest = state.campaign.debt >= 31 ? 2 : 1;
                state.campaign.debt += interest;
                if (state.campaign.debt >= 75) {
                    const roll = rollD6() + rollD6();
                    if (roll <= 6) {
                        state.campaign.ship = null;
                        state.campaign.log.push({ key: 'log.campaign.shipSeized', turn: state.campaign.turn });
                    }
                }
            }
        
            if (state.campaign.ship && state.campaign.ship.hull < state.campaign.ship.maxHull) {
                state.campaign.ship.hull = Math.min(state.campaign.ship.maxHull, state.campaign.ship.hull + 1);
            }
        
            state.crew.members.forEach(m => {
                m.justRecovered = false;
                const mainInjury = m.injuries.find(i => i.recoveryTurns > 0);
                if (mainInjury) {
                    mainInjury.recoveryTurns -= 1;
                    if (mainInjury.recoveryTurns <= 0) {
                        m.injuries = m.injuries.filter(i => i.id !== mainInjury.id);
                        m.justRecovered = true;
                        m.task = 'idle';
                    }
                }
            });
        
            state.campaign.campaignPhase = 'actions';
            state.campaign.tasksFinalized = false; // Reset for the new turn.
            if (!state.campaign.activeMission) {
                state.campaign.jobOffers = generateOffersService(state.campaign);
            }
            state.campaign.patronJobsToGenerate = 0;
        }),
        sellItemForUpkeep: (characterId: string, itemId: string, itemType: 'weapon' | 'armor' | 'screen' | 'consumable') => set(state => {
            if (!state.crew || !state.campaign) return;
            const character = state.crew.members.find(c => c.id === characterId);
            if (!character) return;
            
            let itemRemoved = false;
            switch(itemType) {
                case 'weapon':
                    const wepIndex = character.weapons.findIndex(w => w.instanceId === itemId);
                    if (wepIndex > -1) {
                        character.weapons.splice(wepIndex, 1);
                        itemRemoved = true;
                    }
                    break;
                case 'armor':
                    if (character.armor === itemId) {
                        character.armor = undefined;
                        itemRemoved = true;
                    }
                    break;
                case 'screen':
                    if (character.screen === itemId) {
                        character.screen = undefined;
                        itemRemoved = true;
                    }
                    break;
                case 'consumable':
                    const conIndex = character.consumables.indexOf(itemId);
                    if (conIndex > -1) {
                        character.consumables.splice(conIndex, 1);
                        itemRemoved = true;
                    }
                    break;
            }
            
            if (itemRemoved) {
                state.campaign.credits += 1;
            }
        }),
        dismissCharacter: (characterId: string, itemToKeep?: { id: string, type: string }) => set(state => {
            if (!state.crew || !state.campaign) return;
            const charIndex = state.crew.members.findIndex(c => c.id === characterId);
            if (charIndex === -1) return;
        
            if (itemToKeep) {
                if (!state.campaign.stash) {
                    state.campaign.stash = { weapons: [], armor: [], screen: [], consumables: [] };
                }
                switch(itemToKeep.type) {
                    case 'weapon': state.campaign.stash.weapons.push(itemToKeep.id); break;
                    case 'armor': state.campaign.stash.armor.push(itemToKeep.id); break;
                    case 'screen': state.campaign.stash.screen.push(itemToKeep.id); break;
                    case 'consumable': state.campaign.stash.consumables.push(itemToKeep.id); break;
                }
            }
            
            state.crew.members.splice(charIndex, 1);
        }),
        payForMedical: (characterId: string) => set(state => {
            if (!state.campaign || !state.crew || state.campaign.credits < 4) return;
            const character = state.crew.members.find(c => c.id === characterId);
            if (character && character.injuries.length > 0 && character.injuries[0].recoveryTurns > 0) {
                state.campaign.credits -= 4;
                character.injuries[0].recoveryTurns -= 1;
            }
        }),
        addCredits: (amount) => set(state => {
            if (state.campaign) {
                state.campaign.credits += amount;
            }
        }),
        spendCredits: (amount) => set(state => {
            if (state.campaign && state.campaign.credits >= amount) {
                state.campaign.credits -= amount;
            }
        }),
        addStoryPoints: (amount) => set(state => {
            if (state.campaign) {
                state.campaign.storyPoints += amount;
            }
        }),
        spendStoryPoint: (cost) => set(state => {
            if (state.campaign && state.campaign.storyPoints >= cost) {
                state.campaign.storyPoints -= cost;
            }
        }),
        addXP: (characterId, amount) => set(state => {
            if (!state.crew) return;
            const character = state.crew.members.find(c => c.id === characterId);
            if (character) {
                const oldXp = character.xp;
                character.xp += amount;
                const oldLevelMarker = Math.floor(oldXp / 10);
                const newLevelMarker = Math.floor(character.xp / 10);
                if (newLevelMarker > oldLevelMarker) {
                    character.upgradesAvailable += (newLevelMarker - oldLevelMarker);
                }
            }
        }),
        spendXPForUpgrade: (characterId, upgrade) => set(state => {
            if (!state.crew) return;
            const character = state.crew.members.find(c => c.id === characterId);
            if (character && character.upgradesAvailable > 0) {
                character.upgradesAvailable--;
                character.stats[upgrade.stat]++;
            }
        }),
        addRumor: () => set(state => {
            if (!state.campaign) return;
            const newRumor: Rumor = {
                id: `rumor_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
                description: 'A new rumor has surfaced about a potential job on a nearby asteroid.',
                type: 'quest_start'
            };
            state.campaign.questRumors.push(newRumor);
        }),
        assignTask: (characterId, task) => set(state => {
            if (!state.crew) return;
            const character = state.crew.members.find(c => c.id === characterId);
            if (character) {
                character.task = task;
            }
        }),
        acceptJob: (offerId: string) => set(state => {
            if (!state.campaign) return;
            const offer = state.campaign.jobOffers.find(o => o.id === offerId);
            if (offer) {
                state.campaign.activeMission = {
                    ...offer,
                    turnAccepted: state.campaign.turn,
                };
                state.campaign.jobOffers = [];
            }
        }),
        resolveRumors: () => set(state => {
            if (!state.campaign || state.campaign.activeQuest || state.campaign.questRumors.length === 0) return;
    
            const roll = rollD6();
            const rumorsCount = state.campaign.questRumors.length;
    
            if (roll <= rumorsCount) {
                // Success! A quest is generated.
                const newQuest: Quest = {
                    id: `quest_${Date.now()}`,
                    titleKey: 'quests.star_eater.title',
                    descriptionKey: 'quests.star_eater.description',
                    status: 'in_progress',
                };
                state.campaign.activeQuest = newQuest;
                state.campaign.questRumors = []; // Remove all rumors
                state.campaign.log.push({ key: 'log.campaign.quest.started', turn: state.campaign.turn, params: { quest: t(newQuest.titleKey) }});
            } else {
                // Failure.
                state.campaign.log.push({ key: 'log.campaign.quest.failedToStart', turn: state.campaign.turn });
            }
        }),
      }
    })),
    {
      name: 'five-parsecs-campaign-save',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ crew: state.crew, campaign: state.campaign, gameMode: state.gameMode }),
      onRehydrateStorage: () => (state) => {
        if (state) {
            // This ensures that when the app reloads, if a game is in progress,
            // it doesn't default back to crew_creation.
            if (state.crew && state.gameMode === 'crew_creation') {
              state.gameMode = 'dashboard';
            }
        }
      }
    }
  )
);

// Helper function for i18n in the store
const t = (key: string, params?: Record<string, string | number>) => {
  // This is a simplified fallback for when useTranslation isn't available.
  // The UI will show the correct translations.
  let str = key;
  if(params) {
      for(const p of Object.keys(params)) {
          str = str.replace(`{${p}}`, String(params[p]));
      }
  }
  return str;
};


// Auto-select active participant if none is selected
useGameStore.subscribe((state, prevState) => {
    const { battle, multiplayerRole, selectedParticipantId } = state;
    const { setSelectedParticipantId } = state.actions;

    if (battle && !multiplayerRole && battle.activeParticipantId && battle.activeParticipantId !== prevState.battle?.activeParticipantId) {
        if (!selectedParticipantId || battle.participants.find(p => p.id === selectedParticipantId)?.status === 'casualty') {
             setSelectedParticipantId(battle.activeParticipantId);
        }
    }
});


export default useGameStore;