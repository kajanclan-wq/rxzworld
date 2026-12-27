import React from 'react';
import type { MetaSyntaxNode } from '../sim/types';

interface MetaSyntaxGraphProps {
  nodes: MetaSyntaxNode[];
}

const LAYER_X: Record<MetaSyntaxNode['layer'], number> = {
  perception: 44,
  token: 132,
  memory: 220,
  drive: 294,
  intent: 356,
};

const LAYER_COLOR: Record<MetaSyntaxNode['layer'], string> = {
  perception: '#82966a',
  token: '#d98a36',
  memory: '#9a9e8c',
  drive: '#b87650',
  intent: '#ede4d0',
};

function shortLabel(label: string): string {
  const clean = label.replace(/^память:\s*/i, '');
  const firstWord = clean.split(/[\s/]+/)[0] ?? clean;
  if (firstWord.length <= 11) return firstWord;
  return `${firstWord.slice(0, 10)}.`;
}

export const MetaSyntaxGraph: React.FC<MetaSyntaxGraphProps> = ({ nodes }) => {
  const positioned = new Map<string, { x: number; y: number; node: MetaSyntaxNode }>();
  const layerCounts: Record<string, number> = {};
  const layerTotals: Record<string, number> = {};

  for (const n of nodes) {
    layerTotals[n.layer] = (layerTotals[n.layer] ?? 0) + 1;
  }

  for (const n of nodes) {
    const idx = layerCounts[n.layer] ?? 0;
    layerCounts[n.layer] = idx + 1;
    const total = layerTotals[n.layer] ?? 1;
    const x = LAYER_X[n.layer];
    const y = total === 1 ? 70 : 28 + (idx * 84) / Math.max(1, total - 1);
    positioned.set(n.id, { x, y, node: n });
  }

  const edges: Array<{ x1: number; y1: number; x2: number; y2: number; w: number }> = [];
  for (const item of positioned.values()) {
    for (const targetId of item.node.links) {
      const target = positioned.get(targetId);
      if (!target) continue;
      edges.push({
        x1: item.x,
        y1: item.y,
        x2: target.x,
        y2: target.y,
        w: (item.node.weight + target.node.weight) * 0.5,
      });
    }
  }

  return (
    <svg
      viewBox="0 0 400 144"
      className="w-full h-36 rounded"
      style={{ backgroundColor: 'rgba(14,16,13,0.82)', border: '1px solid rgba(200,180,138,0.18)' }}
      aria-label="Граф MetaSyntax"
      role="img"
    >
      {edges.map((e, i) => (
        <line
          key={i}
          x1={e.x1}
          y1={e.y1}
          x2={e.x2}
          y2={e.y2}
          stroke="#c8b48a"
          strokeOpacity={0.18 + e.w * 0.36}
          strokeWidth={1 + e.w * 1.1}
        />
      ))}
      {[...positioned.values()].map(({ x, y, node }) => (
        <g key={node.id}>
          <title>{node.label}</title>
          <circle
            cx={x}
            cy={y}
            r={5.5 + node.weight * 4.5}
            fill={LAYER_COLOR[node.layer]}
            fillOpacity={0.9}
            stroke="#141613"
            strokeWidth="1.5"
          />
          <text
            x={x}
            y={y + 18}
            textAnchor="middle"
            fill="#e5dcc8"
            fontSize="8.8"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            {shortLabel(node.label)}
          </text>
        </g>
      ))}
    </svg>
  );
};
