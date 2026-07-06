import React, { useEffect, useRef } from "react";

interface AudioVisualizerProps {
  volume: number; // Volume level between [0, 1]
  state: "listening" | "processing" | "speaking" | "idle";
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ volume, state }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const phaseRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Handle high DPI retina screens
    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    const draw = () => {
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;

      // Clear with radial overlay color
      ctx.clearRect(0, 0, width, height);

      // Color mapping by state
      let strokeColor = "rgba(100, 116, 139, 0.4)"; // Muted Gray
      let waveCount = 3;
      let frequency = 0.05;
      let ampMultiplier = 30;

      if (state === "listening") {
        strokeColor = "rgba(34, 197, 94, 0.75)"; // Green (User speaking)
        waveCount = 4;
        frequency = 0.08 + volume * 0.1;
        ampMultiplier = 15 + volume * 150;
      } else if (state === "processing") {
        strokeColor = "rgba(245, 158, 11, 0.8)"; // Amber (Thinking)
        waveCount = 5;
        frequency = 0.12;
        ampMultiplier = 20;
      } else if (state === "speaking") {
        strokeColor = "rgba(34, 211, 238, 0.85)"; // Cyan (Bot speaking)
        waveCount = 4;
        // Mock a natural speaking volume oscillation if volume is not piped directly from playback context
        const speakOsc = 0.2 + Math.abs(Math.sin(Date.now() / 150)) * 0.6;
        frequency = 0.06;
        ampMultiplier = 10 + speakOsc * 60;
      }

      // Draw multi-layered sine waves
      ctx.lineWidth = 1.5;
      phaseRef.current += 0.04;

      for (let w = 0; w < waveCount; w++) {
        ctx.beginPath();
        const opacity = (waveCount - w) / waveCount;
        ctx.strokeStyle = strokeColor.replace(/[\d.]+\)$/, `${opacity * 0.75})`);
        ctx.lineWidth = w === 0 ? 2.5 : 1.2;

        const offset = w * 2.5;

        for (let x = 0; x < width; x++) {
          // Attenuate sine wave at boundaries to fade out smoothly at edges
          const edgeAttenuation = Math.sin((x / width) * Math.PI);
          
          const angle = (x * frequency) + phaseRef.current + offset;
          const y = (height / 2) + Math.sin(angle) * ampMultiplier * edgeAttenuation;

          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }

      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      cancelAnimationFrame(animationRef.current);
    };
  }, [volume, state]);

  return (
    <div className="w-full h-12 flex items-center justify-center bg-slate-950/20 rounded-xl overflow-hidden px-4">
      <canvas ref={canvasRef} className="w-full h-full max-w-md opacity-85" />
    </div>
  );
};
