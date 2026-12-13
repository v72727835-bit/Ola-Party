// On Android/iOS the live audio goes through native WebRTC, which has no hook for changing the voice yet, so the voice
// changer is only applied in the web app. The panel still shows, and says so.
import type { VoiceFx } from './voiceFxTypes';
export { VOICES } from './voiceFxTypes';
export const voiceFxSupported = false;
export function makeVoiceProcessor(_fx: VoiceFx): any { return null; }
