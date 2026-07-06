import React, { useState, useEffect, useCallback } from "react";
import { Mic, MicOff, Volume2, Settings, Loader2 } from "lucide-react";
import { useWebSocket } from "../hooks/useWebSocket";
import { useAudioStream } from "../hooks/useAudioStream";
import { useAudioPlayback } from "../hooks/useAudioPlayback";
import { AudioVisualizer } from "./AudioVisualizer";
import { Message } from "./LiveTranscript";

interface VoiceConsoleProps {
  onNewMessage: (msg: Message) => void;
  onStatusChange: (status: string) => void;
}

export const VoiceConsole: React.FC<VoiceConsoleProps> = ({ onNewMessage, onStatusChange }) => {
  const [activeVoice, setActiveVoice] = useState("af_heart");
  const [state, setState] = useState<"listening" | "processing" | "speaking" | "idle">("idle");
  const [isMuted, setIsMuted] = useState(true);

  // 1. Audio Playback Engine
  const { playPCMChunk, flush: flushAudio, initAudio } = useAudioPlayback();

  // 2. WebSocket Stream Proxy
  const handleWSMessage = useCallback((event: MessageEvent) => {
    // A. Check for Binary Payload (PCM chunks from Kokoro TTS)
    if (event.data instanceof Blob) {
      event.data.arrayBuffer().then((buffer) => {
        if (!isMuted) {
          playPCMChunk(buffer);
        }
      });
      return;
    }

    // B. Check for JSON Payload (transcripts, state updates)
    try {
      const data = JSON.parse(event.data);
      
      if (data.type === "status") {
        setState(data.state);
        onStatusChange(data.state);
      } 
      else if (data.type === "transcript") {
        onNewMessage({
          role: data.role,
          text: data.text,
          is_final: data.is_final
        });
      }
    } catch (err) {
      // Ignored for raw binary chunks
    }
  }, [isMuted, playPCMChunk, onNewMessage, onStatusChange]);

  const { connect, disconnect, sendJSON, sendBinary, isConnected } = useWebSocket({
    url: "ws://localhost:8000/api/voice",
    onMessage: handleWSMessage,
    onConnect: () => {
      console.log("WebSocket voice session connected.");
    },
    onDisconnect: () => {
      setState("idle");
      onStatusChange("idle");
    }
  });

  // 3. Barge-In Interruption Callback
  const handleInterrupt = useCallback(() => {
    // Send immediate interrupt payload to backend
    sendJSON({ type: "control", action: "INTERRUPT" });
    // Stop local playback immediately
    flushAudio();
    // Revert state locally immediately to listen
    setState("listening");
    onStatusChange("listening");
  }, [sendJSON, flushAudio, onStatusChange]);

  // 4. Microphone Input Engine
  const handleAudioData = useCallback((pcmBuffer: ArrayBuffer) => {
    // Stream raw PCM bytes directly over the open websocket
    if (isConnected && !isMuted) {
      sendBinary(pcmBuffer);
    }
  }, [isConnected, isMuted, sendBinary]);

  const { isRecording, startRecording, stopRecording, volume } = useAudioStream({
    onAudioData: handleAudioData,
    onInterrupt: handleInterrupt,
    isBotSpeaking: state === "speaking",
  });

  // Handle Mute / Session Toggle
  const toggleSession = async () => {
    initAudio(); // Warm up Web Audio context on user gesture
    
    if (isMuted) {
      // Unmute/Connect
      setIsMuted(false);
      connect();
      // Start recording immediately
      await startRecording();
    } else {
      // Mute/Disconnect
      setIsMuted(true);
      stopRecording();
      flushAudio();
      disconnect();
      setState("idle");
      onStatusChange("idle");
    }
  };

  // Sync settings voice configuration down to backend session if active
  useEffect(() => {
    if (isConnected && !isMuted) {
      sendJSON({
        type: "config",
        voice: activeVoice,
      });
    }
  }, [activeVoice, isConnected, isMuted, sendJSON]);

  // Render mic status colors
  const getMicColor = () => {
    if (isMuted) return "bg-slate-800 text-slate-500 border-slate-700/50 hover:bg-slate-700/60";
    if (state === "listening") return "bg-emerald-600 text-white animate-pulse-green border-emerald-500";
    if (state === "processing") return "bg-amber-600 text-white animate-pulse-amber border-amber-500";
    if (state === "speaking") return "bg-cyan-600 text-white animate-pulse-cyan border-cyan-500";
    return "bg-slate-700 text-slate-200 border-slate-600";
  };

  return (
    <div className="glass rounded-2xl p-4 flex flex-col md:flex-row items-center gap-4 justify-between w-full shadow-2xl relative overflow-hidden border border-slate-800/80">
      
      {/* Visual background gradient glow based on state */}
      <div className={`absolute top-0 left-0 right-0 h-1 transition-colors duration-500
        ${isMuted ? "bg-slate-800" : ""}
        ${state === "listening" ? "bg-emerald-500" : ""}
        ${state === "processing" ? "bg-amber-500" : ""}
        ${state === "speaking" ? "bg-cyan-500" : ""}
      `} />

      <div className="flex items-center gap-3">
        {/* Pulsing Trigger Mic Button */}
        <button
          onClick={toggleSession}
          className={`w-14 h-14 rounded-full flex items-center justify-center border-2 transition-all duration-300 shadow-lg ${getMicColor()}`}
          aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <div className="flex flex-col">
          <span className="text-xs font-semibold text-slate-400 font-mono">STATUS INDICATOR</span>
          <span className="text-sm font-semibold capitalize text-slate-200 mt-0.5">
            {isMuted ? "Session Disconnected" : `Assistant: ${state}`}
          </span>
        </div>
      </div>

      {/* Real-time wave visualizer */}
      <div className="flex-1 max-w-sm w-full">
        <AudioVisualizer volume={volume} state={isMuted ? "idle" : state} />
      </div>

      {/* Settings section */}
      <div className="flex items-center gap-4">
        <div className="flex flex-col items-end">
          <span className="text-[10px] font-semibold text-slate-500 font-mono">TTS GENERATOR</span>
          <select
            value={activeVoice}
            onChange={(e) => setActiveVoice(e.target.value)}
            disabled={!isMuted}
            className="bg-slate-900 border border-slate-800 text-slate-300 text-xs rounded-lg px-2.5 py-1 mt-1 focus:ring-cyan-500 focus:border-cyan-500 outline-none cursor-pointer"
          >
            <option value="af_heart">Kokoro (Heart 👩)</option>
            <option value="af_bella">Kokoro (Bella 👩)</option>
            <option value="am_adam">Kokoro (Adam 👨)</option>
          </select>
        </div>
      </div>
    </div>
  );
};
