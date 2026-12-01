export interface HadoopProjectFile {
  id: string;
  path: string;
  filename: string;
  language: 'java' | 'python' | 'bash' | 'text' | 'markdown';
  category: 'Java MapReduce' | 'Python Analytics' | 'Hadoop CLI' | 'Datasets';
  description: string;
  content: string;
}

export const HADOOP_PROJECT_FILES: HadoopProjectFile[] = [
  {
    id: 'driver',
    path: 'src/main/java/com/pagerank/PageRankDriver.java',
    filename: 'PageRankDriver.java',
    language: 'java',
    category: 'Java MapReduce',
    description:
      'Initializes PageRank scores (1/N) in HDFS, orchestrates K iterative MapReduce jobs, and runs the final descending sort job.',
    content: `package com.pagerank;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.apache.hadoop.conf.Configuration;
import org.apache.hadoop.conf.Configured;
import org.apache.hadoop.fs.FileSystem;
import org.apache.hadoop.fs.Path;
import org.apache.hadoop.io.DoubleWritable;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.mapreduce.Job;
import org.apache.hadoop.mapreduce.lib.input.FileInputFormat;
import org.apache.hadoop.mapreduce.lib.output.FileOutputFormat;
import org.apache.hadoop.util.Tool;
import org.apache.hadoop.util.ToolRunner;

/**
 * PageRankDriver orchestrates:
 *   1. Graph initialization in HDFS (<PageID>\\t<1/N>\\t<OutLinks>)
 *   2. Iterative MapReduce execution for K iterations
 *   3. Final descending sort job producing ranked web pages
 */
public class PageRankDriver extends Configured implements Tool {

    @Override
    public int run(String[] args) throws Exception {
        if (args.length < 4) {
            System.err.println(
                "Usage: PageRankDriver <rawInputPath> <workDir> <iterations> <dampingFactor>"
            );
            return 1;
        }

        String rawInputPath = args[0];
        String workDir = args[1];
        int iterations = Integer.parseInt(args[2]);
        double damping = Double.parseDouble(args[3]);

        Configuration conf = getConf();
        FileSystem fs = FileSystem.get(conf);

        // Step 1: Initialize PageRank values to 1 / N in HDFS
        Path rawPath = new Path(rawInputPath);
        Path iter0Dir = new Path(workDir + "/iter_0");
        if (fs.exists(iter0Dir)) {
            fs.delete(iter0Dir, true);
        }

        Map<String, String> adjacency = new LinkedHashMap<>();
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(fs.open(rawPath), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) continue;
                String[] tokens = line.split("\\\\s+", 2);
                String src = tokens[0].trim();
                String targets = (tokens.length > 1) ? tokens[1].trim() : "";
                adjacency.put(src, targets);
                if (!targets.isEmpty()) {
                    for (String dst : targets.split(",")) {
                        String dstTrim = dst.trim();
                        if (!dstTrim.isEmpty() && !adjacency.containsKey(dstTrim)) {
                            adjacency.put(dstTrim, "");
                        }
                    }
                }
            }
        }

        long totalNodes = adjacency.size();
        double initialRank = 1.0 / totalNodes;
        conf.setDouble("pagerank.damping", damping);
        conf.setLong("pagerank.totalNodes", totalNodes);

        Path iter0File = new Path(iter0Dir, "part-r-00000");
        try (BufferedWriter writer = new BufferedWriter(
                new OutputStreamWriter(fs.create(iter0File, true), StandardCharsets.UTF_8))) {
            for (Map.Entry<String, String> entry : adjacency.entrySet()) {
                writer.write(String.format("%s\\t%.10f\\t%s\\n",
                        entry.getKey(), initialRank, entry.getValue()));
            }
        }

        // Step 2: Run iterative MapReduce jobs
        for (int i = 0; i < iterations; i++) {
            Path inPath = new Path(workDir + "/iter_" + i);
            Path outPath = new Path(workDir + "/iter_" + (i + 1));
            if (fs.exists(outPath)) {
                fs.delete(outPath, true);
            }

            Job job = Job.getInstance(conf, "PageRank Iteration " + (i + 1));
            job.setJarByClass(PageRankDriver.class);
            job.setMapperClass(PageRankMapper.class);
            job.setReducerClass(PageRankReducer.class);
            job.setOutputKeyClass(Text.class);
            job.setOutputValueClass(Text.class);

            FileInputFormat.addInputPath(job, inPath);
            FileOutputFormat.setOutputPath(job, outPath);

            if (!job.waitForCompletion(true)) {
                return 1;
            }
        }

        // Step 3: Sort final PageRank scores in descending order
        Path finalInput = new Path(workDir + "/iter_" + iterations);
        Path sortedOutput = new Path(workDir + "/ranked_output");
        if (fs.exists(sortedOutput)) {
            fs.delete(sortedOutput, true);
        }

        Job sortJob = Job.getInstance(conf, "PageRank Final Sort");
        sortJob.setJarByClass(PageRankDriver.class);
        sortJob.setMapperClass(RankSortJob.SortMapper.class);
        sortJob.setSortComparatorClass(RankSortJob.DescendingDoubleComparator.class);
        sortJob.setReducerClass(RankSortJob.SortReducer.class);
        sortJob.setMapOutputKeyClass(DoubleWritable.class);
        sortJob.setMapOutputValueClass(Text.class);
        sortJob.setOutputKeyClass(Text.class);
        sortJob.setOutputValueClass(DoubleWritable.class);
        sortJob.setNumReduceTasks(1);

        FileInputFormat.addInputPath(sortJob, finalInput);
        FileOutputFormat.setOutputPath(sortJob, sortedOutput);

        return sortJob.waitForCompletion(true) ? 0 : 1;
    }

    public static void main(String[] args) throws Exception {
        int exitCode = ToolRunner.run(new Configuration(), new PageRankDriver(), args);
        System.exit(exitCode);
    }
}`,
  },
  {
    id: 'mapper',
    path: 'src/main/java/com/pagerank/PageRankMapper.java',
    filename: 'PageRankMapper.java',
    language: 'java',
    category: 'Java MapReduce',
    description:
      'Parses HDFS records, emits graph structure ("LINKS:") to preserve topology, and distributes PR(T)/C(T) to outgoing neighbors.',
    content: `package com.pagerank;

import java.io.IOException;
import org.apache.hadoop.io.LongWritable;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.mapreduce.Mapper;

/**
 * PageRankMapper parses HDFS lines formatted as:
 *   <PageID>\\t<CurrentPageRank>\\t<OutLink1,OutLink2,...>
 */
public class PageRankMapper extends Mapper<LongWritable, Text, Text, Text> {

    private final Text outKey = new Text();
    private final Text outValue = new Text();

    @Override
    protected void map(LongWritable key, Text value, Context context)
            throws IOException, InterruptedException {

        String line = value.toString().trim();
        if (line.isEmpty() || line.startsWith("#")) {
            return;
        }

        String[] parts = line.split("\\\\t", -1);
        if (parts.length < 2) {
            return;
        }

        String pageId = parts[0].trim();
        double currentRank = Double.parseDouble(parts[1].trim());
        String linksRaw = (parts.length >= 3) ? parts[2].trim() : "";

        // 1. Preserve graph adjacency structure for the next iteration
        outKey.set(pageId);
        outValue.set("LINKS:" + linksRaw);
        context.write(outKey, outValue);

        // 2. Distribute PageRank contributions across outgoing links
        if (linksRaw.isEmpty()) {
            outKey.set("__DANGLING__");
            outValue.set(String.valueOf(currentRank));
            context.write(outKey, outValue);
            return;
        }

        String[] outLinks = linksRaw.split(",");
        int outDegree = 0;
        for (String link : outLinks) {
            if (!link.trim().isEmpty()) {
                outDegree++;
            }
        }

        if (outDegree == 0) {
            return;
        }

        double contribution = currentRank / outDegree;
        String contribStr = String.valueOf(contribution);

        for (String target : outLinks) {
            String targetTrimmed = target.trim();
            if (!targetTrimmed.isEmpty()) {
                outKey.set(targetTrimmed);
                outValue.set(contribStr);
                context.write(outKey, outValue);
            }
        }
    }
}`,
  },
  {
    id: 'reducer',
    path: 'src/main/java/com/pagerank/PageRankReducer.java',
    filename: 'PageRankReducer.java',
    language: 'java',
    category: 'Java MapReduce',
    description:
      'Aggregates incoming contributions per page, evaluates (1-d)/N + d * sum(PR(T)/C(T)), and writes the updated graph state to HDFS.',
    content: `package com.pagerank;

import java.io.IOException;
import org.apache.hadoop.conf.Configuration;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.mapreduce.Reducer;

/**
 * PageRankReducer aggregates all incoming PageRank contributions for each page
 * and applies:
 *   PR(A) = (1 - d) / N + d * (sum(PR(T) / C(T)) + danglingMass / N)
 */
public class PageRankReducer extends Reducer<Text, Text, Text, Text> {

    private final Text outValue = new Text();

    @Override
    protected void reduce(Text key, Iterable<Text> values, Context context)
            throws IOException, InterruptedException {

        Configuration conf = context.getConfiguration();
        double damping = conf.getDouble("pagerank.damping", 0.85);
        long totalNodes = conf.getLong("pagerank.totalNodes", 1L);
        double danglingMass = conf.getDouble("pagerank.danglingMass", 0.0);

        if ("__DANGLING__".equals(key.toString())) {
            return;
        }

        double sumContributions = 0.0;
        String outLinks = "";

        for (Text val : values) {
            String record = val.toString();
            if (record.startsWith("LINKS:")) {
                outLinks = record.substring("LINKS:".length());
            } else {
                sumContributions += Double.parseDouble(record);
            }
        }

        double teleport = (1.0 - damping) / (double) totalNodes;
        double danglingShare = danglingMass / (double) totalNodes;
        double updatedRank = teleport + damping * (sumContributions + danglingShare);

        outValue.set(String.format("%.10f\\t%s", updatedRank, outLinks));
        context.write(key, outValue);
    }
}`,
  },
  {
    id: 'sortjob',
    path: 'src/main/java/com/pagerank/RankSortJob.java',
    filename: 'RankSortJob.java',
    language: 'java',
    category: 'Java MapReduce',
    description:
      'Secondary MapReduce job using a custom DescendingDoubleComparator to rank web pages from highest to lowest PageRank score.',
    content: `package com.pagerank;

import java.io.IOException;
import org.apache.hadoop.io.DoubleWritable;
import org.apache.hadoop.io.LongWritable;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.io.WritableComparable;
import org.apache.hadoop.io.WritableComparator;
import org.apache.hadoop.mapreduce.Mapper;
import org.apache.hadoop.mapreduce.Reducer;

public class RankSortJob {

    public static class SortMapper extends Mapper<LongWritable, Text, DoubleWritable, Text> {
        private final DoubleWritable rankKey = new DoubleWritable();
        private final Text pageVal = new Text();

        @Override
        protected void map(LongWritable key, Text value, Context context)
                throws IOException, InterruptedException {
            String line = value.toString().trim();
            if (line.isEmpty()) return;
            String[] parts = line.split("\\\\t", -1);
            if (parts.length < 2) return;
            rankKey.set(Double.parseDouble(parts[1].trim()));
            pageVal.set(parts[0].trim());
            context.write(rankKey, pageVal);
        }
    }

    public static class DescendingDoubleComparator extends WritableComparator {
        protected DescendingDoubleComparator() {
            super(DoubleWritable.class, true);
        }

        @SuppressWarnings("rawtypes")
        @Override
        public int compare(WritableComparable a, WritableComparable b) {
            DoubleWritable d1 = (DoubleWritable) a;
            DoubleWritable d2 = (DoubleWritable) b;
            return -1 * d1.compareTo(d2);
        }
    }

    public static class SortReducer extends Reducer<DoubleWritable, Text, Text, DoubleWritable> {
        @Override
        protected void reduce(DoubleWritable rank, Iterable<Text> pages, Context context)
                throws IOException, InterruptedException {
            for (Text page : pages) {
                context.write(page, rank);
            }
        }
    }
}`,
  },
  {
    id: 'preprocess',
    path: 'scripts/preprocess_snap.py',
    filename: 'preprocess_snap.py',
    language: 'python',
    category: 'Python Analytics',
    description:
      'Converts Stanford SNAP raw edge-list datasets (Source Target) into Hadoop adjacency-list input files.',
    content: `#!/usr/bin/env python3
"""
preprocess_snap.py
Converts raw web graph edge lists (e.g., Stanford SNAP web-Google / web-Stanford)
into Hadoop-ready adjacency list format:
    <SourcePageID>\\t<Dest1,Dest2,...>
"""

import argparse
from collections import defaultdict


def convert_edgelist_to_adjacency(input_path: str, output_path: str, max_nodes: int | None = None) -> None:
    adjacency: dict[str, set[str]] = defaultdict(set)
    all_nodes: set[str] = set()

    with open(input_path, "r", encoding="utf-8") as infile:
        for line in infile:
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            parts = stripped.split()
            if len(parts) < 2:
                continue
            src, dst = parts[0], parts[1]
            if max_nodes is not None and (
                (src not in all_nodes and len(all_nodes) >= max_nodes)
                or (dst not in all_nodes and len(all_nodes) >= max_nodes)
            ):
                continue
            all_nodes.add(src)
            all_nodes.add(dst)
            if src != dst:
                adjacency[src].add(dst)

    for node in sorted(all_nodes):
        if node not in adjacency:
            adjacency[node] = set()

    with open(output_path, "w", encoding="utf-8") as outfile:
        for src in sorted(adjacency.keys()):
            targets = ",".join(sorted(adjacency[src]))
            outfile.write(f"{src}\\t{targets}\\n")

    print(f"Preprocessed {len(all_nodes)} nodes -> {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Preprocess SNAP web graph edge list for Hadoop PageRank.")
    parser.add_argument("--input", required=True, help="Path to raw SNAP edge list (.txt)")
    parser.add_argument("--output", required=True, help="Output adjacency list path")
    parser.add_argument("--max-nodes", type=int, default=None, help="Optional node cap for local testing")
    args = parser.parse_args()
    convert_edgelist_to_adjacency(args.input, args.output, args.max_nodes)
`,
  },
  {
    id: 'analyze',
    path: 'scripts/analyze_results.py',
    filename: 'analyze_results.py',
    language: 'python',
    category: 'Python Analytics',
    description:
      'Parses HDFS part-r-00000 ranked output, verifies rank conservation, and exports sorted CSV tables.',
    content: `#!/usr/bin/env python3
"""
analyze_results.py
Reads HDFS PageRank final ranked output (part-r-00000), validates rank sum,
and prints top-K authoritative web pages with normalized percentage weights.
"""

import argparse
import csv


def analyze_pagerank_output(input_path: str, top_k: int = 20, csv_out: str | None = None) -> None:
    rows: list[tuple[str, float]] = []

    with open(input_path, "r", encoding="utf-8") as infile:
        for line in infile:
            stripped = line.strip()
            if not stripped:
                continue
            parts = stripped.split("\\t")
            if len(parts) < 2:
                continue
            page_id = parts[0].strip()
            score = float(parts[1].strip())
            rows.append((page_id, score))

    rows.sort(key=lambda item: item[1], reverse=True)
    total_mass = sum(score for _, score in rows)

    print(f"Total Pages Ranked : {len(rows)}")
    print(f"Total Rank Mass    : {total_mass:.6f}")
    print("-" * 46)
    print(f"{'Rank':<6}{'Web Page':<18}{'PageRank':>12}{'Share %':>10}")
    print("-" * 46)

    for idx, (page_id, score) in enumerate(rows[:top_k], start=1):
        share = (score / total_mass * 100.0) if total_mass > 0 else 0.0
        print(f"{idx:<6}{page_id:<18}{score:>12.6f}{share:>9.2f}%")

    if csv_out:
        with open(csv_out, "w", newline="", encoding="utf-8") as csvfile:
            writer = csv.writer(csvfile)
            writer.writerow(["rank", "page_id", "pagerank_score", "share_percent"])
            for idx, (page_id, score) in enumerate(rows, start=1):
                share = (score / total_mass * 100.0) if total_mass > 0 else 0.0
                writer.writerow([idx, page_id, f"{score:.10f}", f"{share:.4f}"])
        print(f"\\nExported full ranking CSV to {csv_out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Analyze Hadoop PageRank final output.")
    parser.add_argument("--input", required=True, help="Path to local copy of part-r-00000")
    parser.add_argument("--top-k", type=int, default=20, help="Number of top pages to display")
    parser.add_argument("--csv", default=None, help="Optional CSV export path")
    args = parser.parse_args()
    analyze_pagerank_output(args.input, args.top_k, args.csv)
`,
  },
  {
    id: 'runscript',
    path: 'scripts/run_hadoop.sh',
    filename: 'run_hadoop.sh',
    language: 'bash',
    category: 'Hadoop CLI',
    description:
      'Compiles the Java MapReduce classes into a JAR, uploads datasets to HDFS, runs iterations, and invokes Python analysis.',
    content: `#!/usr/bin/env bash
set -euo pipefail

# PageRank Computation on Web Graph using Hadoop MapReduce
# Execution pipeline for Ubuntu / Linux Hadoop cluster

INPUT_LOCAL="\${1:-datasets/small_4_nodes.txt}"
HDFS_BASE="/user/hadoop/pagerank"
ITERATIONS="\${2:-15}"
DAMPING="\${3:-0.85}"

echo "[1/5] Preparing compilation directory..."
mkdir -p build/classes
javac -classpath "$(hadoop classpath)" -d build/classes src/main/java/com/pagerank/*.java
jar -cvf build/pagerank-mapreduce.jar -C build/classes .

echo "[2/5] Uploading web graph dataset to HDFS..."
hdfs dfs -mkdir -p "\${HDFS_BASE}/input"
hdfs dfs -rm -r -f "\${HDFS_BASE}/work" || true
hdfs dfs -put -f "\${INPUT_LOCAL}" "\${HDFS_BASE}/input/graph.txt"

echo "[3/5] Running iterative PageRank MapReduce job (\${ITERATIONS} iterations, d=\${DAMPING})..."
hadoop jar build/pagerank-mapreduce.jar com.pagerank.PageRankDriver \\
  "\${HDFS_BASE}/input/graph.txt" \\
  "\${HDFS_BASE}/work" \\
  "\${ITERATIONS}" \\
  "\${DAMPING}"

echo "[4/5] Retrieving final sorted PageRank scores from HDFS..."
mkdir -p output
hdfs dfs -getmerge "\${HDFS_BASE}/work/ranked_output" output/final_pagerank.txt

echo "[5/5] Running Python result analysis..."
python3 scripts/analyze_results.py --input output/final_pagerank.txt --csv output/final_pagerank.csv
`,
  },
  {
    id: 'smalldataset',
    path: 'datasets/small_4_nodes.txt',
    filename: 'small_4_nodes.txt',
    language: 'text',
    category: 'Datasets',
    description: 'PRD §10 4-node verification dataset (A, B, C, D).',
    content: `A\tB,C
B\tC
C\tA
D\tC,A
`,
  },
];
