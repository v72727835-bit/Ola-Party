import { View, type ViewStyle } from 'react-native';
let VideoView: any = null;
try { VideoView = require('@livekit/react-native').VideoView; } catch { VideoView = null; }
export function VideoTile({ track, style, mirror }: { track?: any; style?: ViewStyle; mirror?: boolean }) {
  if (!track || !VideoView) return <View style={[{ backgroundColor: '#000' }, style]} />;
  return <VideoView videoTrack={track} style={[{ backgroundColor: '#000' }, style]} objectFit="cover" mirror={mirror} />;
}
