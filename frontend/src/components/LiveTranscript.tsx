import React, { useEffect, useRef } from "react";
import { Mic, Bot } from "lucide-react";

export interface Message {
  role: "user" | "assistant";
  text: string;
  is_final?: boolean;
}

interface LiveTranscriptProps {
  messages: Message[];
  isProcessing: boolean;
}

export const LiveTranscript: React.FC<LiveTranscriptProps> = ({ messages, isProcessing }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom whenever messages or status changes
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isProcessing]);

  return (
    <div className="flex flex-col h-full bg-slate-950/45 border border-slate-900/80 rounded-2xl p-4 overflow-hidden flex-1">
      <div className="flex items-center gap-2 mb-3 pb-3 border-b border-slate-900/60 flex-shrink-0">
        <Bot className="w-5 h-5 text-cyan-400" />
        <h3 className="font-semibold text-slate-200">Conversation Stream</h3>
        <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping ml-1" />
        <span className="text-[10px] text-slate-500 font-mono">LIVE SYNC</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1 min-h-[300px]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <div className="w-16 h-16 rounded-full bg-slate-900/50 border border-slate-800 flex items-center justify-center mb-4 text-slate-500">
              <Mic className="w-6 h-6 animate-pulse" />
            </div>
            <p className="text-sm font-medium text-slate-400">Voice Conversation Canvas</p>
            <p className="text-xs text-slate-500 mt-2 max-w-[280px]">
              Tap the microphone to start talking. Chat about documents or ask questions hands-free.
            </p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={index}
                className={`flex gap-3 max-w-[85%] ${
                  isUser ? "ml-auto flex-row-reverse" : "mr-auto"
                }`}
              >
                {/* Avatar Icon */}
                <div
                  className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center border text-xs
                    ${
                      isUser
                        ? "bg-cyan-950 border-cyan-800/50 text-cyan-400"
                        : "bg-slate-900 border-slate-800 text-slate-300"
                    }
                  `}
                >
                  {isUser ? <Mic className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                </div>

                {/* Speech Bubble */}
                <div
                  className={`rounded-2xl px-4 py-3 text-sm shadow-md transition-all duration-200 leading-relaxed
                    ${
                      isUser
                        ? "bg-gradient-to-br from-cyan-900/50 to-slate-950 border border-cyan-800/35 text-slate-200 rounded-tr-none"
                        : "glass text-slate-200 border-slate-800 rounded-tl-none"
                    }
                    ${!msg.is_final ? "opacity-75" : ""}
                  `}
                >
                  <p>{msg.text}</p>
                </div>
              </div>
            );
          })
        )}

        {/* System Processing Indicator */}
        {isProcessing && (
          <div className="flex gap-3 max-w-[80%] mr-auto items-center animate-[fade-in_0.3s_ease]">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300">
              <Bot className="w-3.5 h-3.5 animate-bounce" />
            </div>
            <div className="glass rounded-2xl rounded-tl-none px-4 py-3 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        <div ref={scrollRef} />
      </div>
    </div>
  );
};
