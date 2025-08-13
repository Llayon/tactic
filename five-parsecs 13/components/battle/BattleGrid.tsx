import React from 'react';
import { Battle, BattleParticipant, Position, MultiplayerRole, Terrain } from '../../types';
import { usePlayerActions } from '../../hooks/usePlayerActions';
import Card from '../ui/Card';
import BattleCell from './BattleCell';
import useGameStore from '../../store';
import { isPointInTerrain } from '../../services/gridUtils';

type BattleGridProps = {
  hoveredPos: Position | null;
  setHoveredPos: React.Dispatch<React.SetStateAction<Position | null>>;
};

const BattleGrid: React.FC<BattleGridProps> = ({ hoveredPos, setHoveredPos }) => {
  const battle = useGameStore(state => state.battle)!;
  const activeParticipantId = useGameStore(state => state.battle?.activeParticipantId);
  const animatingParticipantId = useGameStore(state => state.animatingParticipantId);
  const selectedParticipantId = useGameStore(state => state.selectedParticipantId);
  const multiplayerRole = useGameStore(state => state.multiplayerRole);
  const setSelectedParticipantId = useGameStore(state => state.actions.setSelectedParticipantId);

  const playerActions = usePlayerActions({ hoveredPos });
  const { uiState, derivedData, handlers } = playerActions;

  // Correctly determine if it is the current user's turn.
  const isMyTurn = multiplayerRole
    ? battle.activePlayerRole === multiplayerRole
    : !!activeParticipantId;
    
  // Find all participants by their position for quick lookup
  const participantsByPosition = React.useMemo(() => {
    const map = new Map<string, BattleParticipant>();
    battle.participants.forEach(p => {
        map.set(`${p.position.x},${p.position.y}`, p);
    });
    return map;
  }, [battle.participants]);
  
  // Find all terrain by position for quick lookup, ensuring doors render on top of walls
  const terrainByPosition = React.useMemo(() => {
    const map = new Map<string, Terrain>();
     // Sort terrain so that interactive/passable things like doors are processed last and overwrite walls
    const sortedTerrain = [...battle.terrain].sort((a, b) => {
        if (a.type === 'Door' && b.type !== 'Door') return 1;
        if (b.type === 'Door' && a.type !== 'Door') return -1;
        if (a.type === 'Interior' && b.type !== 'Interior') return -1;
        if (b.type === 'Interior' && a.type !== 'Interior') return 1;
        return 0;
    });

    for (const t of sortedTerrain) {
        for (let y = t.position.y; y < t.position.y + t.size.height; y++) {
            for (let x = t.position.x; x < t.position.x + t.size.width; x++) {
                 map.set(`${x},${y}`, t);
            }
        }
    }
    return map;
  }, [battle.terrain]);


  const characterPerformingAction = React.useMemo(() => {
    if (multiplayerRole) {
        if (uiState.mode !== 'idle') {
            return battle.participants.find(p => p.id === uiState.characterId);
        }
        return undefined;
    }
    return battle.participants.find(p => p.id === activeParticipantId);
  }, [uiState, battle.participants, multiplayerRole, activeParticipantId]);


  const validShootTargetIds = React.useMemo(() => {
      if (isMyTurn && uiState.mode === 'shoot' && uiState.weaponId && characterPerformingAction) {
          return new Set(handlers.getValidShootTargets(characterPerformingAction, uiState.weaponId).map(t => t.id));
      }
      return new Set<string>();
  }, [isMyTurn, uiState, characterPerformingAction, handlers]);

  const interactionHighlightPositions = React.useMemo(() => {
    const posSet = new Set<string>();
    if (!derivedData.interactionHighlights) return posSet;

    for (const highlight of derivedData.interactionHighlights) {
        if (highlight.type === 'position') {
            posSet.add(`${highlight.pos.x},${highlight.pos.y}`);
        } else if (highlight.type === 'terrain') {
            const t = battle.terrain.find(terrain => terrain.id === highlight.id);
            if (t) {
                for (let y = t.position.y; y < t.position.y + t.size.height; y++) {
                    for (let x = t.position.x; x < t.position.x + t.size.width; x++) {
                        posSet.add(`${x},${y}`);
                    }
                }
            }
        }
    }
    return posSet;
  }, [derivedData.interactionHighlights, battle.terrain]);

  const onParticipantSelect = React.useCallback((participant: BattleParticipant) => {
    if (battle.phase === 'battle_over') {
      setSelectedParticipantId(participant.id);
      handlers.cancelAction();
      return;
    }
    
    setSelectedParticipantId(participant.id);
    handlers.cancelAction();
  }, [battle.phase, setSelectedParticipantId, handlers]);

  const handleCellClick = React.useCallback((pos: Position, participant: BattleParticipant | undefined) => {
      const isUiActive = uiState.mode !== 'idle';
      if(isUiActive) {
          handlers.handleGridClick(pos);
      } else if (participant) {
          onParticipantSelect(participant);
      }
  }, [uiState, handlers, onParticipantSelect]);

  const cells = [];
  for (let y = 0; y < battle.gridSize.height; y++) {
    for (let x = 0; x < battle.gridSize.width; x++) {
      const pos = { x, y };
      const posKey = `${x},${y}`;
      
      const participant = participantsByPosition.get(posKey);
      const terrain = terrainByPosition.get(posKey);
      const isInteractionHighlight = interactionHighlightPositions.has(posKey);
      
      cells.push(
        <BattleCell
            key={posKey}
            x={x}
            y={y}
            participant={participant}
            terrain={terrain}
            uiState={uiState}
            derivedData={derivedData}
            activeParticipantId={activeParticipantId}
            animatingParticipantId={animatingParticipantId}
            selectedParticipantId={selectedParticipantId}
            characterPerformingAction={characterPerformingAction}
            validShootTargetIds={validShootTargetIds}
            isMyTurn={isMyTurn}
            multiplayerRole={multiplayerRole}
            battle={battle}
            isInteractionHighlight={isInteractionHighlight}
            onCellClick={handleCellClick}
            onHover={setHoveredPos}
        />
      );
    }
  }

  return (
    <div className="inline-block min-w-full">
      <Card className="p-1 sm:p-2">
        <div className="grid gap-0" style={{ gridTemplateColumns: `repeat(${battle.gridSize.width}, 1fr)` }}>
          {cells}
        </div>
      </Card>
    </div>
  );
};

export default BattleGrid;