#!/usr/bin/env python3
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
            parts = stripped.split("\t")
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
        print(f"\nExported full ranking CSV to {csv_out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Analyze Hadoop PageRank final output.")
    parser.add_argument("--input", required=True, help="Path to local copy of part-r-00000")
    parser.add_argument("--top-k", type=int, default=20, help="Number of top pages to display")
    parser.add_argument("--csv", default=None, help="Optional CSV export path")
    args = parser.parse_args()
    analyze_pagerank_output(args.input, args.top_k, args.csv)
