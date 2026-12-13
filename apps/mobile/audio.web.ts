import { Room, RoomEvent, Track, type LocalAudioTrack } from 'livekit-client';
import { makeVoiceProcessor } from './voiceFx.web';
import type { VoiceFx } from './voiceFxTypes';
export type AudioConnection = { disconnect: () => Promise<void>; setMicrophone: (enabled: boolean) => Promise<void>; setVoice: (fx: string) => Promise<void> };
export async function connectAudio(url: string, token: string, onDisconnected: () => void): Promise<AudioConnection> {
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const audio = new Set<HTMLMediaElement>();
  room.on(RoomEvent.TrackSubscribed, track => {
    if (track.kind !== Track.Kind.Audio) return;
    const element = track.attach(); element.style.display = 'none'; document.body.appendChild(element); audio.add(element);
  });
  room.on(RoomEvent.TrackUnsubscribed, track => { track.detach().forEach(element => { audio.delete(element); element.remove(); }); });
  let voice: VoiceFx = 'original';
  const applyVoice = async () => { const t = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track as LocalAudioTrack | undefined; if (!t) return; if (voice === 'original') await t.stopProcessor(); else await t.setProcessor(makeVoiceProcessor(voice)); };
  const cleanup = () => { audio.forEach(element => element.remove()); audio.clear(); };
  room.on(RoomEvent.Disconnected, () => { cleanup(); onDisconnected(); });
  try { await room.connect(url, token); await room.startAudio(); }
  catch (error) { cleanup(); await room.disconnect(); throw error; }
  return {
    disconnect: async () => { await room.disconnect(); cleanup(); },
    setMicrophone: async enabled => { await room.localParticipant.setMicrophoneEnabled(enabled); if (enabled) await applyVoice(); },
    setVoice: async fx => { voice = fx as VoiceFx; await applyVoice(); },
  };
}
