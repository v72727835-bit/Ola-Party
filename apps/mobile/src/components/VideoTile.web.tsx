import { useEffect, useRef } from 'react';
import { View, type ViewStyle } from 'react-native';
export function VideoTile({ track, style, mirror }: { track?: any; style?: ViewStyle; mirror?: boolean }) {
  const host = useRef<any>(null);
  useEffect(() => {
    const node = host.current as HTMLElement | null; if (!node || !track) return;
    const el = track.attach() as HTMLVideoElement;
    el.muted = true; el.playsInline = true; el.autoplay = true;
    Object.assign(el.style, { width: '100%', height: '100%', objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : '', display: 'block' });
    node.appendChild(el);
    return () => { track.detach(el); el.remove(); };
  }, [track, mirror]);
  return <View ref={host} style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]} />;
}
