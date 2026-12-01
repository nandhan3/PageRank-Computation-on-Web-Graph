export interface DatasetPreset {
  id: string;
  name: string;
  subtitle: string;
  format: 'adjacency' | 'edgelist';
  content: string;
}

export const DATASET_PRESETS: DatasetPreset[] = [
  {
    id: 'prd-4-node',
    name: 'PRD 4-Page Verification Graph',
    subtitle: '4 nodes · 6 edges · Exact example from PRD §10 for manual verification',
    format: 'adjacency',
    content: `A\tB,C
B\tC
C\tA
D\tC,A`,
  },
  {
    id: 'portal-11-node',
    name: 'Web Portal Hyperlink Graph',
    subtitle: '11 nodes · 23 edges · Hub-and-spoke site topology',
    format: 'adjacency',
    content: `Home\tAbout,Products,Blog,Docs
About\tHome,Team
Products\tHome,Pricing,Docs
Blog\tHome,Docs,Article1,Article2
Docs\tHome,API,Guide
Team\tAbout,Home
Pricing\tProducts,Home
API\tDocs,Guide
Guide\tDocs,API
Article1\tBlog,Docs
Article2\tBlog,Products`,
  },
  {
    id: 'citation-18-node',
    name: 'Academic Citation & Sink Network',
    subtitle: '18 nodes · 34 edges · Multi-cluster graph with dangling sink node',
    format: 'adjacency',
    content: `Index\tML_Hub,Systems_Hub,Data_Hub
ML_Hub\tTransformer,Backprop,Attention,Index
Systems_Hub\tMapReduce,HDFS,Spark,Index
Data_Hub\tWebGraph,SNAP_Dataset,PageRank_Paper,Index
PageRank_Paper\tWebGraph,Index,Archive_PDF
MapReduce\tHDFS,Spark,PageRank_Paper
HDFS\tMapReduce,Systems_Hub
Spark\tMapReduce,ML_Hub,Data_Hub
Transformer\tAttention,ML_Hub
Attention\tTransformer,Backprop
Backprop\tML_Hub,Archive_PDF
WebGraph\tSNAP_Dataset,PageRank_Paper
SNAP_Dataset\tWebGraph,Data_Hub
Survey_2025\tPageRank_Paper,MapReduce,Transformer
Tutorial_Blog\tMapReduce,HDFS,Survey_2025
Benchmarks\tSpark,Systems_Hub,SNAP_Dataset
Docs_Mirror\tHDFS,Archive_PDF
Archive_PDF\t`,
  },
  {
    id: 'snap-edgelist',
    name: 'SNAP Edge-List Format Sample',
    subtitle: '12 nodes · 21 directed pairs · Demonstrates Python edge-list preprocessing',
    format: 'edgelist',
    content: `# Stanford SNAP style raw directed edge list (SourceNode <tab> TargetNode)
# Automatically normalized into Hadoop adjacency lists
Page_01\tPage_02
Page_01\tPage_03
Page_01\tPage_04
Page_02\tPage_03
Page_02\tPage_05
Page_03\tPage_01
Page_04\tPage_01
Page_04\tPage_03
Page_05\tPage_03
Page_05\tPage_06
Page_06\tPage_01
Page_06\tPage_07
Page_07\tPage_08
Page_08\tPage_03
Page_08\tPage_09
Page_09\tPage_01
Page_10\tPage_03
Page_10\tPage_11
Page_11\tPage_01
Page_12\tPage_03
Page_12\tPage_06`,
  },
];
