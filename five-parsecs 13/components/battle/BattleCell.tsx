import React from 'react';
import { Battle, BattleParticipant, Position, MultiplayerRole, Terrain, PlayerActionUIState } from '../../types';
import { UsePlayerActionsReturn } from '../../hooks/usePlayerActions';
import { Building, Container, Cog, Construction, CircleDot, Cylinder, Trophy, Truck, Box, Mountain, Signpost, User, Bot, Skull, Shield, DoorOpen, Package, Search } from 'lucide-react';
import { calculateCover, hasLineOfSight } from '../../services/rules/visibility';
import { distance } from '../../services/gridUtils';
import useGameStore from '../../store';

const TERRAIN_VISUALS: Record<string, { bg: string, icon: React.ReactNode }> = {
    'Large Structure': { bg: 'bg-slate-700', icon: null },
    'Building A': { bg: 'bg-slate-700', icon: null },
    'Building B': { bg: 'bg-slate-700', icon: null },
    'Building': { bg: 'bg-slate-700', icon: null },
    'Wall': { bg: 'bg-slate-700/80', icon: null },
    'Large Structure Interior': { bg: 'bg-slate-800/60', icon: null },
    'Building A Interior': { bg: 'bg-slate-800/60', icon: null },
    'Building B Interior': { bg: 'bg-slate-800/60', icon: null },
    'Building Interior': { bg: 'bg-slate-800/60', icon: null },
    'Control Tower Interior': { bg: 'bg-slate-800/60', icon: null },
    'Door': { bg: 'bg-amber-800/50', icon: <DoorOpen size={16} className="text-amber-200 opacity-80"/> },
    'Control Tower': { bg: 'bg-slate-700', icon: <Building size={16} className="text-slate-500 opacity-60" /> },
    'Container': { bg: 'bg-gray-600', icon: <Container size={16} className="text-gray-400 opacity-60" /> },
    'Equipment': { bg: 'bg-amber-800/60', icon: <Cog size={16} className="text-amber-300 opacity-70" /> },
    'Machinery': { bg: 'bg-amber-800/60', icon: <Cog size={16} className="text-amber-300 opacity-70" /> },
    'Fence Post': { bg: 'bg-yellow-700/50', icon: <Construction size={16} className="text-yellow-300 opacity-70" /> },
    'Barricade': { bg: 'bg-orange-800/60', icon: <Construction size={16} className="text-orange-300 opacity-70" /> },
    'Ruined Wall': { bg: 'bg-stone-800/60', icon: <Construction size={16} className="text-stone-400 opacity-70" /> },
    'Wreckage Line': { bg: 'bg-gray-800/60', icon: <Construction size={16} className="text-gray-400 opacity-70" /> },
    'Landing Pad': { bg: 'bg-slate-600/50', icon: <CircleDot size={16} className="text-slate-400 opacity-50" /> },
    'Barrel': { bg: 'bg-amber-900/80', icon: <Cylinder size={16} className="text-amber-400 opacity-70" /> },
    'Sign Post': { bg: 'bg-transparent', icon: <Signpost size={16} className="text-slate-500 opacity-90" /> },
    'Statue': { bg: 'bg-stone-700', icon: <Trophy size={16} className="text-stone-400 opacity-70" /> },
    'Vehicle': { bg: 'bg-red-900/70', icon: <Truck size={16} className="text-red-400 opacity-70" /> },
    'Scatter': { bg: 'bg-slate-600/70', icon: <Box size={16} className="text-slate-400 opacity-70" /> },
    'Rubble': { bg: 'bg-stone-800/70', icon: <Box size={16} className="text-stone-500 opacity-70" /> },
    'Hill': { bg: 'bg-emerald-900/50', icon: <Mountain size={16} className="text-emerald-400 opacity-50" /> },
    'Rock Ridge': { bg: 'bg-stone-700/60', icon: <Mountain size={16} className="text-stone-400 opacity-60" /> },
    'default': { bg: 'bg-purple-900/50', icon: null },
};

type BattleCellProps = {
    x: number;
    y: number;
    participant?: BattleParticipant;
    terrain?: Terrain;
    uiState: PlayerActionUIState;
    derivedData: UsePlayerActionsReturn['derivedData'];
    activeParticipantId: string | null;
    animatingParticipantId: string | null;
    selectedParticipantId: string | null;
    characterPerformingAction?: BattleParticipant;
    validShootTargetIds: Set<string>;
    isMyTurn: boolean;
    multiplayerRole: MultiplayerRole | null;
    battle: Battle;
    isInteractionHighlight: boolean;
    onCellClick: (pos: Position, participant?: BattleParticipant) => void;
    onHover: (pos: Position | null) => void;
};

const BattleCell: React.FC<BattleCellProps> = (props) => {
    const {
        x, y, participant, terrain, uiState, derivedData, activeParticipantId,
        animatingParticipantId, selectedParticipantId, characterPerformingAction, validShootTargetIds,
        isMyTurn, multiplayerRole, battle, isInteractionHighlight, onCellClick, onHover
    } = props;
    
    const pos = {x, y};
    const posKey = `${x},${y}`;
    
    let cellBg = 'bg-transparent';
    let cellBorder = 'border-slate-700/50';
    let isClickable = false;
    let cellIcon: React.ReactNode = null;
    let providesCoverForMove = false;

    if (terrain) {
      const visual = TERRAIN_VISUALS[terrain.name] || TERRAIN_VISUALS.default;
      cellBg = visual.bg;
      cellIcon = visual.icon;
    }

    const isReachableMoveCell = (uiState.mode === 'move' || uiState.mode === 'follow_up_move') && derivedData.reachableCells?.has(posKey);
    
    const isOpponent = (p: BattleParticipant) => {
        if (multiplayerRole) return !p.id.startsWith(multiplayerRole);
        return p.type === 'enemy';
    };

    const isItemOnGround = battle.mission.itemPosition && battle.mission.itemPosition.x === x && battle.mission.itemPosition.y === y;
    const isItemCarrier = participant && battle.mission.itemCarrierId === participant.id;
    const isSearched = battle.mission.type === 'Search' && battle.mission.searchedPositions?.some(p => p.x === x && p.y === y);

    const isHighlightedForInteraction = (isInteractionHighlight || isItemOnGround) && uiState.mode === 'idle' && !isSearched;
    if (isHighlightedForInteraction) {
        cellBg = 'bg-yellow-500/30';
        cellBorder = 'border-yellow-400/70';
    }

    if (isMyTurn && uiState.mode !== 'idle') {
        if (isReachableMoveCell) {
            providesCoverForMove = derivedData.coverStatus.get(posKey) ?? false;
            cellBg = providesCoverForMove ? 'bg-blue-600/20' : 'bg-cyan-500/20';
            cellBorder = providesCoverForMove ? 'border-blue-400/80' : 'border-cyan-400/80';
            isClickable = true;
        } else if (uiState.mode === 'shoot' && uiState.weaponInstanceId && participant && validShootTargetIds.has(participant.id)) {
            cellBg = 'bg-red-500/20';
            cellBorder = 'border-red-400/80';
            isClickable = true;
        } else if (uiState.mode === 'brawling' && participant && isOpponent(participant) && characterPerformingAction && distance(characterPerformingAction.position, participant.position) <= 1) {
            cellBg = 'bg-red-500/20';
            cellBorder = 'border-red-400/80';
            isClickable = true;
        }
    }

    const isPath = derivedData.hoveredPath?.some(p => p.x === x && p.y === y);
    if (isPath) {
      cellBg = providesCoverForMove ? 'bg-blue-600/30' : 'bg-cyan-500/30';
      cellBorder = providesCoverForMove ? 'border-blue-400' : 'border-cyan-400';
    }

    if (derivedData.hoveredPath && isPath && derivedData.hoveredPath[derivedData.hoveredPath.length - 1].x === x && derivedData.hoveredPath[derivedData.hoveredPath.length - 1].y === y) {
        cellBg += ' brightness-150';
    }

    const isAnimating = participant && animatingParticipantId === participant.id;

    return (
        <div
          className={`border ${cellBorder} ${cellBg} flex items-center justify-center relative aspect-square transition-colors duration-200 ${isClickable || !!participant ? 'cursor-pointer' : ''}`}
          onClick={() => onCellClick(pos, participant)}
          onMouseEnter={() => onHover(pos)}
          onMouseLeave={() => onHover(null)}
        >
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">{cellIcon}</div>
          {isSearched && (
            <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center pointer-events-none">
                <Search size={16} className="text-slate-500" />
            </div>
          )}
          {isItemOnGround && (
            <div className="absolute z-10 animate-pulse">
                <Package size={20} className="text-amber-400 drop-shadow-lg" />
            </div>
          )}
          {isReachableMoveCell && providesCoverForMove && (<Shield size={14} className="absolute text-blue-300 opacity-40 pointer-events-none" />)}
          {participant && (
            <div title={participant.name} className={`w-3/4 h-3/4 rounded-full flex items-center justify-center border-2 transition-all duration-300 relative z-10
              ${!isOpponent(participant) ? 'bg-cyan-600 border-cyan-300' : 'bg-red-600 border-red-300'}
              ${selectedParticipantId === participant.id ? 'ring-4 ring-yellow-400' : ''}
              ${activeParticipantId === participant.id && animatingParticipantId !== participant.id ? 'animate-pulse ring-2 ring-white' : ''}
              ${participant.status === 'casualty' ? 'opacity-40 bg-gray-700' : ''}
              ${participant.status === 'stunned' ? 'opacity-70 animate-pulse border-yellow-400' : ''}
              ${participant.status === 'dazed' ? 'opacity-70 ring-2 ring-purple-500 animate-pulse' : ''}
              ${isAnimating ? 'opacity-0' : ''}
            `}>
              {participant.status === 'casualty' ? <Skull size={16} /> : (isOpponent(participant) ? <Bot size={16} /> : <User size={16} />)}
              {isItemCarrier && (
                <div className="absolute -top-1.5 -left-1.5 bg-amber-500 rounded-full p-0.5 shadow-lg">
                    <Package size={12} className="text-white" />
                </div>
              )}
              {participant.stunTokens > 0 && <span className="absolute -bottom-1 -right-1 bg-yellow-500 text-black text-xs font-bold rounded-full w-4 h-4 flex items-center justify-center">{participant.stunTokens}</span>}
              {characterPerformingAction && validShootTargetIds.has(participant.id) && calculateCover(characterPerformingAction, participant, battle) && (
                <Shield size={12} className="absolute -top-1 -left-1 text-white bg-blue-600 rounded-full p-0.5" />
              )}
            </div>
          )}
          {isPath && isClickable && derivedData.hoveredPath && derivedData.hoveredPath[derivedData.hoveredPath.length - 1].x === x && derivedData.hoveredPath[derivedData.hoveredPath.length - 1].y === y && (
            <span className="absolute text-white font-bold text-lg z-20 drop-shadow-lg pointer-events-none">
              {derivedData.reachableCells?.get(posKey)}
            </span>
          )}
        </div>
    );
};

// Custom comparison function for React.memo
const areEqual = (prevProps: BattleCellProps, nextProps: BattleCellProps) => {
    const posKey = `${nextProps.x},${nextProps.y}`;

    // Participant changes
    if (prevProps.participant?.id !== nextProps.participant?.id ||
        prevProps.participant?.status !== nextProps.participant?.status ||
        prevProps.participant?.stunTokens !== nextProps.participant?.stunTokens) {
        return false;
    }
    
    // Terrain changes (name is a proxy for type/style)
    if(prevProps.terrain?.name !== nextProps.terrain?.name || prevProps.terrain?.type !== nextProps.terrain?.type) return false;

    // Mission item changes (carrier or ground position)
    const wasCarrier = prevProps.participant && prevProps.battle.mission.itemCarrierId === prevProps.participant.id;
    const isCarrier = nextProps.participant && nextProps.battle.mission.itemCarrierId === nextProps.participant.id;
    if (wasCarrier !== isCarrier) return false;

    const wasItemOnGround = prevProps.battle.mission.itemPosition && prevProps.battle.mission.itemPosition.x === prevProps.x && prevProps.battle.mission.itemPosition.y === prevProps.y;
    const isItemOnGround = nextProps.battle.mission.itemPosition && nextProps.battle.mission.itemPosition.x === nextProps.x && nextProps.battle.mission.itemPosition.y === nextProps.y;
    if (wasItemOnGround !== isItemOnGround) return false;


    // Selection/Active changes
    const wasSelected = prevProps.selectedParticipantId === prevProps.participant?.id;
    const isSelected = nextProps.selectedParticipantId === nextProps.participant?.id;
    if (wasSelected !== isSelected) return false;

    const wasActive = prevProps.activeParticipantId === prevProps.participant?.id;
    const isActive = nextProps.activeParticipantId === nextProps.participant?.id;
    if (wasActive !== isActive) return false;
    
    const wasAnimating = prevProps.animatingParticipantId === prevProps.participant?.id;
    const isAnimating = nextProps.animatingParticipantId === nextProps.participant?.id;
    if(wasAnimating !== isAnimating) return false;

    // Interaction Highlight change
    if (prevProps.isInteractionHighlight !== nextProps.isInteractionHighlight) return false;
    
    // If it is a highlight, it depends on the UI mode to show/hide, so we need to check that too.
    // Also, searched state can affect highlight.
    const wasSearched = prevProps.battle.mission.type === 'Search' && prevProps.battle.mission.searchedPositions?.some(p => p.x === prevProps.x && p.y === prevProps.y);
    const isSearched = nextProps.battle.mission.type === 'Search' && nextProps.battle.mission.searchedPositions?.some(p => p.x === nextProps.x && p.y === nextProps.y);
    if(wasSearched !== isSearched) return false;

    if ((nextProps.isInteractionHighlight || isItemOnGround) && (prevProps.uiState.mode !== nextProps.uiState.mode || wasSearched !== isSearched) ) return false;


    // UI State changes (movement, targeting)
    const wasReachable = (prevProps.uiState.mode === 'move' || prevProps.uiState.mode === 'follow_up_move') && prevProps.derivedData.reachableCells?.has(posKey);
    const isReachable = (nextProps.uiState.mode === 'move' || nextProps.uiState.mode === 'follow_up_move') && nextProps.derivedData.reachableCells?.has(posKey);
    if(wasReachable !== isReachable) return false;

    const wasTarget = prevProps.uiState.mode === 'shoot' && prevProps.validShootTargetIds.has(prevProps.participant?.id ?? '');
    const isTarget = nextProps.uiState.mode === 'shoot' && nextProps.validShootTargetIds.has(nextProps.participant?.id ?? '');
    if (wasTarget !== isTarget) return false;

    const wasBrawlTarget = prevProps.uiState.mode === 'brawling' && prevProps.participant && distance(prevProps.characterPerformingAction?.position ?? {x:-99,y:-99}, prevProps.participant.position) <= 1;
    const isBrawlTarget = nextProps.uiState.mode === 'brawling' && nextProps.participant && distance(nextProps.characterPerformingAction?.position ?? {x:-99,y:-99}, nextProps.participant.position) <= 1;
    if(wasBrawlTarget !== isBrawlTarget) return false;
    
    // Hover path changes
    const wasPath = prevProps.derivedData.hoveredPath?.some(p => p.x === prevProps.x && p.y === prevProps.y);
    const isPath = nextProps.derivedData.hoveredPath?.some(p => p.x === nextProps.x && p.y === nextProps.y);
    if(wasPath !== isPath) return false;

    // Cover status for movement preview
    if(isReachable) {
        const wasCover = prevProps.derivedData.coverStatus.get(posKey);
        const isCover = nextProps.derivedData.coverStatus.get(posKey);
        if (wasCover !== isCover) return false;
    }
    
    // Target cover status preview
    if (isTarget) {
        const wasTargetCovered = prevProps.characterPerformingAction && prevProps.participant ? calculateCover(prevProps.characterPerformingAction, prevProps.participant, prevProps.battle) : false;
        const isTargetCovered = nextProps.characterPerformingAction && nextProps.participant ? calculateCover(nextProps.characterPerformingAction, nextProps.participant, nextProps.battle) : false;
        if(wasTargetCovered !== isTargetCovered) return false;
    }

    return true; // If none of the above, don't re-render
}


export default React.memo(BattleCell, areEqual);