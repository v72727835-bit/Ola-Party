// Native alpha MP4 player is switched off for now: the Skia + Reanimated player made the Android app close on start.
// Big gifts use the drawn full-screen show on phones until a player is tested on a real device.
import type React from 'react';

export const alphaVideoSupported = false;
export function AlphaVideo(_: { uri: string; width: number; height: number; onEnd: () => void }): React.ReactElement | null { return null; }
