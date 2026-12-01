package com.pagerank;

import java.io.IOException;
import org.apache.hadoop.io.DoubleWritable;
import org.apache.hadoop.io.LongWritable;
import org.apache.hadoop.io.Text;
import org.apache.hadoop.io.WritableComparable;
import org.apache.hadoop.io.WritableComparator;
import org.apache.hadoop.mapreduce.Mapper;
import org.apache.hadoop.mapreduce.Reducer;

/**
 * RankSortJob orders the converged PageRank output in descending order
 * of PageRank score so the most important web pages appear first.
 */
public class RankSortJob {

    public static class SortMapper extends Mapper<LongWritable, Text, DoubleWritable, Text> {
        private final DoubleWritable rankKey = new DoubleWritable();
        private final Text pageVal = new Text();

        @Override
        protected void map(LongWritable key, Text value, Context context)
                throws IOException, InterruptedException {
            String line = value.toString().trim();
            if (line.isEmpty()) {
                return;
            }
            String[] parts = line.split("\\t", -1);
            if (parts.length < 2) {
                return;
            }
            String pageId = parts[0].trim();
            double rank = Double.parseDouble(parts[1].trim());
            rankKey.set(rank);
            pageVal.set(pageId);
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
}
