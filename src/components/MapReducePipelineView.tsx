import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  MapReduceConfig,
  PipelineRunResult,
  ReduceComputation,
} from '../engine/pageRankEngine';

interface MapReducePipelineViewProps {
  pipeline: PipelineRunResult;
  config: MapReduceConfig;
  onConfigChange: (next: MapReduceConfig) => void;
  selectedIteration: number;
  onSelectIteration: (iter: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onResetIteration: () => void;
}

export const MapReducePipelineView: React.FC<MapReducePipelineViewProps> = ({
  pipeline,
  config,
  onConfigChange,
  selectedIteration,
  onSelectIteration,
  isPlaying,
  onTogglePlay,
  onStepForward,
  onResetIteration,
}) => {
  const [activePhase, setActivePhase] = useState<'all' | 'map' | 'shuffle' | 'reduce'>('all');
  const [pageFilter, setPageFilter] = useState<string>('ALL');
  const [selectedReduceRow, setSelectedReduceRow] = useState<ReduceComputation | null>(null);

  const totalIters = pipeline.iterations.length;
  const clampedIter = Math.max(1, Math.min(selectedIteration, Math.max(1, totalIters)));
  const currentIterData = pipeline.iterations[clampedIter - 1];

  const activeReduceDetail =
    selectedReduceRow &&
    currentIterData?.reduceResults.find((r) => r.pageId === selectedReduceRow.pageId)
      ? currentIterData.reduceResults.find((r) => r.pageId === selectedReduceRow.pageId)!
      : currentIterData?.reduceResults[0] ?? null;

  const filteredMapEmissions =
    currentIterData?.mapEmissions.filter(
      (e) => pageFilter === 'ALL' || e.sourcePage === pageFilter || e.key === pageFilter
    ) ?? [];

  const filteredShuffleGroups =
    currentIterData?.shuffleGroups.filter(
      (g) => pageFilter === 'ALL' || g.key === pageFilter
    ) ?? [];

  const filteredReduceResults =
    currentIterData?.reduceResults.filter(
      (r) => pageFilter === 'ALL' || r.pageId === pageFilter
    ) ?? [];

  return (
    <div className="space-y-6">
      {/* Parameter Controls & Iteration Playback Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              MapReduce Job Configuration & Iteration Stepper
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect exact (Key, Value) records emitted in Map, grouped in Shuffle & Sort, and evaluated in Reduce.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResetIteration}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={onStepForward}
              disabled={clampedIter >= totalIters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Step +1
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause Playback' : 'Play Iterations'}
            </button>
          </div>
        </div>

        {/* Hyperparameters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div>
            <label
              htmlFor="damping-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Damping Factor (d)
            </label>
            <input
              id="damping-input"
              type="number"
              min={0.1}
              max={0.99}
              step={0.05}
              value={config.damping}
              onChange={(e) =>
                onConfigChange({
                  ...config,
                  damping: Math.min(0.99, Math.max(0.1, Number(e.target.value) || 0.85)),
                })
              }
              className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900 tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="max-iter-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Max Iterations
            </label>
            <input
              id="max-iter-input"
              type="number"
              min={1}
              max={60}
              value={config.maxIterations}
              onChange={(e) =>
                onConfigChange({
                  ...config,
                  maxIterations: Math.min(60, Math.max(1, Number(e.target.value) || 15)),
                })
              }
              className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900 tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="epsilon-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Convergence (ε)
            </label>
            <select
              id="epsilon-input"
              value={config.epsilon}
              onChange={(e) =>
                onConfigChange({ ...config, epsilon: Number(e.target.value) })
              }
              className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900 tabular-nums"
            >
              <option value={0.01}>0.01</option>
              <option value={0.001}>0.001</option>
              <option value={0.0001}>0.0001</option>
              <option value={0.00001}>0.00001</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="mappers-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Map Tasks
            </label>
            <select
              id="mappers-input"
              value={config.numMappers}
              onChange={(e) =>
                onConfigChange({ ...config, numMappers: Number(e.target.value) })
              }
              className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900 tabular-nums"
            >
              <option value={1}>1 Mapper</option>
              <option value={2}>2 Mappers</option>
              <option value={3}>3 Mappers</option>
              <option value={4}>4 Mappers</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="reducers-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Reduce Tasks
            </label>
            <select
              id="reducers-input"
              value={config.numReducers}
              onChange={(e) =>
                onConfigChange({ ...config, numReducers: Number(e.target.value) })
              }
              className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-900 tabular-nums"
            >
              <option value={1}>1 Reducer</option>
              <option value={2}>2 Reducers</option>
              <option value={3}>3 Reducers</option>
              <option value={4}>4 Reducers</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="dangling-toggle"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Dangling Mass
            </label>
            <button
              id="dangling-toggle"
              type="button"
              onClick={() =>
                onConfigChange({
                  ...config,
                  redistributeDangling: !config.redistributeDangling,
                })
              }
              className={`w-full text-xs font-medium px-2.5 py-1.5 rounded-md border transition-colors whitespace-nowrap ${
                config.redistributeDangling
                  ? 'bg-blue-50 border-blue-300 text-blue-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {config.redistributeDangling ? 'Redistributed' : 'Ignored'}
            </button>
          </div>
        </div>

        {/* Iteration Scrubber */}
        {totalIters > 0 && currentIterData && (
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous iteration"
                onClick={() => onSelectIteration(Math.max(1, clampedIter - 1))}
                disabled={clampedIter <= 1}
                className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="text-xs font-medium text-slate-800 tabular-nums min-w-[130px] text-center">
                Iteration {clampedIter} of {totalIters}
              </div>
              <button
                type="button"
                aria-label="Next iteration"
                onClick={() => onSelectIteration(Math.min(totalIters, clampedIter + 1))}
                disabled={clampedIter >= totalIters}
                className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-w-[200px] max-w-md">
              <input
                type="range"
                min={1}
                max={totalIters}
                value={clampedIter}
                onChange={(e) => onSelectIteration(Number(e.target.value))}
                aria-label="Iteration slider"
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
              <span>L1 Delta: {currentIterData.totalDelta.toFixed(6)}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  currentIterData.converged
                    ? 'text-emerald-700 font-medium'
                    : 'text-amber-700 font-medium'
                }
              >
                {currentIterData.converged ? 'Converged' : 'Iterating'}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'all', label: 'All 3 Phases' },
              { id: 'map', label: '1. Map' },
              { id: 'shuffle', label: '2. Shuffle & Sort' },
              { id: 'reduce', label: '3. Reduce' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePhase(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activePhase === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="node-trace-filter" className="text-xs font-medium text-slate-600">
            Trace Page:
          </label>
          <select
            id="node-trace-filter"
            value={pageFilter}
            onChange={(e) => setPageFilter(e.target.value)}
            className="text-xs font-mono bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-800"
          >
            <option value="ALL">All Pages ({pipeline.graph.nodes.length})</option>
            {pipeline.graph.nodes.map((node) => (
              <option key={node} value={node}>
                {node}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3-Stage MapReduce Execution Columns */}
      {currentIterData && (
        <div
          className={`grid grid-cols-1 gap-5 ${
            activePhase === 'all' ? 'lg:grid-cols-3' : 'lg:grid-cols-1'
          }`}
        >
          {/* Stage 1: MAP PHASE */}
          {(activePhase === 'all' || activePhase === 'map') && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">1. Map Phase Emissions</h3>
                  <div className="text-[11px] text-slate-500">
                    Input iter_{clampedIter - 1} · {filteredMapEmissions.length} (K, V) pairs
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {filteredMapEmissions.map((em, idx) => (
                  <div
                    key={`${em.mapperId}-${em.sourcePage}-${em.key}-${idx}`}
                    className="px-4 py-2.5 text-xs font-mono flex items-center justify-between gap-2 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400">
                        {em.mapperId} · from {em.sourcePage}
                      </div>
                      <div className="text-slate-900 truncate">
                        ({em.key},{' '}
                        <span
                          className={
                            em.recordType === 'LINKS'
                              ? 'text-slate-600'
                              : em.recordType === 'DANGLING'
                              ? 'text-amber-700'
                              : 'text-blue-700'
                          }
                        >
                          {em.value}
                        </span>
                        )
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {em.recordType === 'LINKS'
                        ? 'Topology'
                        : em.recordType === 'DANGLING'
                        ? 'Dangling'
                        : 'Share'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Stage 2: SHUFFLE & SORT PHASE */}
          {(activePhase === 'all' || activePhase === 'shuffle') && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    2. Shuffle & Sort Groups
                  </h3>
                  <div className="text-[11px] text-slate-500">
                    Lexicographic key grouping · {filteredShuffleGroups.length} keys
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {filteredShuffleGroups.map((grp) => (
                  <div key={grp.key} className="px-4 py-3 text-xs space-y-1.5 hover:bg-slate-50">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">
                        Key: {grp.key}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {grp.reducerId}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 break-all bg-slate-50 border border-slate-200/80 rounded px-2.5 py-1.5">
                      [{grp.values.join(', ')}]
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Stage 3: REDUCE PHASE */}
          {(activePhase === 'all' || activePhase === 'reduce') && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    3. Reduce Phase Output (iter_{clampedIter})
                  </h3>
                  <div className="text-[11px] text-slate-500">
                    Click any page row to inspect exact PageRank formula math
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {filteredReduceResults.map((res) => {
                  const isSelected = activeReduceDetail?.pageId === res.pageId;
                  return (
                    <button
                      key={res.pageId}
                      type="button"
                      onClick={() => setSelectedReduceRow(res)}
                      className={`w-full text-left px-4 py-2.5 text-xs transition-colors flex items-center justify-between gap-3 ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900">
                          {res.pageId}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {res.reducerId} · {res.contributors.length} in-links · Δ{' '}
                          {res.delta.toFixed(6)}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="font-semibold text-blue-700">
                          {res.newRank.toFixed(6)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          was {res.previousRank.toFixed(6)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Mathematical Formula Verification Panel for Selected Node */}
      {activeReduceDetail && currentIterData && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Mathematical Formula Verification for Page &ldquo;{activeReduceDetail.pageId}&rdquo; (Iteration {clampedIter})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                PR(A) = (1 - d) / N + d × [ ∑ PR(T) / C(T){config.redistributeDangling ? ' + DanglingMass / N' : ''} ]
              </p>
            </div>
            <div className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
              PR({activeReduceDetail.pageId}) = {activeReduceDetail.newRank.toFixed(6)}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
              <div className="text-slate-500">1. Random Teleport Term</div>
              <div className="font-mono text-slate-900 tabular-nums">
                (1 - {currentIterData.damping}) / {currentIterData.totalNodes} ={' '}
                <span className="font-semibold">
                  {activeReduceDetail.teleportTerm.toFixed(6)}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
              <div className="text-slate-500">
                2. Sum of Incoming Shares ({activeReduceDetail.contributors.length} links)
              </div>
              <div className="font-mono text-slate-900 tabular-nums">
                {activeReduceDetail.contributors.length > 0
                  ? activeReduceDetail.contributors
                      .map(
                        (c) =>
                          `${c.source}(${c.sourceRank.toFixed(4)}/${c.outDegree})`
                      )
                      .join(' + ')
                  : '0.000000'}{' '}
                = <span className="font-semibold">{activeReduceDetail.sumContributions.toFixed(6)}</span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
              <div className="text-slate-500">3. Damped Total Update</div>
              <div className="font-mono text-slate-900 tabular-nums">
                {activeReduceDetail.teleportTerm.toFixed(5)} + {currentIterData.damping} × (
                {activeReduceDetail.sumContributions.toFixed(5)}
                {activeReduceDetail.danglingShare > 0
                  ? ` + ${activeReduceDetail.danglingShare.toFixed(5)}`
                  : ''}
                ) = <span className="font-semibold text-blue-700">{activeReduceDetail.newRank.toFixed(6)}</span>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
