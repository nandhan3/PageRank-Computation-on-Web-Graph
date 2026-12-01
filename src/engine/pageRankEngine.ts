export interface ParsedWebGraph {
  nodes: string[];
  adjacency: Record<string, string[]>;
  inLinks: Record<string, string[]>;
  danglingNodes: string[];
  edgeCount: number;
  detectedFormat: 'adjacency' | 'edgelist';
  warnings: string[];
}

export interface HdfsBlockRecord {
  pageId: string;
  rank: number;
  outLinks: string[];
  rawLine: string;
}

export interface HdfsSplit {
  splitId: string;
  mapperId: string;
  blockPath: string;
  records: HdfsBlockRecord[];
}

export interface MapEmission {
  mapperId: string;
  sourcePage: string;
  key: string;
  value: string;
  recordType: 'LINKS' | 'CONTRIBUTION' | 'DANGLING';
  numericValue?: number;
}

export interface ShuffleGroup {
  key: string;
  reducerId: string;
  values: string[];
  linksValue: string;
  contributions: { fromInfo: string; amount: number }[];
}

export interface ReduceComputation {
  reducerId: string;
  pageId: string;
  previousRank: number;
  teleportTerm: number;
  sumContributions: number;
  danglingShare: number;
  newRank: number;
  delta: number;
  outLinks: string[];
  contributors: { source: string; sourceRank: number; outDegree: number; share: number }[];
}

export interface MapReduceIterationResult {
  iteration: number;
  damping: number;
  totalNodes: number;
  danglingMass: number;
  totalDelta: number;
  converged: boolean;
  ranks: Record<string, number>;
  hdfsInputSplits: HdfsSplit[];
  mapEmissions: MapEmission[];
  shuffleGroups: ShuffleGroup[];
  reduceResults: ReduceComputation[];
  hdfsOutputLines: string[];
}

export interface MapReduceConfig {
  damping: number;
  maxIterations: number;
  epsilon: number;
  numMappers: number;
  numReducers: number;
  redistributeDangling: boolean;
}

export interface PipelineRunResult {
  graph: ParsedWebGraph;
  config: MapReduceConfig;
  initialRanks: Record<string, number>;
  iterations: MapReduceIterationResult[];
  finalRanking: RankedPageRow[];
  convergedAtIteration: number | null;
}

export interface RankedPageRow {
  rankPosition: number;
  pageId: string;
  score: number;
  sharePercent: number;
  inDegree: number;
  outDegree: number;
  lastDelta: number;
  isDangling: boolean;
}

export interface DampingComparisonRow {
  damping: number;
  iterationsToConverge: number;
  topPage: string;
  topScore: number;
  scores: Record<string, number>;
}

/**
 * Parses either Adjacency List ("A\tB,C" or "A  B,C") or SNAP Edge List ("A\tB" / "A B").
 */
export function parseWebGraphInput(
  rawText: string,
  forcedFormat: 'auto' | 'adjacency' | 'edgelist' = 'auto'
): ParsedWebGraph {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const warnings: string[] = [];

  let detectedFormat: 'adjacency' | 'edgelist' = 'adjacency';
  if (forcedFormat !== 'auto') {
    detectedFormat = forcedFormat;
  } else {
    const hasComma = lines.some((l) => l.includes(','));
    if (hasComma) {
      detectedFormat = 'adjacency';
    } else {
      // If every non-empty line has exactly 2 whitespace tokens and src repeats across lines, treat as edgelist
      const srcCounts = new Map<string, number>();
      let allTwoTokens = lines.length > 0;
      for (const l of lines) {
        const parts = l.split(/\s+/);
        if (parts.length !== 2) {
          allTwoTokens = false;
          break;
        }
        srcCounts.set(parts[0], (srcCounts.get(parts[0]) ?? 0) + 1);
      }
      const hasRepeatedSources = Array.from(srcCounts.values()).some((c) => c > 1);
      detectedFormat = allTwoTokens && hasRepeatedSources ? 'edgelist' : 'adjacency';
    }
  }

  const adjSet: Record<string, Set<string>> = {};
  const ensureNode = (id: string) => {
    if (!adjSet[id]) {
      adjSet[id] = new Set<string>();
    }
  };

  if (detectedFormat === 'edgelist') {
    for (let idx = 0; idx < lines.length; idx++) {
      const parts = lines[idx].split(/\s+/);
      if (parts.length < 2) {
        warnings.push(`Line ${idx + 1} skipped: expected "<source> <target>".`);
        continue;
      }
      const src = parts[0].trim();
      const dst = parts[1].trim();
      if (!src || !dst) continue;
      ensureNode(src);
      ensureNode(dst);
      if (src !== dst) {
        adjSet[src].add(dst);
      } else {
        warnings.push(`Self-loop ignored on node "${src}" (line ${idx + 1}).`);
      }
    }
  } else {
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const match = line.match(/^(\S+)(?:\s+(.*))?$/);
      if (!match) continue;
      const src = match[1].trim();
      const rest = (match[2] ?? '').trim();
      ensureNode(src);

      if (rest.length > 0) {
        const targets = rest
          .split(/[,\s]+/)
          .map((t) => t.trim())
          .filter((t) => t.length > 0);
        for (const dst of targets) {
          ensureNode(dst);
          if (src !== dst) {
            adjSet[src].add(dst);
          } else {
            warnings.push(`Self-loop ignored on node "${src}" (line ${idx + 1}).`);
          }
        }
      }
    }
  }

  const nodes = Object.keys(adjSet).sort((a, b) => a.localeCompare(b));
  const adjacency: Record<string, string[]> = {};
  const inLinks: Record<string, string[]> = {};
  for (const n of nodes) {
    adjacency[n] = Array.from(adjSet[n]).sort((a, b) => a.localeCompare(b));
    inLinks[n] = [];
  }

  let edgeCount = 0;
  for (const src of nodes) {
    for (const dst of adjacency[src]) {
      inLinks[dst].push(src);
      edgeCount++;
    }
  }

  const danglingNodes = nodes.filter((n) => adjacency[n].length === 0);

  return {
    nodes,
    adjacency,
    inLinks,
    danglingNodes,
    edgeCount,
    detectedFormat,
    warnings,
  };
}

export function formatGraphAsAdjacencyText(graph: ParsedWebGraph): string {
  return graph.nodes
    .map((n) => {
      const outs = graph.adjacency[n];
      return outs.length > 0 ? `${n}\t${outs.join(',')}` : `${n}\t`;
    })
    .join('\n');
}

function stableHashIndex(key: string, mod: number): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash % Math.max(1, mod);
}

export function partitionIntoHdfsSplits(
  nodes: string[],
  ranks: Record<string, number>,
  adjacency: Record<string, string[]>,
  numMappers: number,
  iterationIndex: number
): HdfsSplit[] {
  const actualMappers = Math.max(1, Math.min(numMappers, Math.max(1, nodes.length)));
  const splits: HdfsSplit[] = Array.from({ length: actualMappers }, (_, idx) => ({
    splitId: `blk_${String(idx + 1).padStart(5, '0')}`,
    mapperId: `Mapper-${idx}`,
    blockPath: `/user/hadoop/pagerank/work/iter_${iterationIndex}/part-r-${String(idx).padStart(5, '0')}`,
    records: [],
  }));

  nodes.forEach((node, idx) => {
    const splitIdx = idx % actualMappers;
    const rank = ranks[node] ?? 0;
    const outLinks = adjacency[node] ?? [];
    const rawLine = `${node}\t${rank.toFixed(6)}\t${outLinks.join(',')}`;
    splits[splitIdx].records.push({
      pageId: node,
      rank,
      outLinks,
      rawLine,
    });
  });

  return splits;
}

export function executeMapReduceIteration(
  graph: ParsedWebGraph,
  prevRanks: Record<string, number>,
  iteration: number,
  config: MapReduceConfig
): MapReduceIterationResult {
  const { nodes, adjacency } = graph;
  const totalNodes = nodes.length;
  const splits = partitionIntoHdfsSplits(
    nodes,
    prevRanks,
    adjacency,
    config.numMappers,
    iteration - 1
  );

  // 1. MAP PHASE
  const mapEmissions: MapEmission[] = [];
  const contributionTracker: Record<
    string,
    { source: string; sourceRank: number; outDegree: number; share: number }[]
  > = {};
  for (const n of nodes) {
    contributionTracker[n] = [];
  }

  let danglingMass = 0;

  for (const split of splits) {
    for (const rec of split.records) {
      const { pageId, rank, outLinks } = rec;
      mapEmissions.push({
        mapperId: split.mapperId,
        sourcePage: pageId,
        key: pageId,
        value: `LINKS:${outLinks.join(',')}`,
        recordType: 'LINKS',
      });

      if (outLinks.length === 0) {
        danglingMass += rank;
        mapEmissions.push({
          mapperId: split.mapperId,
          sourcePage: pageId,
          key: '__DANGLING__',
          value: rank.toFixed(6),
          recordType: 'DANGLING',
          numericValue: rank,
        });
      } else {
        const share = rank / outLinks.length;
        for (const dst of outLinks) {
          mapEmissions.push({
            mapperId: split.mapperId,
            sourcePage: pageId,
            key: dst,
            value: share.toFixed(6),
            recordType: 'CONTRIBUTION',
            numericValue: share,
          });
          contributionTracker[dst]?.push({
            source: pageId,
            sourceRank: rank,
            outDegree: outLinks.length,
            share,
          });
        }
      }
    }
  }

  // 2. SHUFFLE & SORT PHASE
  const actualReducers = Math.max(1, Math.min(config.numReducers, Math.max(1, totalNodes)));
  const grouped = new Map<string, MapEmission[]>();
  for (const em of mapEmissions) {
    if (em.key === '__DANGLING__') continue;
    const list = grouped.get(em.key);
    if (list) {
      list.push(em);
    } else {
      grouped.set(em.key, [em]);
    }
  }

  const sortedKeys = Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b));
  const shuffleGroups: ShuffleGroup[] = sortedKeys.map((key) => {
    const emissions = grouped.get(key) ?? [];
    const reducerIdx = stableHashIndex(key, actualReducers);
    const linksEmission = emissions.find((e) => e.recordType === 'LINKS');
    const contribEmissions = emissions.filter((e) => e.recordType === 'CONTRIBUTION');

    return {
      key,
      reducerId: `Reducer-${reducerIdx}`,
      values: emissions.map((e) => e.value),
      linksValue: linksEmission ? linksEmission.value.replace(/^LINKS:/, '') : '',
      contributions: contribEmissions.map((e) => ({
        fromInfo: `${e.sourcePage} (${(prevRanks[e.sourcePage] ?? 0).toFixed(4)} / ${adjacency[e.sourcePage]?.length ?? 1})`,
        amount: e.numericValue ?? 0,
      })),
    };
  });

  // 3. REDUCE PHASE
  const teleportTerm = totalNodes > 0 ? (1 - config.damping) / totalNodes : 0;
  const danglingShare =
    config.redistributeDangling && totalNodes > 0 ? danglingMass / totalNodes : 0;

  const newRanks: Record<string, number> = {};
  const reduceResults: ReduceComputation[] = [];
  let totalDelta = 0;

  for (const group of shuffleGroups) {
    const pageId = group.key;
    const prevRank = prevRanks[pageId] ?? 0;
    const sumContributions = group.contributions.reduce((acc, c) => acc + c.amount, 0);
    const updatedRank = teleportTerm + config.damping * (sumContributions + danglingShare);
    const delta = Math.abs(updatedRank - prevRank);

    newRanks[pageId] = updatedRank;
    totalDelta += delta;

    reduceResults.push({
      reducerId: group.reducerId,
      pageId,
      previousRank: prevRank,
      teleportTerm,
      sumContributions,
      danglingShare,
      newRank: updatedRank,
      delta,
      outLinks: adjacency[pageId] ?? [],
      contributors: contributionTracker[pageId] ?? [],
    });
  }

  const hdfsOutputLines = nodes.map(
    (n) => `${n}\t${(newRanks[n] ?? 0).toFixed(10)}\t${(adjacency[n] ?? []).join(',')}`
  );

  return {
    iteration,
    damping: config.damping,
    totalNodes,
    danglingMass,
    totalDelta,
    converged: totalDelta < config.epsilon,
    ranks: newRanks,
    hdfsInputSplits: splits,
    mapEmissions,
    shuffleGroups,
    reduceResults,
    hdfsOutputLines,
  };
}

export function runFullMapReducePipeline(
  rawInput: string,
  config: MapReduceConfig,
  forcedFormat: 'auto' | 'adjacency' | 'edgelist' = 'auto'
): PipelineRunResult {
  const graph = parseWebGraphInput(rawInput, forcedFormat);
  const n = graph.nodes.length;

  const initialRanks: Record<string, number> = {};
  const initScore = n > 0 ? 1 / n : 0;
  for (const node of graph.nodes) {
    initialRanks[node] = initScore;
  }

  const iterations: MapReduceIterationResult[] = [];
  let currentRanks = { ...initialRanks };
  let convergedAtIteration: number | null = null;

  for (let i = 1; i <= config.maxIterations; i++) {
    const iterResult = executeMapReduceIteration(graph, currentRanks, i, config);
    iterations.push(iterResult);
    currentRanks = iterResult.ranks;
    if (iterResult.converged && convergedAtIteration === null) {
      convergedAtIteration = i;
      break;
    }
  }

  const lastIter = iterations[iterations.length - 1];
  const totalScoreSum = Object.values(currentRanks).reduce((a, b) => a + b, 0);

  const finalRanking: RankedPageRow[] = graph.nodes
    .map((pageId) => {
      const score = currentRanks[pageId] ?? 0;
      const reduceRow = lastIter?.reduceResults.find((r) => r.pageId === pageId);
      return {
        rankPosition: 0,
        pageId,
        score,
        sharePercent: totalScoreSum > 0 ? (score / totalScoreSum) * 100 : 0,
        inDegree: graph.inLinks[pageId]?.length ?? 0,
        outDegree: graph.adjacency[pageId]?.length ?? 0,
        lastDelta: reduceRow?.delta ?? 0,
        isDangling: (graph.adjacency[pageId]?.length ?? 0) === 0,
      };
    })
    .sort((a, b) => b.score - a.score || a.pageId.localeCompare(b.pageId))
    .map((row, index) => ({
      ...row,
      rankPosition: index + 1,
    }));

  return {
    graph,
    config,
    initialRanks,
    iterations,
    finalRanking,
    convergedAtIteration,
  };
}

export function computeDampingComparison(
  rawInput: string,
  baseConfig: MapReduceConfig,
  dampingFactors: number[] = [0.5, 0.7, 0.85, 0.95]
): DampingComparisonRow[] {
  return dampingFactors.map((d) => {
    const run = runFullMapReducePipeline(rawInput, {
      ...baseConfig,
      damping: d,
      maxIterations: Math.max(baseConfig.maxIterations, 40),
    });
    const top = run.finalRanking[0];
    const lastRanks =
      run.iterations[run.iterations.length - 1]?.ranks ?? run.initialRanks;
    return {
      damping: d,
      iterationsToConverge: run.convergedAtIteration ?? run.iterations.length,
      topPage: top?.pageId ?? '-',
      topScore: top?.score ?? 0,
      scores: lastRanks,
    };
  });
}
