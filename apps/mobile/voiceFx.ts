// Type entry for the platform files voiceFx.web.ts and voiceFx.native.ts.
import type { VoiceFx } from './voiceFxTypes';
export { VOICES } from './voiceFxTypes';
export const voiceFxSupported = false;
export function makeVoiceProcessor(_fx: VoiceFx): any { return null; }
