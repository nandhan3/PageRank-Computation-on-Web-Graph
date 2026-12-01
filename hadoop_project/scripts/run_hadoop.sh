#!/usr/bin/env bash
set -euo pipefail

# PageRank Computation on Web Graph using Hadoop MapReduce
# Execution pipeline for Ubuntu / Linux Hadoop cluster

INPUT_LOCAL="${1:-datasets/small_4_nodes.txt}"
HDFS_BASE="/user/hadoop/pagerank"
ITERATIONS="${2:-15}"
DAMPING="${3:-0.85}"

echo "[1/5] Preparing compilation directory..."
mkdir -p build/classes
javac -classpath "$(hadoop classpath)" -d build/classes src/main/java/com/pagerank/*.java
jar -cvf build/pagerank-mapreduce.jar -C build/classes .

echo "[2/5] Uploading web graph dataset to HDFS..."
hdfs dfs -mkdir -p "${HDFS_BASE}/input"
hdfs dfs -rm -r -f "${HDFS_BASE}/work" || true
hdfs dfs -put -f "${INPUT_LOCAL}" "${HDFS_BASE}/input/graph.txt"

echo "[3/5] Running iterative PageRank MapReduce job (${ITERATIONS} iterations, d=${DAMPING})..."
hadoop jar build/pagerank-mapreduce.jar com.pagerank.PageRankDriver \
  "${HDFS_BASE}/input/graph.txt" \
  "${HDFS_BASE}/work" \
  "${ITERATIONS}" \
  "${DAMPING}"

echo "[4/5] Retrieving final sorted PageRank scores from HDFS..."
mkdir -p output
hdfs dfs -getmerge "${HDFS_BASE}/work/ranked_output" output/final_pagerank.txt

echo "[5/5] Running Python result analysis..."
python3 scripts/analyze_results.py --input output/final_pagerank.txt --csv output/final_pagerank.csv
