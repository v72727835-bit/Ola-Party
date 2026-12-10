// Gift sounds (our own, made by scripts/make-gift-sounds.py). Shares the game-sounds on/off switch.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
const SOURCES = { gift: require('../../assets/sounds/gift.wav'), fly: require('../../assets/sounds/gift-fly.wav'), grand: require('../../assets/sounds/gift-grand.wav') };
export type GiftSfx = keyof typeof SOURCES;
const players: Partial<Record<GiftSfx, AudioPlayer>> = {};
let muted = false;
AsyncStorage.getItem('game-sounds-off').then(v => { muted = v === '1' || v === 'true'; }).catch(() => {});
export function playGiftSound(name: GiftSfx) {
  if (muted) return;
  try { const p = (players[name] ??= createAudioPlayer(SOURCES[name])); p.volume = name === 'grand' ? .9 : .75; p.seekTo(0).catch(() => {}); p.play(); } catch {}
}
