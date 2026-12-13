import { Room, RoomEvent, Track, type LocalAudioTrack } from 'livekit-client';
import { makeVoiceProcessor } from './voiceFx.web';
import type { VoiceFx } from './voiceFxTypes';
export type VideoTracks = Record<string, any>;
export type AudioConnection = { disconnect: () => Promise<void>; setMicrophone: (enabled: boolean) => Promise<void>; setVoice: (fx: string) => Promise<void>; setCamera: (enabled: boolean) => Promise<void> };
export async function connectAudio(url: string, token: string, onDisconnected: () => void, onVideo?: (tracks: VideoTracks) => void): Promise<AudioConnection> {
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const audio = new Set<HTMLMediaElement>();
  const videos: VideoTracks = {};
  const pushVideo = () => onVideo?.({ ...videos });
  room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
    if (track.kind === Track.Kind.Video) { videos[participant.identity] = track; pushVideo(); return; }
    if (track.kind !== Track.Kind.Audio) return;
    const element = track.attach(); element.style.display = 'none'; document.body.appendChild(element); audio.add(element);
  });
  room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => {
    if (track.kind === Track.Kind.Video) { if (videos[participant.identity] === track) { delete videos[participant.identity]; pushVideo(); } return; }
    track.detach().forEach(element => { audio.delete(element); element.remove(); });
  });
  room.on(RoomEvent.LocalTrackPublished, pub => { if (pub.track?.kind === Track.Kind.Video) { videos[room.localParticipant.identity] = pub.track; pushVideo(); } });
  room.on(RoomEvent.LocalTrackUnpublished, pub => { if (pub.kind === Track.Kind.Video) { delete videos[room.localParticipant.identity]; pushVideo(); } });
  let voice: VoiceFx = 'original';
  const applyVoice = async () => { const t = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track as LocalAudioTrack | undefined; if (!t) return; if (voice === 'original') await t.stopProcessor(); else await t.setProcessor(makeVoiceProcessor(voice)); };
  const cleanup = () => { audio.forEach(element => element.remove()); audio.clear(); for (const k of Object.keys(videos)) delete videos[k]; pushVideo(); };
  room.on(RoomEvent.Disconnected, () => { cleanup(); onDisconnected(); });
  try { await room.connect(url, token); await room.startAudio(); }
  catch (error) { cleanup(); await room.disconnect(); throw error; }
  return {
    disconnect: async () => { await room.disconnect(); cleanup(); },
    setMicrophone: async enabled => { await room.localParticipant.setMicrophoneEnabled(enabled); if (enabled) await applyVoice(); },
    setVoice: async fx => { voice = fx as VoiceFx; await applyVoice(); },
    setCamera: async enabled => { await room.localParticipant.setCameraEnabled(enabled, { resolution: { width: 640, height: 480, frameRate: 24 } }); },
  };
}
