package com.pagerank;

import java.io.IOException;
import org.apache.hadoop.io.LongWritable;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.mapreduce.Mapper;

/**
 * PageRankMapper parses HDFS lines formatted as:
 *   <PageID>\t<CurrentPageRank>\t<OutLink1,OutLink2,...>
 *
 * Emits two record types:
 *   1. Structure preservation: (PageID, "LINKS:" + OutLinks)
 *   2. PageRank contribution:  (TargetPage, String.valueOf(CurrentPR / OutDegree))
 *   3. Dangling mass (if 0 outgoing links): ("__DANGLING__", String.valueOf(CurrentPR))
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

        String[] parts = line.split("\\t", -1);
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
            // Dangling node: preserve rank mass so total rank stays normalized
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
}
