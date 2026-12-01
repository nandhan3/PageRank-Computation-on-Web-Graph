package com.pagerank;

import java.io.IOException;
import org.apache.hadoop.conf.Configuration;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.mapreduce.Reducer;

/**
 * PageRankReducer aggregates all incoming PageRank contributions for each page
 * and applies the standard PageRank update formula:
 *
 *   PR(A) = (1 - d) / N + d * (sum(PR(T) / C(T)) + danglingMass / N)
 *
 * Emits updated record:
 *   <PageID>\t<UpdatedPageRank>\t<OutLinks>
 */
public class PageRankReducer extends Reducer<Text, Text, Text, Text> {

    public static enum ConvergenceCounter {
        SCALED_L1_DELTA
    }

    private final Text outValue = new Text();

    @Override
    protected void reduce(Text key, Iterable<Text> values, Context context)
            throws IOException, InterruptedException {

        Configuration conf = context.getConfiguration();
        double damping = conf.getDouble("pagerank.damping", 0.85);
        long totalNodes = conf.getLong("pagerank.totalNodes", 1L);
        double danglingMass = conf.getDouble("pagerank.danglingMass", 0.0);

        if ("__DANGLING__".equals(key.toString())) {
            double totalDangling = 0.0;
            for (Text val : values) {
                totalDangling += Double.parseDouble(val.toString());
            }
            // Stored via special metadata line or counter if needed across iterations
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

        outValue.set(String.format("%.10f\t%s", updatedRank, outLinks));
        context.write(key, outValue);
    }
}
