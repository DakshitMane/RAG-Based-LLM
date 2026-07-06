import { useRef, useCallback, useEffect } from "react";

export function useAudioPlayback() {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const initAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      // Kokoro TTS output is 24000 Hz, mono
      audioCtxRef.current = new AudioContext({ sampleRate: 24000 });
      nextPlayTimeRef.current = 0;
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
  }, []);

  const flush = useCallback(() => {
    console.log("Flushing playback audio buffers");
    
    // Stop all playing nodes
    activeSourcesRef.current.forEach((source) => {
      try {
        source.stop();
        source.disconnect();
      } catch (err) {
        // Source might have already stopped
      }
    });
    activeSourcesRef.current = [];
    
    // Reset timeline schedule
    nextPlayTimeRef.current = 0;
  }, []);

  const playPCMChunk = useCallback((arrayBuffer: ArrayBuffer) => {
    initAudio();
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    // 1. Convert Int16 PCM to Float32 array
    const int16Array = new Int16Array(arrayBuffer);
    const float32Array = new Float32Array(int16Array.length);
    for (let i = 0; i < int16Array.length; i++) {
      float32Array[i] = int16Array[i] / 32768.0;
    }

    // 2. Create AudioBuffer (Mono, 24000Hz)
    const audioBuffer = ctx.createBuffer(1, float32Array.length, 24000);
    audioBuffer.getChannelData(0).set(float32Array);

    // 3. Create Source Node
    const sourceNode = ctx.createBufferNode ? (ctx as any).createBufferNode() : ctx.createBufferSource();
    sourceNode.buffer = audioBuffer;
    sourceNode.connect(ctx.destination);

    // 4. Schedule playback timeline
    const currentTime = ctx.currentTime;
    let startTime = nextPlayTimeRef.current;

    // If schedule gap is too long or nextPlayTime is in the past, align with currentTime
    if (startTime < currentTime) {
      startTime = currentTime + 0.05; // Short padding buffer to avoid crackle
    }

    sourceNode.start(startTime);
    nextPlayTimeRef.current = startTime + audioBuffer.duration;

    // Add source node reference for cancellation
    activeSourcesRef.current.push(sourceNode);

    // Clean up finished sources from tracker array
    sourceNode.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== sourceNode);
    };
  }, [initAudio]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
      }
    };
  }, []);

  return {
    playPCMChunk,
    flush,
    initAudio,
  };
}
