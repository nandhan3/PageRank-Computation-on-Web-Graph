# PageRank Computation on Web Graph using Hadoop MapReduce

Complete Big Data implementation matching the PageRank MapReduce PRD.

## Directory Layout

- `src/main/java/com/pagerank/PageRankDriver.java` — Initializes `iter_0` in HDFS (`1/N`), runs `K` iterative MapReduce jobs, and triggers `RankSortJob`.
- `src/main/java/com/pagerank/PageRankMapper.java` — Emits graph structure (`LINKS:`) and `PR(T) / C(T)` contributions.
- `src/main/java/com/pagerank/PageRankReducer.java` — Applies `PR(A) = (1 - d) / N + d * sum(PR(T) / C(T))`.
- `src/main/java/com/pagerank/RankSortJob.java` — Sorts final PageRank scores descending.
- `scripts/preprocess_snap.py` — Converts Stanford SNAP edge lists into Hadoop adjacency lists.
- `scripts/analyze_results.py` — Validates rank mass and generates ranked reports / CSVs.
- `scripts/run_hadoop.sh` — End-to-end Ubuntu/Linux HDFS + Hadoop execution pipeline.
- `datasets/small_4_nodes.txt` & `datasets/medium_11_nodes.txt` — Ready-to-run datasets.

## Quick Start (Ubuntu / Hadoop)

```bash
chmod +x scripts/run_hadoop.sh
./scripts/run_hadoop.sh datasets/small_4_nodes.txt 15 0.85
```
