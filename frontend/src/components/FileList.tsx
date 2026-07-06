import React from "react";
import { FileText, Database, Trash2, Loader2 } from "lucide-react";

export interface FileItem {
  file_id: string;
  filename: string;
  chunk_count: number;
  status: string;
}

interface FileListProps {
  files: FileItem[];
  onDelete: (fileId: string) => void;
  isDeleting: string | null;
}

export const FileList: React.FC<FileListProps> = ({ files, onDelete, isDeleting }) => {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 mb-4 px-2">
        <Database className="w-5 h-5 text-cyan-400" />
        <h3 className="font-semibold text-slate-200">Indexed Knowledge</h3>
        <span className="ml-auto text-xs font-semibold px-2 py-0.5 bg-slate-800 text-slate-400 rounded-full border border-slate-700">
          {files.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 max-h-[350px] pr-1">
        {files.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center border border-dashed border-slate-800 rounded-xl bg-slate-900/20">
            <p className="text-sm text-slate-500">No documents indexed yet.</p>
            <p className="text-xs text-slate-600 mt-1">Upload a PDF or TXT to enable voice RAG retrieval.</p>
          </div>
        ) : (
          files.map((file) => (
            <div
              key={file.file_id}
              className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/50 border border-slate-800/80 hover:border-slate-700/50 hover:bg-slate-900/80 transition-all duration-200 group"
            >
              <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-cyan-950/40 border border-cyan-900/30 text-cyan-400">
                <FileText className="w-4 h-4" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-200 truncate" title={file.filename}>
                  {file.filename}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-400 font-mono">
                    {file.chunk_count} chunks
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] text-slate-500 capitalize">indexed</span>
                </div>
              </div>

              <button
                onClick={() => onDelete(file.file_id)}
                disabled={isDeleting === file.file_id}
                className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/20 transition-all duration-200 opacity-0 group-hover:opacity-100 focus:opacity-100 disabled:opacity-50"
                aria-label="Delete document"
              >
                {isDeleting === file.file_id ? (
                  <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
