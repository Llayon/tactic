


import { Battle, BattleParticipant, Crew, Enemy, Position, Weapon, Terrain, LogEntry, MultiplayerRole, AIActionPlan, Mission, MissionType, CharacterStats, CharacterWeapon } from '../types';
import { ENEMY_TEMPLATES } from '../constants/enemies';
import { MISSION_DEFINITIONS } from '../constants/missions';
import { resolveBrawling } from './rules/brawling';
import { resolveShooting } from './rules/shooting';
import { distance, isPointInTerrain, findFleePath, findNearestWalkable } from './gridUtils';
import { generateTerrain } from './terrainGenerator';
import { getWeaponById } from './gameLogic';
import { checkMissionStatus } from './rules/mission';

const BATTLE_GRID_SIZE = { width: 32, height: 32 };

/**
 * Finds a valid starting position for a participant, nudging them horizontally if the initial spot is blocked.
 */
const findValidStartPosition = (
    initialPos: Position, 
    existingParticipants: BattleParticipant[], 
    terrain: Terrain[],
    gridSize: { width: number, height: number }
): Position => {
    let checkPos = { ...initialPos };
    let offset = 0;
    let attempts = 0;
    
    while (attempts < gridSize.width) {
        const isOccupiedByParticipant = existingParticipants.some(p => p.position.x === checkPos.x && p.position.y === checkPos.y);
        const isBlockedByTerrain = terrain.some(t => t.isImpassable && isPointInTerrain(checkPos, t));

        if (!isOccupiedByParticipant && !isBlockedByTerrain) {
            return checkPos; // Found a valid spot
        }

        // Alternate nudging left and right
        attempts++;
        if (attempts % 2 === 1) {
            offset++;
            checkPos.x = initialPos.x + offset;
        } else {
            checkPos.x = initialPos.x - offset;
        }

        // Clamp to grid bounds
        if (checkPos.x < 0) checkPos.x = 0;
        if (checkPos.x >= gridSize.width) checkPos.x = gridSize.width - 1;
    }
    
    console.warn(`Could not find a valid start position near ${initialPos.x},${initialPos.y}. Defaulting to initial position.`);
    return initialPos; // Fallback
};


export const setupBattle = (
    crew: Crew, 
    baseEnemyCount: number, 
    missionType?: MissionType, 
    missionModifiers?: { vip?: boolean }
): Battle => {
    const participants: BattleParticipant[] = [];

    // Procedurally generate terrain
    const terrain = generateTerrain('Industrial', BATTLE_GRID_SIZE);
    
    // Select and initialize mission BEFORE setting up participants
    const missionTemplate = missionType 
        ? MISSION_DEFINITIONS.find(m => m.type === missionType) ?? MISSION_DEFINITIONS[0]
        : MISSION_DEFINITIONS[Math.floor(Math.random() * MISSION_DEFINITIONS.length)];

    const mission: Mission = {
        type: missionTemplate.type,
        titleKey: missionTemplate.titleKey,
        descriptionKey: missionTemplate.descriptionKey,
        status: 'in_progress'
    };
    
    let enemyCount = baseEnemyCount;

    // Create a temporary battle object to find walkable objective positions
    const tempBattleForSetup = {
        participants: [],
        gridSize: BATTLE_GRID_SIZE,
        terrain: terrain,
    } as Battle;
    
    const centerPos = { x: Math.floor(BATTLE_GRID_SIZE.width / 2), y: Math.floor(BATTLE_GRID_SIZE.height / 2) };
    const objectivePos = findNearestWalkable(centerPos, tempBattleForSetup);
    mission.objectivePosition = objectivePos;

    // Mission-specific setup
    switch(mission.type) {
        case 'Defend':
            enemyCount++;
            break;
        case 'Acquire':
            mission.itemPosition = objectivePos;
            break;
        case 'Deliver':
            mission.itemCarrierId = crew.members[Math.floor(Math.random() * crew.members.length)].id;
            break;
        case 'Patrol':
            const largeTerrain = terrain.filter(t => t.size.width * t.size.height >= 9);
            const patrolTerrain = [...largeTerrain].sort(() => 0.5 - Math.random()).slice(0, 3);
            mission.patrolPoints = patrolTerrain.map(t => ({ id: t.id, visited: false }));
            break;
        case 'Search':
            mission.searchRadius = 5;
            mission.searchedPositions = [];
            break;
    }


    crew.members.forEach((char, index) => {
        const initialX = Math.floor(BATTLE_GRID_SIZE.width / 2) - Math.floor(crew.members.length / 2) + index;
        const initialPos = { x: initialX, y: BATTLE_GRID_SIZE.height - 2 };
        
        const finalPos = findValidStartPosition(initialPos, participants, terrain, BATTLE_GRID_SIZE);

        participants.push({
            ...char,
            type: 'character',
            position: finalPos,
            status: 'active',
            actionsRemaining: 2,
            actionsTaken: { move: false, combat: false, dash: false, interact: false },
            stunTokens: 0,
            currentLuck: char.stats.luck,
            activeEffects: [],
            consumablesUsedThisTurn: 0,
            deflectorFieldUsedThisBattle: false,
        });
    });
    
    if (mission.type === 'Protect') {
        const vipId = `vip_${Date.now()}`;
        mission.vipId = vipId;
        const vipStats: CharacterStats = { reactions: 1, speed: 4, combat: 0, toughness: 3, savvy: 0, luck: 0 };
        const initialPos = { x: Math.floor(BATTLE_GRID_SIZE.width / 2), y: BATTLE_GRID_SIZE.height - 3 };
        const finalPos = findValidStartPosition(initialPos, participants, terrain, BATTLE_GRID_SIZE);

        participants.push({
            id: vipId,
            type: 'character',
            name: 'VIP',
            pronouns: 'they/them',
            backgroundId: 'bureaucrat',
            motivation: 'Survive',
            classId: 'baseline_human',
            stats: vipStats,
            xp: 0,
            consumables: [],
            weapons: [],
            backstory: 'A very important person who needs protection.',
            upgradesAvailable: 0,
            injuries: [],
            position: finalPos,
            status: 'active',
            actionsRemaining: 2,
            actionsTaken: { move: false, combat: false, dash: false, interact: false },
            stunTokens: 0,
            currentLuck: 0,
            activeEffects: [],
            consumablesUsedThisTurn: 0,
            deflectorFieldUsedThisBattle: false,
            task: 'idle',
        });
    }

    const enemyTurnOrder: string[] = [];
    for (let i = 0; i < enemyCount; i++) {
        const template = ENEMY_TEMPLATES[Math.floor(Math.random() * ENEMY_TEMPLATES.length)];
        const enemyId = `enemy_${Date.now()}_${i}`;
        
        const initialX = Math.floor(BATTLE_GRID_SIZE.width / 2) - Math.floor(enemyCount / 2) + i;
        const initialPos = { x: initialX, y: 1 };
        
        const finalPos = findValidStartPosition(initialPos, participants, terrain, BATTLE_GRID_SIZE);

        let aiType = template.ai;
        if (mission.type === 'Defend' && ['Cautious', 'Defensive', 'Tactical'].includes(aiType)) {
            aiType = 'Aggressive';
        }

        const enemyWeapons: CharacterWeapon[] = template.weapons.map(weaponId => ({
            instanceId: `ew_${enemyId}_${weaponId}`,
            weaponId: weaponId
        }));

        participants.push({
            ...template,
            id: enemyId,
            name: `${template.id} #${i + 1}`, // Use id for name generation
            ai: aiType,
            weapons: enemyWeapons,
            type: 'enemy',
            position: finalPos,
            status: 'active',
            actionsRemaining: 2,
            actionsTaken: { move: false, combat: false, dash: false, interact: false },
            stunTokens: 0,
            currentLuck: template.stats.luck,
            activeEffects: [],
            consumablesUsedThisTurn: 0,
            consumables: template.consumables,
            deflectorFieldUsedThisBattle: false,
        });
        enemyTurnOrder.push(enemyId);
    }
    
    if (mission.type === 'Eliminate') {
        mission.targetEnemyId = enemyTurnOrder[Math.floor(Math.random() * enemyTurnOrder.length)];
    }
    
    if (missionModifiers?.vip && enemyTurnOrder.length > 0) {
        const vipEnemyId = enemyTurnOrder[Math.floor(Math.random() * enemyTurnOrder.length)];
        const vipEnemy = participants.find(p => p.id === vipEnemyId) as Enemy | undefined;
        if(vipEnemy) {
            vipEnemy.stats.toughness += 1;
            vipEnemy.stats.combat = 2; // Sets final combat skill to +2
        }
    }

    return {
        id: `battle_${Date.now()}`,
        participants,
        gridSize: BATTLE_GRID_SIZE,
        terrain,
        mission: mission,
        log: [{ key: 'log.info.battleBegins' }],
        round: 1,
        phase: 'reaction_roll',
        quickActionOrder: [],
        slowActionOrder: [],
        reactionRolls: {},
        reactionRerollsUsed: false,
        activeParticipantId: null,
        currentTurnIndex: 0,
        enemyTurnOrder,
        followUpState: null,
    };
};

export const setupMultiplayerBattle = (hostCrew: Crew, guestCrew: Crew): Battle => {
    const participants: BattleParticipant[] = [];
    const terrain = generateTerrain('Industrial', BATTLE_GRID_SIZE);
    
    const mission: Mission = {
        type: 'Fight Off',
        titleKey: 'missions.titles.FightOff',
        descriptionKey: 'missions.descriptions.FightOff',
        status: 'in_progress'
    };

    // Setup Host Crew (bottom of the map)
    hostCrew.members.forEach((char, index) => {
        const initialX = Math.floor(BATTLE_GRID_SIZE.width / 2) - Math.floor(hostCrew.members.length / 2) + index;
        const initialPos = { x: initialX, y: BATTLE_GRID_SIZE.height - 2 };
        const finalPos = findValidStartPosition(initialPos, participants, terrain, BATTLE_GRID_SIZE);

        participants.push({
            ...char,
            id: `host_${char.id}`, // Prefix ID to identify ownership
            type: 'character',
            position: finalPos,
            status: 'active',
            actionsRemaining: 2,
            actionsTaken: { move: false, combat: false, dash: false, interact: false },
            stunTokens: 0,
            currentLuck: char.stats.luck,
            activeEffects: [],
            consumablesUsedThisTurn: 0,
            deflectorFieldUsedThisBattle: false,
        });
    });

    // Setup Guest Crew (top of the map)
    guestCrew.members.forEach((char, index) => {
        const initialX = Math.floor(BATTLE_GRID_SIZE.width / 2) - Math.floor(guestCrew.members.length / 2) + index;
        const initialPos = { x: initialX, y: 1 };
        const finalPos = findValidStartPosition(initialPos, participants, terrain, BATTLE_GRID_SIZE);

        participants.push({
            ...char,
            id: `guest_${char.id}`, // Prefix ID to identify ownership
            type: 'character',
            position: finalPos,
            status: 'active',
            actionsRemaining: 2,
            actionsTaken: { move: false, combat: false, dash: false, interact: false },
            stunTokens: 0,
            currentLuck: char.stats.luck,
            activeEffects: [],
            consumablesUsedThisTurn: 0,
            deflectorFieldUsedThisBattle: false,
        });
    });

    const firstPlayer: MultiplayerRole = Math.random() < 0.5 ? 'host' : 'guest';

    return {
        id: `mp_battle_${Date.now()}`,
        participants,
        gridSize: BATTLE_GRID_SIZE,
        terrain,
        mission,
        log: [{ key: 'log.info.battleBegins' }],
        round: 1,
        phase: 'reaction_roll',
        quickActionOrder: [],
        slowActionOrder: [],
        reactionRolls: {},
        reactionRerollsUsed: false,
        activeParticipantId: null,
        currentTurnIndex: 0,
        enemyTurnOrder: [],
        followUpState: null,
        // --- Multiplayer specific ---
        firstPlayerRole: firstPlayer,
        activePlayerRole: null,
    };
};


export const applyEnemyAction = (battle: Battle, enemyId: string, actionPlan: AIActionPlan, multiplayerRole: MultiplayerRole | null): LogEntry[] => {
    let logs: LogEntry[] = [];
    
    let enemyRef = battle.participants.find(p => p.id === enemyId);
    if (!enemyRef || enemyRef.status === 'casualty' || !enemyRef.name) {
        return [];
    }
    
    // --- Special handling for flee ---
    // The decision to flee is made in `getEnemyAIAction`, but the effect removal happens on application.
    const terrifyingEffect = enemyRef.activeEffects.find(e => e.sourceId === 'terrifying');
    if (terrifyingEffect) {
        logs.push({ key: 'log.enemyPhase.panickedFlee', params: { name: enemyRef.name }, source: 'enemy' });
        if (actionPlan.type === 'hold' && actionPlan.reason) {
            logs.push({ key: actionPlan.reason, params: { name: enemyRef.name }, source: 'enemy' });
        }
        enemyRef.activeEffects = enemyRef.activeEffects.filter(e => e.sourceId !== 'terrifying');
    }

    // --- Execute Action Plan ---
    switch (actionPlan.type) {
        case 'move':
            enemyRef.position = actionPlan.targetPos;
            if (terrifyingEffect) {
                logs.push({key: 'log.enemyPhase.flees', params: {name: enemyRef.name}, source: 'enemy'});
            } else {
                logs.push({ key: 'log.enemyPhase.movesCloser', params: { name: enemyRef.name }, source: 'enemy' });
            }
            break;
        case 'shoot':
            const target = battle.participants.find(p => p.id === actionPlan.targetId);
            const weapon = battle.participants.find(p => p.id === enemyId)?.weapons.map(cw => getWeaponById(cw.weaponId)).find(w => w?.id === actionPlan.weaponId);
            if (target && weapon) {
                const shootLogs = resolveShooting(enemyRef, target, weapon, battle, actionPlan.isAimed, false, multiplayerRole);
                logs.push(...shootLogs.map(l => typeof l === 'string' ? {key:l} : {...l, source: 'enemy' as const}));
            }
            break;
        case 'brawl':
            const brawlTarget = battle.participants.find(p => p.id === actionPlan.targetId);
            if (brawlTarget) {
                const brawlLogs = resolveBrawling(enemyRef, brawlTarget, actionPlan.weaponId, battle, multiplayerRole);
                logs.push(...brawlLogs.map(l => typeof l === 'string' ? {key:l} : {...l, source: 'enemy' as const}));
            }
            break;
        case 'hold':
            if (!terrifyingEffect) { // Don't log "holds position" if they were trapped and fleeing
                logs.push({ key: 'log.enemyPhase.holdsPosition', params: { name: enemyRef.name }, source: 'enemy' });
            }
            break;
    }

    if (battle.mission.status === 'in_progress') {
        const { logs: missionLogs } = checkMissionStatus(battle, 'after_action');
        logs.push(...missionLogs);
    }

    // --- End of Turn Cleanup ---
    if (enemyRef.status === 'stunned' && enemyRef.stunTokens > 0) {
         const newTokens = enemyRef.stunTokens - 1;
         enemyRef.stunTokens = newTokens;
         enemyRef.status = newTokens > 0 ? 'stunned' : 'active';
    }
    
    return logs;
};