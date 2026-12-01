/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Database,
  GitFork,
  BarChart3,
  Code2,
  Menu,
  X,
  Play,
} from 'lucide-react';
import {
  MapReduceConfig,
  computeDampingComparison,
  partitionIntoHdfsSplits,
  runFullMapReducePipeline,
} from './engine/pageRankEngine';
import { DATASET_PRESETS, DatasetPreset } from './data/presets';
import { HdfsDatasetView } from './components/HdfsDatasetView';
import { MapReducePipelineView } from './components/MapReducePipelineView';
import { RankingsAnalyticsView } from './components/RankingsAnalyticsView';
import { HadoopCodeView } from './components/HadoopCodeView';

type WorkspaceTab = 'hdfs' | 'pipeline' | 'analytics' | 'code';

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof Database }[] = [
  { id: 'hdfs', label: 'Graph & HDFS', icon: Database },
  { id: 'pipeline', label: 'MapReduce Pipeline', icon: GitFork },
  { id: 'analytics', label: 'Rankings & Analytics', icon: BarChart3 },
  { id: 'code', label: 'Hadoop & Code', icon: Code2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('analytics');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activePresetId, setActivePresetId] = useState<string>(DATASET_PRESETS[0].id);
  const [rawInput, setRawInput] = useState<string>(DATASET_PRESETS[0].content);
  const [formatMode, setFormatMode] = useState<'auto' | 'adjacency' | 'edgelist'>('auto');

  const [config, setConfig] = useState<MapReduceConfig>({
    damping: 0.85,
    maxIterations: 20,
    epsilon: 0.0001,
    numMappers: 2,
    numReducers: 2,
    redistributeDangling: true,
  });

  const pipeline = useMemo(
    () => runFullMapReducePipeline(rawInput, config, formatMode),
    [rawInput, config, formatMode]
  );

  const dampingComparison = useMemo(
    () => computeDampingComparison(rawInput, config),
    [rawInput, config]
  );

  const initialSplits = useMemo(
    () =>
      partitionIntoHdfsSplits(
        pipeline.graph.nodes,
        pipeline.initialRanks,
        pipeline.graph.adjacency,
        config.numMappers,
        0
      ),
    [pipeline.graph.nodes, pipeline.initialRanks, pipeline.graph.adjacency, config.numMappers]
  );

  const [selectedIteration, setSelectedIteration] = useState<number>(
    Math.max(1, pipeline.iterations.length)
  );
  const [isPlaying, setIsPlaying] = useState(false);

  // Keep selectedIteration within bounds when dataset or config changes
  useEffect(() => {
    setSelectedIteration((prev) => {
      if (pipeline.iterations.length === 0) return 1;
      if (prev > pipeline.iterations.length) return pipeline.iterations.length;
      return Math.max(1, prev);
    });
  }, [pipeline.iterations.length]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const total = pipeline.iterations.length;
    if (total <= 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setSelectedIteration((prev) => {
        if (prev >= total) {
          setIsPlaying(false);
          return total;
        }
        return prev + 1;
      });
    }, 650);

    return () => window.clearInterval(timer);
  }, [isPlaying, pipeline.iterations.length]);

  const handleSelectPreset = (preset: DatasetPreset) => {
    setActivePresetId(preset.id);
    setRawInput(preset.content);
    setFormatMode(preset.format);
    setIsPlaying(false);
    setSelectedIteration(1);
  };

  const handleRawInputChange = (val: string) => {
    setActivePresetId('custom');
    setRawInput(val);
    setIsPlaying(false);
  };

  const handleRunMapReduce = () => {
    setIsPlaying(false);
    setSelectedIteration(Math.max(1, pipeline.iterations.length));
    if (activeTab === 'hdfs' || activeTab === 'code') {
      setActiveTab('pipeline');
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation (248px desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[248px] shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              PageRank MapReduce
            </span>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 text-slate-500 hover:text-slate-900 lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quiet Dataset Summary in Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
          <div className="font-semibold text-slate-800">Active Graph State</div>
          <div className="tabular-nums">
            {pipeline.graph.nodes.length} pages · {pipeline.graph.edgeCount} links
          </div>
          <div className="tabular-nums">
            d = {config.damping.toFixed(2)} · {pipeline.iterations.length} iterations
          </div>
          <div className="text-slate-500 tabular-nums">
            Top Page:{' '}
            <span className="font-mono font-semibold text-slate-800">
              {pipeline.finalRanking[0]?.pageId ?? '-'}
            </span>{' '}
            ({(pipeline.finalRanking[0]?.score ?? 0).toFixed(4)})
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Single Primary Action on Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-5 lg:px-8 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap">Web Graph Analytics</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleRunMapReduce}
              disabled={pipeline.graph.nodes.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Run MapReduce
            </button>
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'hdfs' && (
            <HdfsDatasetView
              rawInput={rawInput}
              onRawInputChange={handleRawInputChange}
              formatMode={formatMode}
              onFormatModeChange={setFormatMode}
              activePresetId={activePresetId}
              onSelectPreset={handleSelectPreset}
              graph={pipeline.graph}
              initialSplits={initialSplits}
              initialRanks={pipeline.initialRanks}
              numMappers={config.numMappers}
              onNumMappersChange={(n) => setConfig({ ...config, numMappers: n })}
              onRunPipeline={() => {
                setSelectedIteration(Math.max(1, pipeline.iterations.length));
                setActiveTab('pipeline');
              }}
            />
          )}

          {activeTab === 'pipeline' && (
            <MapReducePipelineView
              pipeline={pipeline}
              config={config}
              onConfigChange={setConfig}
              selectedIteration={selectedIteration}
              onSelectIteration={(iter) => {
                setIsPlaying(false);
                setSelectedIteration(iter);
              }}
              isPlaying={isPlaying}
              onTogglePlay={() => {
                if (!isPlaying && selectedIteration >= pipeline.iterations.length) {
                  setSelectedIteration(1);
                }
                setIsPlaying((p) => !p);
              }}
              onStepForward={() => {
                setIsPlaying(false);
                setSelectedIteration((prev) =>
                  Math.min(pipeline.iterations.length, prev + 1)
                );
              }}
              onResetIteration={() => {
                setIsPlaying(false);
                setSelectedIteration(1);
              }}
            />
          )}

          {activeTab === 'analytics' && (
            <RankingsAnalyticsView
              pipeline={pipeline}
              selectedIteration={selectedIteration}
              dampingComparison={dampingComparison}
            />
          )}

          {activeTab === 'code' && <HadoopCodeView />}
        </main>
      </div>
    </div>
  );
}
