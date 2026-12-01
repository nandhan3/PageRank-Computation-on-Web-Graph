package com.pagerank;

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
 *   1. Graph initialization in HDFS (<PageID>\t<1/N>\t<OutLinks>)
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
                String[] tokens = line.split("\\s+", 2);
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
                writer.write(String.format("%s\t%.10f\t%s\n",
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
}
