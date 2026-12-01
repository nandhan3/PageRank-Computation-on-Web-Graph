import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import {
  PipelineRunResult,
  DampingComparisonRow,
} from '../engine/pageRankEngine';

interface RankingsAnalyticsViewProps {
  pipeline: PipelineRunResult;
  selectedIteration: number;
  dampingComparison: DampingComparisonRow[];
}

interface NodePosition {
  id: string;
  x: number;
  y: number;
}

const CHART_COLORS = [
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#dc2626',
  '#4f46e5',
  '#059669',
  '#9333ea',
  '#475569',
];

function computeGraphLayout(
  nodes: string[],
  adjacency: Record<string, string[]>,
  width: number,
  height: number
): Record<string, NodePosition> {
  const n = nodes.length;
  const positions: Record<string, NodePosition> = {};
  if (n === 0) return positions;

  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.36;

  // Initial circular placement
  nodes.forEach((id, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    positions[id] = {
      id,
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    };
  });

  if (n <= 6) {
    return positions;
  }

  // Deterministic force-directed refinement for larger graphs
  const idealDist = Math.max(70, Math.sqrt((width * height) / n) * 0.68);
  for (let step = 0; step < 90; step++) {
    const disp: Record<string, { dx: number; dy: number }> = {};
    for (const id of nodes) disp[id] = { dx: 0, dy: 0 };

    // Repulsion
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const u = nodes[i];
        const v = nodes[j];
        const dx = positions[u].x - positions[v].x;
        const dy = positions[u].y - positions[v].y;
        const dist = Math.max(12, Math.hypot(dx, dy));
        const force = (idealDist * idealDist) / dist;
        const fx = (dx / dist) * force * 0.08;
        const fy = (dy / dist) * force * 0.08;
        disp[u].dx += fx;
        disp[u].dy += fy;
        disp[v].dx -= fx;
        disp[v].dy -= fy;
      }
    }

    // Attraction along edges
    for (const src of nodes) {
      for (const dst of adjacency[src] ?? []) {
        const dx = positions[dst].x - positions[src].x;
        const dy = positions[dst].y - positions[src].y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const force = (dist * dist) / idealDist;
        const fx = (dx / dist) * force * 0.05;
        const fy = (dy / dist) * force * 0.05;
        disp[src].dx += fx;
        disp[src].dy += fy;
        disp[dst].dx -= fx;
        disp[dst].dy -= fy;
      }
    }

    // Center gravity + clamp
    const cooling = 1 - step / 95;
    for (const id of nodes) {
      const gx = (cx - positions[id].x) * 0.03;
      const gy = (cy - positions[id].y) * 0.03;
      positions[id].x = Math.max(
        54,
        Math.min(width - 54, positions[id].x + (disp[id].dx + gx) * cooling)
      );
      positions[id].y = Math.max(
        48,
        Math.min(height - 48, positions[id].y + (disp[id].dy + gy) * cooling)
      );
    }
  }

  return positions;
}

export const RankingsAnalyticsView: React.FC<RankingsAnalyticsViewProps> = ({
  pipeline,
  selectedIteration,
  dampingComparison,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [chartMode, setChartMode] = useState<'trajectories' | 'delta'>('trajectories');

  const { graph, iterations, finalRanking } = pipeline;
  const totalIters = iterations.length;
  const activeIterIdx = Math.max(0, Math.min(selectedIteration - 1, totalIters - 1));
  const activeIter = iterations[activeIterIdx];
  const activeRanks = activeIter?.ranks ?? pipeline.initialRanks;

  const focusedNode =
    selectedNodeId && graph.nodes.includes(selectedNodeId)
      ? selectedNodeId
      : finalRanking[0]?.pageId ?? null;

  const svgWidth = 720;
  const svgHeight = 420;

  const nodePositions = useMemo(
    () => computeGraphLayout(graph.nodes, graph.adjacency, svgWidth, svgHeight),
    [graph.nodes, graph.adjacency]
  );

  const maxRankInIter = useMemo(() => {
    const vals = Object.values(activeRanks);
    return vals.length > 0 ? Math.max(...vals) : 1;
  }, [activeRanks]);

  const minRankInIter = useMemo(() => {
    const vals = Object.values(activeRanks);
    return vals.length > 0 ? Math.min(...vals) : 0;
  }, [activeRanks]);

  const getNodeRadius = (id: string) => {
    const score = activeRanks[id] ?? 0;
    const span = Math.max(0.0001, maxRankInIter - minRankInIter);
    const norm = (score - minRankInIter) / span;
    const baseMin = graph.nodes.length > 14 ? 14 : 18;
    const baseMax = graph.nodes.length > 14 ? 28 : 34;
    return baseMin + norm * (baseMax - baseMin);
  };

  const filteredRows = finalRanking.filter((row) =>
    row.pageId.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const handleDownloadCsv = () => {
    const header = 'rank,page_id,pagerank_score,share_percent,in_degree,out_degree,last_delta\n';
    const body = finalRanking
      .map(
        (r) =>
          `${r.rankPosition},"${r.pageId}",${r.score.toFixed(10)},${r.sharePercent.toFixed(
            4
          )},${r.inDegree},${r.outDegree},${r.lastDelta.toFixed(10)}`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pagerank_ranked_output.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadHdfsPart = () => {
    const content = finalRanking
      .map((r) => `${r.pageId}\t${r.score.toFixed(10)}`)
      .join('\n');
    const blob = new Blob([content + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'part-r-00000';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Top 8 pages for trajectory lines
  const trackedNodes = finalRanking.slice(0, 8).map((r) => r.pageId);

  return (
    <div className="space-y-8">
      {/* Row 1: Interactive Directed Web Graph + Convergence Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Directed Web Graph Topology */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Web Graph Topology & Authority Weights
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Node area reflects PageRank at Iteration {activeIter?.iteration ?? 0}. Select any node to trace links.
              </p>
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              {graph.nodes.length} nodes · {graph.edgeCount} edges
            </div>
          </div>

          <div className="relative flex-1 bg-slate-50/50 p-3 flex items-center justify-center">
            {graph.nodes.length === 0 ? (
              <div className="text-xs text-slate-500 py-16">No nodes in graph</div>
            ) : (
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-auto max-h-[420px]"
                role="img"
                aria-label="Directed web graph visualization"
              >
                <defs>
                  <marker
                    id="arrow-default"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#94a3b8" />
                  </marker>
                  <marker
                    id="arrow-out"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#2563eb" />
                  </marker>
                  <marker
                    id="arrow-in"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#059669" />
                  </marker>
                </defs>

                {/* Directed Edges */}
                {graph.nodes.map((src) =>
                  (graph.adjacency[src] ?? []).map((dst) => {
                    const p1 = nodePositions[src];
                    const p2 = nodePositions[dst];
                    if (!p1 || !p2) return null;

                    const dx = p2.x - p1.x;
                    const dy = p2.y - p1.y;
                    const dist = Math.max(1, Math.hypot(dx, dy));
                    const ux = dx / dist;
                    const uy = dy / dist;

                    const r1 = getNodeRadius(src);
                    const r2 = getNodeRadius(dst);

                    const isOutgoing = focusedNode === src;
                    const isIncoming = focusedNode === dst;
                    const isBidirectional = (graph.adjacency[dst] ?? []).includes(src);

                    // Offset curve normal if bidirectional or gentle arc
                    const nx = -uy;
                    const ny = ux;
                    const curveOffset = isBidirectional ? 22 : 10;
                    const mx = (p1.x + p2.x) / 2 + nx * curveOffset;
                    const my = (p1.y + p2.y) / 2 + ny * curveOffset;

                    const startX = p1.x + ux * (r1 + 2);
                    const startY = p1.y + uy * (r1 + 2);
                    const endX = p2.x - ux * (r2 + 5);
                    const endY = p2.y - uy * (r2 + 5);

                    const strokeColor = isIncoming
                      ? '#059669'
                      : isOutgoing
                      ? '#2563eb'
                      : '#cbd5e1';
                    const strokeOpacity =
                      !focusedNode || isIncoming || isOutgoing ? 0.9 : 0.35;
                    const markerId = isIncoming
                      ? 'url(#arrow-in)'
                      : isOutgoing
                      ? 'url(#arrow-out)'
                      : 'url(#arrow-default)';

                    return (
                      <path
                        key={`${src}->${dst}`}
                        d={`M ${startX} ${startY} Q ${mx} ${my} ${endX} ${endY}`}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isIncoming || isOutgoing ? 2 : 1.3}
                        strokeOpacity={strokeOpacity}
                        markerEnd={markerId}
                      />
                    );
                  })
                )}

                {/* Nodes */}
                {graph.nodes.map((id) => {
                  const pos = nodePositions[id];
                  if (!pos) return null;
                  const r = getNodeRadius(id);
                  const score = activeRanks[id] ?? 0;
                  const isSelected = focusedNode === id;
                  const isNeighbor =
                    focusedNode !== null &&
                    ((graph.adjacency[focusedNode] ?? []).includes(id) ||
                      (graph.inLinks[focusedNode] ?? []).includes(id));

                  return (
                    <g
                      key={id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => setSelectedNodeId(id)}
                      className="cursor-pointer"
                    >
                      <circle
                        r={r}
                        fill={isSelected ? '#1d4ed8' : isNeighbor ? '#eff6ff' : '#ffffff'}
                        stroke={isSelected ? '#1e3a8a' : isNeighbor ? '#2563eb' : '#64748b'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <text
                        textAnchor="middle"
                        dy="-1"
                        fontSize={graph.nodes.length > 14 ? '9.5' : '11'}
                        fontWeight="600"
                        fill={isSelected ? '#ffffff' : '#0f172a'}
                        className="select-none pointer-events-none"
                      >
                        {id.length > 10 ? id.slice(0, 9) + '…' : id}
                      </text>
                      <text
                        textAnchor="middle"
                        dy="11"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                        fill={isSelected ? '#dbeafe' : '#475569'}
                        className="select-none pointer-events-none tabular-nums"
                      >
                        {score.toFixed(3)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Focused Node Inspector Footer */}
          {focusedNode && (
            <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-slate-900">
                  Selected: <span className="font-mono">{focusedNode}</span>
                </span>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-700">
                  In-links ({graph.inLinks[focusedNode]?.length ?? 0}):{' '}
                  <span className="font-mono">
                    {graph.inLinks[focusedNode]?.length
                      ? graph.inLinks[focusedNode].join(', ')
                      : 'none'}
                  </span>
                </span>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-blue-700">
                  Out-links ({graph.adjacency[focusedNode]?.length ?? 0}):{' '}
                  <span className="font-mono">
                    {graph.adjacency[focusedNode]?.length
                      ? graph.adjacency[focusedNode].join(', ')
                      : 'none (dangling)'}
                  </span>
                </span>
              </div>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                PR = {(activeRanks[focusedNode] ?? 0).toFixed(6)}
              </span>
            </div>
          )}
        </section>

        {/* Convergence Trajectory Chart */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Iterative Convergence Analysis
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {pipeline.convergedAtIteration !== null
                  ? `Converged at Iteration ${pipeline.convergedAtIteration} (L1 Δ < ${pipeline.config.epsilon})`
                  : `Completed ${iterations.length} iterations`}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setChartMode('trajectories')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartMode === 'trajectories'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Scores
              </button>
              <button
                type="button"
                onClick={() => setChartMode('delta')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartMode === 'delta'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                L1 Delta
              </button>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between">
            {iterations.length === 0 ? (
              <div className="text-xs text-slate-500 py-16 text-center">
                No iterations executed yet
              </div>
            ) : (
              <ConvergenceChart
                pipeline={pipeline}
                chartMode={chartMode}
                trackedNodes={trackedNodes}
              />
            )}

            {chartMode === 'trajectories' && trackedNodes.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {trackedNodes.map((node, idx) => (
                  <button
                    key={node}
                    type="button"
                    onClick={() => setSelectedNodeId(node)}
                    className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-950 font-mono"
                  >
                    <span
                      className="w-2.5 h-0.5 inline-block"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    {node}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Final Ranked Leaderboard Table (FR09 & FR10) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Final Ranked Web Pages (Descending Order)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sorted output equivalent to Hadoop RankSortJob (d = {pipeline.config.damping} ·{' '}
              {iterations.length} iterations)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter page ID..."
                aria-label="Filter ranked pages"
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadHdfsPart}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export part-r-00000
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-5">Rank</th>
                <th className="py-2.5 px-4">Web Page</th>
                <th className="py-2.5 px-4 text-right">PageRank Score</th>
                <th className="py-2.5 px-4 text-right">Share %</th>
                <th className="py-2.5 px-4">Relative Weight</th>
                <th className="py-2.5 px-4 text-right">In-Links</th>
                <th className="py-2.5 px-4 text-right">Out-Links</th>
                <th className="py-2.5 px-5 text-right">Final Δ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No matching web pages found.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const maxScore = finalRanking[0]?.score || 1;
                  const barWidth = Math.max(2, (row.score / maxScore) * 100);
                  const isFocused = focusedNode === row.pageId;
                  return (
                    <tr
                      key={row.pageId}
                      onClick={() => setSelectedNodeId(row.pageId)}
                      className={`cursor-pointer transition-colors ${
                        isFocused ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-5 font-mono text-slate-500 tabular-nums">
                        #{row.rankPosition}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                        {row.pageId}
                        {row.isDangling && (
                          <span className="ml-2 text-[11px] font-sans font-normal text-amber-700">
                            (dangling)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-blue-700 tabular-nums">
                        {row.score.toFixed(6)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {row.sharePercent.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 w-44">
                        <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-sm"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {row.inDegree}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {row.outDegree}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono text-slate-500 tabular-nums">
                        {row.lastDelta.toFixed(6)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Row 3: Damping Factor Sensitivity Matrix (PRD §14) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Damping Factor Sensitivity Comparison
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Compares convergence speed and top-page score distribution across damping factors d ∈ &#123;0.50, 0.70, 0.85, 0.95&#125;.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-5">Damping Factor (d)</th>
                <th className="py-2.5 px-4 text-right">Iterations to Converge</th>
                <th className="py-2.5 px-4">Top Ranked Page</th>
                {finalRanking.slice(0, 4).map((r) => (
                  <th key={r.pageId} className="py-2.5 px-4 text-right font-mono">
                    {r.pageId}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {dampingComparison.map((row) => (
                <tr key={row.damping} className="hover:bg-slate-50">
                  <td className="py-2.5 px-5 font-mono font-semibold text-slate-900 tabular-nums">
                    d = {row.damping.toFixed(2)}
                    {Math.abs(row.damping - 0.85) < 0.001 && (
                      <span className="ml-2 font-sans font-normal text-[11px] text-blue-700">
                        (Standard)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                    {row.iterationsToConverge}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-900">
                    {row.topPage} ({row.topScore.toFixed(4)})
                  </td>
                  {finalRanking.slice(0, 4).map((r) => (
                    <td
                      key={r.pageId}
                      className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums"
                    >
                      {(row.scores[r.pageId] ?? 0).toFixed(4)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

const ConvergenceChart: React.FC<{
  pipeline: PipelineRunResult;
  chartMode: 'trajectories' | 'delta';
  trackedNodes: string[];
}> = ({ pipeline, chartMode, trackedNodes }) => {
  const width = 460;
  const height = 270;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const totalIters = pipeline.iterations.length;
  const xAt = (iterIdx: number) => {
    if (totalIters <= 0) return padL;
    return padL + (iterIdx / Math.max(1, totalIters)) * plotW;
  };

  if (chartMode === 'delta') {
    const deltas = pipeline.iterations.map((it) => it.totalDelta);
    const maxDelta = Math.max(0.01, ...deltas);
    const yAt = (val: number) => padT + plotH - (val / maxDelta) * plotH;

    const pathD = deltas
      .map((val, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(idx + 1)} ${yAt(val)}`)
      .join(' ');

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + plotH * (1 - t);
          const label = (maxDelta * t).toFixed(3);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                fill="#64748b"
              >
                {label}
              </text>
            </g>
          );
        })}

        <path d={pathD} fill="none" stroke="#2563eb" strokeWidth="2.2" />
        {deltas.map((val, idx) => (
          <circle
            key={idx}
            cx={xAt(idx + 1)}
            cy={yAt(val)}
            r="3"
            fill="#2563eb"
          />
        ))}

        <text
          x={padL}
          y={height - 6}
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fill="#64748b"
        >
          Iter 1
        </text>
        <text
          x={width - padR}
          y={height - 6}
          textAnchor="end"
          fontSize="9.5"
          fontFamily="JetBrains Mono, monospace"
          fill="#64748b"
        >
          Iter {totalIters}
        </text>
      </svg>
    );
  }

  // Score trajectories from Iter 0 to Iter K
  const allVals: number[] = [];
  for (const node of trackedNodes) {
    allVals.push(pipeline.initialRanks[node] ?? 0);
    for (const it of pipeline.iterations) {
      allVals.push(it.ranks[node] ?? 0);
    }
  }
  const maxVal = Math.max(0.05, ...allVals) * 1.08;
  const yAt = (val: number) => padT + plotH - (val / maxVal) * plotH;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + plotH * (1 - t);
        const label = (maxVal * t).toFixed(2);
        return (
          <g key={t}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fill="#64748b"
            >
              {label}
            </text>
          </g>
        );
      })}

      {trackedNodes.map((node, idx) => {
        const color = CHART_COLORS[idx % CHART_COLORS.length];
        const series = [
          pipeline.initialRanks[node] ?? 0,
          ...pipeline.iterations.map((it) => it.ranks[node] ?? 0),
        ];
        const pathD = series
          .map((val, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(val)}`)
          .join(' ');
        return (
          <path
            key={node}
            d={pathD}
            fill="none"
            stroke={color}
            strokeWidth="2"
          />
        );
      })}

      <text
        x={padL}
        y={height - 6}
        fontSize="9.5"
        fontFamily="JetBrains Mono, monospace"
        fill="#64748b"
      >
        Iter 0
      </text>
      <text
        x={width - padR}
        y={height - 6}
        textAnchor="end"
        fontSize="9.5"
        fontFamily="JetBrains Mono, monospace"
        fill="#64748b"
      >
        Iter {totalIters}
      </text>
    </svg>
  );
};
