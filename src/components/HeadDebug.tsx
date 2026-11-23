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
        // obraz jak w lustrze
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
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [head, videoRef]);

  return <canvas ref={canvasRef} width={200} height={150} className="camera-preview" />;
}