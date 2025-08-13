import React, { useLayoutEffect, useState } from 'react';
import useGameStore from '../../store';
import { User, Bot } from 'lucide-react';

interface AnimationLayerProps {
  gridRef: React.RefObject<HTMLDivElement>;
}

const AnimationLayer: React.FC<AnimationLayerProps> = ({ gridRef }) => {
  const animation = useGameStore((state) => state.animation);
  const animatingParticipantId = useGameStore((state) => state.animatingParticipantId);
  const battle = useGameStore((state) => state.battle);
  const [gridRect, setGridRect] = useState<DOMRect | null>(null);

  useLayoutEffect(() => {
    const updateRect = () => {
      if (gridRef.current) {
        setGridRect(gridRef.current.getBoundingClientRect());
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    return () => window.removeEventListener('resize', updateRect);
  }, [gridRef]);

  if (!animation || !gridRect || !battle) return null;

  const cellWidth = gridRect.width / battle.gridSize.width;
  const cellHeight = gridRect.height / battle.gridSize.height;

  const getPixelPos = (pos: { x: number; y: number }) => ({
    cx: (pos.x + 0.5) * cellWidth,
    cy: (pos.y + 0.5) * cellHeight,
  });
  
  const participant = battle.participants.find(p => p.id === animatingParticipantId);

  return (
    <svg
      className="absolute top-0 left-0 w-full h-full pointer-events-none z-20"
      width={gridRect.width}
      height={gridRect.height}
    >
      {animation.type === 'move' && participant && animation.path.length > 0 && (
        <g key={animation.id}>
          <path
            d={`M${animation.path.map(p => `${(p.x + 0.5) * cellWidth} ${(p.y + 0.5) * cellHeight}`).join(' L')}`}
            fill="none"
            stroke="rgba(0, 255, 255, 0.5)"
            strokeWidth="3"
            strokeDasharray="5 5"
          />
          <g>
            <animateMotion
              dur="1s"
              path={`M${animation.path.map(p => `${(p.x + 0.5) * cellWidth} ${(p.y + 0.5) * cellHeight}`).join(' L')}`}
              fill="freeze"
            />
            <circle cx="0" cy="0" r={cellWidth * 0.375} fill={participant.type === 'enemy' ? '#dc2626' : '#0891b2'} />
            <foreignObject x={-cellWidth/4} y={-cellWidth/4} width={cellWidth/2} height={cellWidth/2} className="text-white">
                 {participant.type === 'enemy' ? <Bot size="100%" /> : <User size="100%" />}
            </foreignObject>
          </g>
        </g>
      )}
      {animation.type === 'shoot' && (
        <line
          key={animation.id}
          x1={getPixelPos(animation.from).cx}
          y1={getPixelPos(animation.from).cy}
          x2={getPixelPos(animation.to).cx}
          y2={getPixelPos(animation.to).cy}
          stroke="#fef08a"
          strokeWidth="3"
          className="laser"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export default AnimationLayer;