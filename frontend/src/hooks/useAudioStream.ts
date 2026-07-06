import { useEffect, useRef, useState, useCallback } from "react";

interface UseAudioStreamOptions {
  onAudioData: (pcmBuffer: ArrayBuffer) => void;
  onInterrupt: () => void;
  isBotSpeaking: boolean;
  bargeInThreshold?: number; // RMS volume threshold
}

export function useAudioStream({
  onAudioData,
  onInterrupt,
  isBotSpeaking,
  bargeInThreshold = 0.03,
}: UseAudioStreamOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [volume, setVolume] = useState(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Helper to downsample Float32 to 16kHz and convert to Int16 PCM
  const processFloat32Buffer = useCallback((float32Array: Float32Array, inputSampleRate: number) => {
    const targetSampleRate = 16000;
    
    // 1. Calculate downsampling ratio
    const sampleRateRatio = inputSampleRate / targetSampleRate;
    const newLength = Math.round(float32Array.length / sampleRateRatio);
    const resultBuffer = new Float32Array(newLength);
    
    // Linear interpolation downsampling
    for (let i = 0; i < newLength; i++) {
      const index = i * sampleRateRatio;
      const indexFloor = Math.floor(index);
      const indexCeil = Math.min(float32Array.length - 1, indexFloor + 1);
      const weight = index - indexFloor;
      resultBuffer[i] = (1 - weight) * float32Array[indexFloor] + weight * float32Array[indexCeil];
    }

    // 2. Compute volume (RMS)
    let sum = 0;
    for (let i = 0; i < resultBuffer.length; i++) {
      sum += resultBuffer[i] * resultBuffer[i];
    }
    const rms = Math.sqrt(sum / resultBuffer.length);
    setVolume(rms);

    // 3. Barge-In detection
    if (rms > bargeInThreshold && isBotSpeaking) {
      console.log(`Barge-in detected! Volume: ${rms.toFixed(4)} > Threshold: ${bargeInThreshold}`);
      onInterrupt();
    }

    // 4. Convert downsampled Float32 Array to 16-bit Int16 Buffer
    const int16Buffer = new Int16Array(resultBuffer.length);
    for (let i = 0; i < resultBuffer.length; i++) {
      // Clamp float between [-1.0, 1.0] and scale to 16-bit bounds
      const s = Math.max(-1, Math.min(1, resultBuffer[i]));
      int16Buffer[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }

    return int16Buffer.buffer;
  }, [isBotSpeaking, bargeInThreshold, onInterrupt]);

  const startRecording = useCallback(async () => {
    if (isRecording) return;

    try {
      // 1. Capture user microphone
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
      });
      mediaStreamRef.current = stream;

      // 2. Initialize AudioContext
      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioCtx;

      // 3. Add the AudioWorklet module
      await audioCtx.audioWorklet.addModule("/audio-processor.js");

      // 4. Create nodes and wire up
      const source = audioCtx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;

      const workletNode = new AudioWorkletNode(audioCtx, "audio-recorder-processor");
      workletNodeRef.current = workletNode;

      // Handle raw buffer data from the worklet thread
      workletNode.port.onmessage = (event) => {
        const rawFloat32 = event.data; // Float32Array
        const inputSampleRate = audioCtx.sampleRate;
        const pcmData = processFloat32Buffer(rawFloat32, inputSampleRate);
        onAudioData(pcmData);
      };

      source.connect(workletNode);
      workletNode.connect(audioCtx.destination); // Required on some browsers to run

      setIsRecording(true);
      console.log("Audio streaming started");
    } catch (err) {
      console.error("Failed to start audio streaming:", err);
      alert("Microphone access is required for voice chat.");
    }
  }, [isRecording, onAudioData, processFloat32Buffer]);

  const stopRecording = useCallback(() => {
    if (!isRecording) return;

    // Disconnect Nodes
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }

    // Stop Media tracks
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    // Close AudioContext
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    setIsRecording(false);
    setVolume(0);
    console.log("Audio streaming stopped");
  }, [isRecording]);

  useEffect(() => {
    return () => {
      // Clean up when unmounting
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  return {
    isRecording,
    startRecording,
    stopRecording,
    volume,
  };
}
