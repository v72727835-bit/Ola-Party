import Constants from 'expo-constants';
export type VideoTracks = Record<string, any>;
export type AudioConnection = { disconnect: () => Promise<void>; setMicrophone: (enabled: boolean) => Promise<void>; setVoice: (fx: string) => Promise<void>; setCamera: (enabled: boolean) => Promise<void> };
let registered = false;
export async function connectAudio(url: string, token: string, onDisconnected: () => void, onVideo?: (tracks: VideoTracks) => void): Promise<AudioConnection> {
  if (Constants.executionEnvironment === 'storeClient') throw new Error('Live audio needs the Party App development build; Expo Go does not include WebRTC. Run an Android/iOS development build or use the web preview.');
  const { AudioSession, registerGlobals } = await import('@livekit/react-native');
  if (!registered) { registerGlobals(); registered = true; }
  const { Room, RoomEvent, Track } = await import('livekit-client');
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const videos: VideoTracks = {};
  const pushVideo = () => onVideo?.({ ...videos });
  room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => { if (track.kind === Track.Kind.Video) { videos[participant.identity] = track; pushVideo(); } });
  room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => { if (track.kind === Track.Kind.Video && videos[participant.identity] === track) { delete videos[participant.identity]; pushVideo(); } });
  room.on(RoomEvent.LocalTrackPublished, pub => { if (pub.track?.kind === Track.Kind.Video) { videos[room.localParticipant.identity] = pub.track; pushVideo(); } });
  room.on(RoomEvent.LocalTrackUnpublished, pub => { if (pub.kind === Track.Kind.Video) { delete videos[room.localParticipant.identity]; pushVideo(); } });
  await AudioSession.startAudioSession();
  let stopped = false;
  const cleanup = async () => { if (stopped) return; stopped = true; for (const k of Object.keys(videos)) delete videos[k]; pushVideo(); await AudioSession.stopAudioSession(); };
  room.on(RoomEvent.Disconnected, () => { void cleanup(); onDisconnected(); });
  try { await room.connect(url, token); }
  catch (error) { await room.disconnect(); await cleanup(); throw error; }
  return {
    disconnect: async () => { await room.disconnect(); await cleanup(); },
    setMicrophone: async enabled => { await room.localParticipant.setMicrophoneEnabled(enabled); },
    setVoice: async () => {},
    setCamera: async enabled => { await room.localParticipant.setCameraEnabled(enabled); },
  };
}
