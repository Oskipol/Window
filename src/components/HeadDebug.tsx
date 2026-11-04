import { useEffect, useRef } from "react";
import type { Head } from "../hooks/useHeadTracking";

type Props = {
  head: { current: Head };
  videoRef: { current: HTMLVideoElement | null };
};

export default function HeadDebug({ head, videoRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      const v = videoRef.current;
      if (c && v && v.readyState >= 2) {
        const ctx = c.getContext("2d")!;
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(v, -c.width, 0, c.width, c.height);
        ctx.restore();

        const h = head.current;
        ctx.fillStyle = "#ff3b30";
        for (const [ex, ey] of h.eyes) {
          ctx.beginPath();
          ctx.arc((1 - ex) * c.width, ey * c.height, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(0, c.height - 22, c.width, 22);
        ctx.fillStyle = "#fff";
        ctx.font = "12px monospace";
        ctx.fillText(
          h.detected
            ? `x ${h.x.toFixed(1)}  y ${h.y.toFixed(1)}  z ${h.z.toFixed(1)} cm`
            : "brak twarzy",
          6,
          c.height - 7,
        );
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [head, videoRef]);

  return (
    <canvas
      ref={canvasRef}
      width={240}
      height={180}
      style={{
        position: "fixed", right: 16, bottom: 16,
        borderRadius: 8, border: "1px solid rgba(255,255,255,0.2)",
      }}
    />
  );
}