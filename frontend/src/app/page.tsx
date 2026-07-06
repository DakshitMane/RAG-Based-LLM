"use client";

import React, { useState, useEffect, useCallback } from "react";
import { FileUploader } from "../components/FileUploader";
import { FileList, FileItem } from "../components/FileList";
import { LiveTranscript, Message } from "../components/LiveTranscript";
import { VoiceConsole } from "../components/VoiceConsole";
import { Mic, Shield, Sparkles } from "lucide-react";

export default function VoiceRAGPage() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("idle");

  // Fetch indexed documents list from local backend
  const fetchFiles = useCallback(async () => {
    try {
      const response = await fetch("http://localhost:8000/upload/files");
      if (response.ok) {
        const data = await response.json();
        setFiles(data);
      }
    } catch (err) {
      console.warn("Failed to fetch documents from backend:", err);
    }
  }, []);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  // Handle document deletion request
  const handleDeleteFile = async (fileId: string) => {
    setIsDeleting(fileId);
    try {
      const response = await fetch(`http://localhost:8000/upload/files/${fileId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        // Remove from local array
        setFiles((prev) => prev.filter((f) => f.file_id !== fileId));
      } else {
        console.error("Failed to delete indexed document from vector DB");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeleting(null);
    }
  };

  // Add new transcripts dynamically, checking for interim vs final updates
  const handleNewMessage = useCallback((newMsg: Message) => {
    setMessages((prev) => {
      // Find if we already have a partial interim message from this sender at the end
      if (prev.length > 0 && prev[prev.length - 1].role === newMsg.role && !prev[prev.length - 1].is_final) {
        // Replace the last interim message with the updated one
        return [...prev.slice(0, -1), newMsg];
      } else {
        // Append a new speech bubble
        return [...prev, newMsg];
      }
    });
  }, []);

  const handleStatusChange = useCallback((newStatus: string) => {
    setStatus(newStatus);
  }, []);

  return (
    <main className="min-h-screen bg-[#070913] text-slate-100 flex flex-col relative overflow-hidden">
      
      {/* Dynamic decorative backdrop grids */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-35 pointer-events-none" />
      
      {/* Top Banner Header */}
      <header className="glass sticky top-0 z-40 flex items-center justify-between px-6 py-4 border-b border-slate-900/60 bg-slate-950/40">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Mic className="w-5 h-5 text-slate-950 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-cyan-400 bg-clip-text text-transparent flex items-center gap-1.5">
              VoiceRAG <span className="text-[10px] text-cyan-400 px-1.5 py-0.5 rounded-full border border-cyan-800/40 font-mono bg-cyan-950/20">BETA</span>
            </h1>
            <p className="text-[10px] text-slate-500 font-medium">100% Free Local Knowledge Retrieval Engine</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 text-slate-400">
            <Shield className="w-3.5 h-3.5 text-cyan-500" />
            <span>Local CPU Mode</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-slate-400 border-l border-slate-800 pl-4">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>Gemini 1.5 Flash Grounded</span>
          </div>
        </div>
      </header>

      {/* Split-Screen Interactive Workspace */}
      <div className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 md:py-8 flex flex-col md:flex-row gap-6 h-[calc(100vh-160px)] min-h-[500px]">
        
        {/* Left Side: Drag & Drop + Document Table */}
        <section className="w-full md:w-[360px] flex flex-col gap-6 flex-shrink-0">
          
          {/* Card Wrapper for File Upload */}
          <div className="glass rounded-2xl p-5 border border-slate-900 bg-slate-950/20 flex flex-col">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-slate-200">Ingest Documents</h2>
              <p className="text-xs text-slate-500 mt-0.5">Parse layouts and tabular data locally</p>
            </div>
            <FileUploader onUploadSuccess={fetchFiles} />
          </div>

          {/* Card Wrapper for Indexed File Items */}
          <div className="glass rounded-2xl p-5 border border-slate-900 bg-slate-950/20 flex-1 flex flex-col min-h-[250px]">
            <FileList files={files} onDelete={handleDeleteFile} isDeleting={isDeleting} />
          </div>

        </section>

        {/* Right Side: Conversation Transcript Screen */}
        <section className="flex-1 flex flex-col min-w-0">
          <LiveTranscript messages={messages} isProcessing={status === "processing"} />
        </section>

      </div>

      {/* Floating Audio Control Center */}
      <footer className="w-full max-w-7xl mx-auto px-4 pb-6 md:pb-8 flex-shrink-0">
        <VoiceConsole onNewMessage={handleNewMessage} onStatusChange={handleStatusChange} />
      </footer>

    </main>
  );
}
