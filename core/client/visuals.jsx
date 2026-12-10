import React from 'react';

export function ScoreRing({ score = 0, max = 100 }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, score / 100));
  const offset = circumference * (1 - pct);
  const color = score >= 80 ? '#34D399' : score >= 55 ? '#FBBF24' : '#FB7185';

  return (
    <div className="ds-score-ring">
      <svg width="132" height="132" viewBox="0 0 132 132" aria-label={`Overall score ${score} out of ${max}`}>
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth="10"
        />
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 66 66)"
        />
        <text x="66" y="64" textAnchor="middle" fill="#F3F4F6" fontSize="28" fontWeight="700">
          {score}
        </text>
        <text x="66" y="84" textAnchor="middle" fill="#9CA3AF" fontSize="12">
          / {max}
        </text>
      </svg>
    </div>
  );
}

export function RadarChart({ categories = [] }) {
  if (!categories.length) return null;
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 86;
  const n = categories.length;

  const pointAt = (idx, ratio) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = categories.map((cat, idx) => pointAt(idx, (cat.score || 0) / 100));
  const polygon = dataPoints.map((p) => p.join(',')).join(' ');

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="ds-radar"
      aria-label="Code quality category radar chart"
    >
      {rings.map((r) => {
        const pts = categories.map((_, idx) => pointAt(idx, r).join(',')).join(' ');
        return (
          <polygon
            key={r}
            points={pts}
            fill="none"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth="1"
          />
        );
      })}
      {categories.map((cat, idx) => {
        const [x2, y2] = pointAt(idx, 1);
        const [lx, ly] = pointAt(idx, 1.22);
        return (
          <g key={cat.id}>
            <line
              x1={cx}
              y1={cy}
              x2={x2}
              y2={y2}
              stroke="rgba(148, 163, 184, 0.18)"
              strokeWidth="1"
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#9CA3AF"
              fontSize="10"
            >
              {cat.name.split(' ')[0]}
            </text>
          </g>
        );
      })}
      <polygon
        points={polygon}
        fill="rgba(139, 92, 246, 0.25)"
        stroke="#8B5CF6"
        strokeWidth="2"
      />
      {dataPoints.map(([x, y], idx) => (
        <circle key={idx} cx={x} cy={y} r="4" fill="#34D399" />
      ))}
    </svg>
  );
}

const NODE_COLORS = {
  entry: '#8B5CF6',
  function: '#38BDF8',
  decision: '#FBBF24',
  loop: '#A78BFA',
  process: '#64748B',
  error: '#FB7185',
  output: '#34D399',
};

export function FlowDiagram({ flow }) {
  const nodes = flow?.nodes || [];
  if (nodes.length === 0) {
    return <p className="muted">No control-flow nodes detected for this snippet.</p>;
  }

  return (
    <div className="ds-flow">
      {nodes.map((node, idx) => {
        const color = NODE_COLORS[node.type] || '#64748B';
        return (
          <React.Fragment key={node.id || idx}>
            <div className="ds-flow-node" style={{ borderColor: color }}>
              <span className="ds-flow-dot" style={{ backgroundColor: color }} />
              <span className="ds-flow-type">{node.type}</span>
              <span className="ds-flow-label">{node.label}</span>
            </div>
            {idx < nodes.length - 1 && <span className="ds-flow-arrow">→</span>}
          </React.Fragment>
        );
      })}
    </div>
  );
}
