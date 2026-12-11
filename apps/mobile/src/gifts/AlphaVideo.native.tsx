// Plays an "alpha MP4": the left half of each frame is the colour, the right half is the transparency mask.
// A small Skia shader joins the two halves, so the effect sits on top of the room with real see-through glow.
import React, { useEffect, useRef } from 'react';
import { Canvas, Fill, ImageShader, Shader, Skia, useVideo } from '@shopify/react-native-skia';
import { runOnJS, useAnimatedReaction, useDerivedValue } from 'react-native-reanimated';

const effect = Skia.RuntimeEffect.Make(`
uniform shader video;
uniform float2 view;   // canvas size
uniform float2 half;   // size of one half of the video (the visible effect)
half4 main(float2 p) {
  float s = min(view.x / half.x, view.y / half.y);
  float2 q = (p - (view - half * s) * 0.5) / s;
  if (q.x < 0.0 || q.y < 0.0 || q.x >= half.x || q.y >= half.y) return half4(0.0);
  half3 rgb = video.eval(q).rgb;
  half a = video.eval(q + float2(half.x, 0.0)).r;
  return half4(rgb * a, a);
}`)!;

export const alphaVideoSupported = !!effect;

export function AlphaVideo({ uri, width, height, onEnd }: { uri: string; width: number; height: number; onEnd: () => void }) {
  const { currentFrame, currentTime, duration, size } = useVideo(uri, { looping: false, paused: false, volume: 0 });
  const ended = useRef(false);
  const finish = () => { if (!ended.current) { ended.current = true; onEnd(); } };
  useAnimatedReaction(() => currentTime.value, t => { if (duration > 0 && t >= duration - 0.08) runOnJS(finish)(); }, [duration]);
  // Safety net: never hold the stage longer than the video (or 12 s if the file could not be read).
  useEffect(() => { const id = setTimeout(finish, duration > 0 ? duration * 1000 + 600 : 12000); return () => clearTimeout(id); }, [duration]);
  const uniforms = useDerivedValue(() => ({ view: [width, height], half: [Math.max(1, size.width / 2), Math.max(1, size.height)] }), [width, height, size]);
  return <Canvas style={{ width, height }} pointerEvents="none">
    <Fill><Shader source={effect} uniforms={uniforms}><ImageShader image={currentFrame} /></Shader></Fill>
  </Canvas>;
}
