import React, { useRef, useState } from "react";
import { UploadCloud, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

interface FileUploaderProps {
  onUploadSuccess: () => void;
}

export const FileUploader: React.FC<FileUploaderProps> = ({ onUploadSuccess }) => {
  const [isDragActive, setIsDragActive] = useState(false);
  const [status, setStatus] = useState<"idle" | "uploading" | "indexing" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [fileName, setFileName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const uploadFile = async (file: File) => {
    const allowedExtensions = ["pdf", "docx", "xlsx", "csv", "txt"];
    const ext = file.name.split(".").pop()?.toLowerCase();
    
    if (!ext || !allowedExtensions.includes(ext)) {
      setStatus("error");
      setErrorMsg("Unsupported file format. Please drop PDF, DOCX, XLSX, CSV, or TXT.");
      return;
    }

    setFileName(file.name);
    setStatus("uploading");
    setErrorMsg("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      // Simulate moving into indexing state quickly for backend feedback
      const timer = setTimeout(() => setStatus("indexing"), 1200);

      const response = await fetch("http://localhost:8000/upload", {
        method: "POST",
        body: formData,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Upload and ingestion failed.");
      }

      setStatus("success");
      onUploadSuccess();
      
      // Reset back to idle after delay
      setTimeout(() => {
        setStatus("idle");
        setFileName("");
      }, 3000);

    } catch (err: any) {
      console.error(err);
      setStatus("error");
      setErrorMsg(err.message || "An unexpected error occurred during processing.");
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      uploadFile(e.target.files[0]);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="w-full">
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileInput}
        className={`relative border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all duration-300 min-h-[160px] text-center
          ${isDragActive 
            ? "border-cyan-400 bg-cyan-950/10 scale-[0.98]" 
            : "border-slate-800 bg-slate-950/20 hover:border-slate-700/80 hover:bg-slate-950/40"
          }
          ${status === "error" ? "border-rose-900/60 bg-rose-950/5" : ""}
          ${status === "success" ? "border-emerald-900/60 bg-emerald-950/5" : ""}
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".pdf,.docx,.xlsx,.csv,.txt"
          onChange={handleFileInput}
          disabled={status === "uploading" || status === "indexing"}
        />

        {status === "idle" && (
          <>
            <div className="w-12 h-12 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-center text-slate-400 mb-3 group-hover:text-cyan-400 transition-colors">
              <UploadCloud className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-200">
              Drag & drop document or <span className="text-cyan-400">browse</span>
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports PDF, DOCX, XLSX, CSV, TXT (indexed locally for free)
            </p>
          </>
        )}

        {(status === "uploading" || status === "indexing") && (
          <div className="flex flex-col items-center">
            <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-3" />
            <p className="text-sm font-semibold text-slate-200 truncate max-w-[250px]">
              {status === "uploading" ? "Uploading file..." : "Localizing parsing engine..."}
            </p>
            <p className="text-xs text-cyan-500 mt-1 animate-pulse">
              {status === "uploading" ? fileName : "IBM Docling indexing markdown..."}
            </p>
            {/* Simple Progress Bar */}
            <div className="w-48 h-1 bg-slate-800 rounded-full mt-4 overflow-hidden">
              <div className="h-full bg-cyan-400 rounded-full animate-[loading-bar_1.5s_infinite_linear]" />
            </div>
          </div>
        )}

        {status === "success" && (
          <div className="flex flex-col items-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-3 animate-[scale-up_0.3s_ease]" />
            <p className="text-sm font-semibold text-emerald-400">Index Successful!</p>
            <p className="text-xs text-slate-400 mt-1 truncate max-w-[250px]">
              {fileName} has been stored locally
            </p>
          </div>
        )}

        {status === "error" && (
          <div className="flex flex-col items-center">
            <AlertCircle className="w-10 h-10 text-rose-400 mb-3" />
            <p className="text-sm font-semibold text-rose-400">Ingestion Failed</p>
            <p className="text-xs text-slate-500 mt-1 max-w-[300px] text-center line-clamp-2">
              {errorMsg}
            </p>
            <span className="text-xs text-cyan-400 underline mt-3 hover:text-cyan-300">Try again</span>
          </div>
        )}
      </div>
      
      <style jsx global>{`
        @keyframes loading-bar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes scale-up {
          0% { transform: scale(0.8); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
};
