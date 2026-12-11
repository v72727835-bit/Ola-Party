// Web version of the alpha MP4 player: an off-screen <video> drawn into a canvas, joining the colour half and the mask half.
import React, { useEffect, useRef } from 'react';

export const alphaVideoSupported = typeof document !== 'undefined';

export function AlphaVideo({ uri, width, height, onEnd }: { uri: string; width: number; height: number; onEnd: () => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const video = document.createElement('video');
    video.src = uri; video.muted = true; video.playsInline = true; video.crossOrigin = 'anonymous';
    const work = document.createElement('canvas'); const wctx = work.getContext('2d', { willReadFrequently: true })!;
    let raf = 0; let done = false;
    const finish = () => { if (!done) { done = true; cancelAnimationFrame(raf); onEnd(); } };
    const draw = () => {
      const c = canvas.current; const vw = video.videoWidth / 2; const vh = video.videoHeight;
      if (c && vw > 0) {
        if (work.width !== vw * 2) { work.width = vw * 2; work.height = vh; }
        wctx.drawImage(video, 0, 0);
        const color = wctx.getImageData(0, 0, vw, vh); const mask = wctx.getImageData(vw, 0, vw, vh);
        for (let i = 0; i < color.data.length; i += 4) color.data[i + 3] = mask.data[i];
        const scale = Math.min(width / vw, height / vh); const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        wctx.putImageData(color, 0, 0);
        ctx.drawImage(work, 0, 0, vw, vh, (width - vw * scale) / 2, (height - vh * scale) / 2, vw * scale, vh * scale);
      }
      if (!video.ended) raf = requestAnimationFrame(draw);
    };
    video.addEventListener('ended', finish); video.addEventListener('error', finish);
    video.play().then(() => { raf = requestAnimationFrame(draw); }).catch(finish);
    const guard = setTimeout(finish, 12000);
    return () => { done = true; cancelAnimationFrame(raf); clearTimeout(guard); video.pause(); video.removeAttribute('src'); video.load(); };
  }, [uri, width, height]);
  return <canvas ref={canvas} width={width} height={height} style={{ width, height, pointerEvents: 'none' }} />;
}
