import React, { useRef } from 'react';
import { Upload, FileText, ArrowRightLeft, HardDrive, AlertTriangle } from 'lucide-react';
import {
  ParsedWebGraph,
  HdfsSplit,
  formatGraphAsAdjacencyText,
} from '../engine/pageRankEngine';
import { DATASET_PRESETS, DatasetPreset } from '../data/presets';

interface HdfsDatasetViewProps {
  rawInput: string;
  onRawInputChange: (val: string) => void;
  formatMode: 'auto' | 'adjacency' | 'edgelist';
  onFormatModeChange: (mode: 'auto' | 'adjacency' | 'edgelist') => void;
  activePresetId: string;
  onSelectPreset: (preset: DatasetPreset) => void;
  graph: ParsedWebGraph;
  initialSplits: HdfsSplit[];
  initialRanks: Record<string, number>;
  numMappers: number;
  onNumMappersChange: (n: number) => void;
  onRunPipeline: () => void;
}

export const HdfsDatasetView: React.FC<HdfsDatasetViewProps> = ({
  rawInput,
  onRawInputChange,
  formatMode,
  onFormatModeChange,
  activePresetId,
  onSelectPreset,
  graph,
  initialSplits,
  initialRanks,
  numMappers,
  onNumMappersChange,
  onRunPipeline,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result;
      if (typeof text === 'string') {
        onRawInputChange(text);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleNormalizeToAdjacency = () => {
    const normalized = formatGraphAsAdjacencyText(graph);
    onRawInputChange(normalized);
    onFormatModeChange('adjacency');
  };

  const initScore = graph.nodes.length > 0 ? 1 / graph.nodes.length : 0;

  return (
    <div className="space-y-8">
      {/* Top Dataset & Graph Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Web Pages (N)</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {graph.nodes.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Initial PR = {initScore.toFixed(4)} per node
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Directed Hyperlinks</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {graph.edgeCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Avg out-degree{' '}
            {graph.nodes.length > 0
              ? (graph.edgeCount / graph.nodes.length).toFixed(2)
              : '0.00'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">Dangling Sink Nodes</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {graph.danglingNodes.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {graph.danglingNodes.length > 0
              ? graph.danglingNodes.join(', ')
              : 'Zero outgoing dead-ends'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500">HDFS Input Splits</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {initialSplits.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Detected format: {graph.detectedFormat === 'edgelist' ? 'SNAP Edge List' : 'Adjacency List'}
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace: Left = Dataset Loader & Editor, Right = HDFS Storage Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Dataset Presets + Input Editor */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                01. Web Graph Input Dataset
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Load a sample topology, upload a SNAP edge list, or edit links directly.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.tsv,.csv,.edges"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload File
              </button>
              <button
                type="button"
                onClick={handleNormalizeToAdjacency}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Normalize Format
              </button>
            </div>
          </div>

          {/* Preset Selector */}
          <div className="p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
            <div className="text-xs font-medium text-slate-600">Select Benchmark Dataset</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DATASET_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className={`text-left p-3 rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-white border-blue-600 ring-1 ring-blue-600'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {preset.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format Toggle + Textarea */}
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                {(['auto', 'adjacency', 'edgelist'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onFormatModeChange(mode)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      formatMode === mode
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'auto'
                      ? 'Auto-Detect'
                      : mode === 'adjacency'
                      ? 'Adjacency List'
                      : 'SNAP Edge List'}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500">
                Syntax: <code className="font-mono text-slate-700">Page  Target1,Target2</code>
              </span>
            </div>

            <textarea
              value={rawInput}
              onChange={(e) => onRawInputChange(e.target.value)}
              rows={13}
              spellCheck={false}
              aria-label="Web graph input editor"
              className="w-full font-mono text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-md p-3.5 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 resize-y"
              placeholder={'A\tB,C\nB\tC\nC\tA\nD\tC,A'}
            />

            {graph.warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800 space-y-1">
                <div className="font-medium flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Parser Notices ({graph.warnings.length})
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {graph.warnings.slice(0, 4).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-1 flex items-center justify-between gap-4">
              <div className="text-xs text-slate-500">
                Ready for HDFS ingestion · {graph.nodes.length} records
              </div>
              <button
                type="button"
                onClick={onRunPipeline}
                disabled={graph.nodes.length === 0}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Ingest & Execute MapReduce
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: HDFS Storage & Block Partitioning Inspector */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                02. HDFS Storage & Input Splits (iter_0)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Initialized records partitioned across HDFS blocks before Map execution.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="hdfs-mappers" className="text-xs font-medium text-slate-600">
                HDFS Splits:
              </label>
              <select
                id="hdfs-mappers"
                value={numMappers}
                onChange={(e) => onNumMappersChange(Number(e.target.value))}
                className="text-xs font-mono bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value={1}>1 Split</option>
                <option value={2}>2 Splits</option>
                <option value={3}>3 Splits</option>
                <option value={4}>4 Splits</option>
              </select>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* HDFS Path Header */}
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-900 text-slate-100 rounded-md font-mono text-xs">
              <span className="flex items-center gap-2 truncate">
                <HardDrive className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                hdfs://namenode:9000/user/hadoop/pagerank/work/iter_0
              </span>
              <span className="text-slate-400 shrink-0 ml-2">
                {graph.nodes.length} lines
              </span>
            </div>

            {graph.nodes.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-md">
                <FileText className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-700">No graph records parsed</div>
                <div className="text-xs text-slate-500 mt-1">
                  Enter web page adjacency lines on the left to populate HDFS blocks.
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                {initialSplits.map((split) => (
                  <div
                    key={split.splitId}
                    className="border border-slate-200 rounded-md overflow-hidden"
                  >
                    <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-slate-800">
                        {split.splitId} · {split.mapperId}
                      </span>
                      <span className="font-mono text-slate-500 truncate ml-2">
                        {split.blockPath}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {split.records.map((rec) => (
                        <div
                          key={rec.pageId}
                          className="px-3.5 py-2 flex items-center justify-between gap-4 font-mono text-xs hover:bg-slate-50/70"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-semibold text-slate-900 min-w-[68px] truncate">
                              {rec.pageId}
                            </span>
                            <span className="text-blue-700 tabular-nums">
                              {(initialRanks[rec.pageId] ?? 0).toFixed(6)}
                            </span>
                          </div>
                          <div className="text-slate-600 truncate">
                            {rec.outLinks.length > 0 ? rec.outLinks.join(',') : '(dangling)'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Adjacency Matrix / Link Summary */}
            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Format: &lt;PageID&gt; \t &lt;InitialPR&gt; \t &lt;OutLinks&gt;</span>
              <span className="tabular-nums">
                Sum(PR_0) ={' '}
                {Object.values(initialRanks)
                  .reduce((a, b) => a + b, 0)
                  .toFixed(4)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
