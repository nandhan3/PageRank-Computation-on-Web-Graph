#!/usr/bin/env python3
"""
preprocess_snap.py
Converts raw web graph edge lists (e.g., Stanford SNAP web-Google / web-Stanford)
into Hadoop-ready adjacency list format:
    <SourcePageID>\t<Dest1,Dest2,...>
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
            outfile.write(f"{src}\t{targets}\n")

    print(f"Preprocessed {len(all_nodes)} nodes -> {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Preprocess SNAP web graph edge list for Hadoop PageRank.")
    parser.add_argument("--input", required=True, help="Path to raw SNAP edge list (.txt)")
    parser.add_argument("--output", required=True, help="Output adjacency list path")
    parser.add_argument("--max-nodes", type=int, default=None, help="Optional node cap for local testing")
    args = parser.parse_args()
    convert_edgelist_to_adjacency(args.input, args.output, args.max_nodes)
