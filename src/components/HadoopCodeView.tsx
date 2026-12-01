import React, { useState } from 'react';
import { Copy, Check, Download, FileCode2, FolderArchive } from 'lucide-react';
import { HADOOP_PROJECT_FILES, HadoopProjectFile } from '../data/hadoopSourceBundle';
import { buildZipBlob } from '../utils/zipBuilder';

export const HadoopCodeView: React.FC = () => {
  const [selectedFileId, setSelectedFileId] = useState<string>(HADOOP_PROJECT_FILES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeFile: HadoopProjectFile =
    HADOOP_PROJECT_FILES.find((f) => f.id === selectedFileId) ?? HADOOP_PROJECT_FILES[0];

  const handleCopy = async (file: HadoopProjectFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored if blocked in iframe
    }
  };

  const handleDownloadFile = (file: HadoopProjectFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadProjectZip = () => {
    const zipBlob = buildZipBlob(
      HADOOP_PROJECT_FILES.map((f) => ({
        path: `pagerank-hadoop-mapreduce/${f.path}`,
        content: f.content,
      }))
    );
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pagerank-hadoop-mapreduce.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Hadoop MapReduce, Java & Python Source Implementation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Production Java Mapper/Reducer/Driver classes, Python SNAP preprocessor, result analyzer, and Ubuntu HDFS execution script.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadProjectZip}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <FolderArchive className="w-4 h-4" />
          Download Complete Project (.zip)
        </button>
      </section>

      {/* Master-Detail Code Browser */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left File Tree */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
            Project Files ({HADOOP_PROJECT_FILES.length})
          </div>
          <div className="divide-y divide-slate-100">
            {HADOOP_PROJECT_FILES.map((file) => {
              const isSelected = file.id === activeFile.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setSelectedFileId(file.id)}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-start gap-3 ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <FileCode2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isSelected ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-slate-900 truncate">
                      {file.filename}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {file.category} · {file.path}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Code Viewer */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                {activeFile.path}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {activeFile.description}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy(activeFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                {copiedId === activeFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadFile(activeFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Save File
              </button>
            </div>
          </div>

          <pre className="p-5 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto max-h-[540px]">
            <code>{activeFile.content}</code>
          </pre>
        </section>
      </div>

      {/* Ubuntu / Hadoop Step-by-Step Execution Guide */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Ubuntu / Linux Cluster Execution Commands
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
            <div className="font-semibold text-slate-900">1. Preprocess SNAP Graph (Python)</div>
            <pre className="font-mono text-[11px] bg-slate-900 text-slate-100 p-2.5 rounded overflow-x-auto">
              python3 scripts/preprocess_snap.py --input web-Google.txt --output datasets/graph.txt
            </pre>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
            <div className="font-semibold text-slate-900">2. Compile & Run Hadoop MapReduce</div>
            <pre className="font-mono text-[11px] bg-slate-900 text-slate-100 p-2.5 rounded overflow-x-auto">
              ./scripts/run_hadoop.sh datasets/small_4_nodes.txt 15 0.85
            </pre>
          </div>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
            <div className="font-semibold text-slate-900">3. Inspect Ranked HDFS Output</div>
            <pre className="font-mono text-[11px] bg-slate-900 text-slate-100 p-2.5 rounded overflow-x-auto">
              hdfs dfs -cat /user/hadoop/pagerank/work/ranked_output/part-r-00000
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
