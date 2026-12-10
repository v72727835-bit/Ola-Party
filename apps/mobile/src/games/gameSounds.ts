// Game sound effects. The sounds are our own (made by scripts/make-game-sounds.py).
import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Item } from '../types';

const SOURCES = {
  open: require('../../assets/sounds/open.wav'),
  dice: require('../../assets/sounds/dice.wav'),
  move: require('../../assets/sounds/move.wav'),
  capture: require('../../assets/sounds/capture.wav'),
  home: require('../../assets/sounds/home.wav'),
  turn: require('../../assets/sounds/turn.wav'),
  win: require('../../assets/sounds/win.wav'),
  lose: require('../../assets/sounds/lose.wav'),
  card: require('../../assets/sounds/card.wav'),
  hop: require('../../assets/sounds/hop.wav'),
  back: require('../../assets/sounds/back.wav'),
};
/** Time one Ludo token takes to step one square. The board animation and the hop ticks share it. */
export const HOP_MS = 150;
/** How many squares a Ludo move walks (leaving the yard is one step). */
export const ludoSteps = (from: number, to: number) => (from < 0 ? 1 : Math.max(1, to - from));
export type Sfx = keyof typeof SOURCES;

const players: Partial<Record<Sfx, AudioPlayer>> = {};
let enabled = true;
const KEY = 'game-sounds-off';

/** Plays a sound effect from the start. Never throws: a missing audio device must not break the game. */
export function playSfx(name: Sfx, delayMs = 0) {
  if (!enabled) return;
  const go = () => { try { const p = (players[name] ??= createAudioPlayer(SOURCES[name])); p.volume = name === 'turn' ? .7 : name === 'hop' ? .6 : 1; p.seekTo(0).catch(() => {}); p.play(); } catch {} };
  if (delayMs) setTimeout(go, delayMs); else go();
}

/** Watches the open game and plays the right sound for each change. Also owns the sound on/off switch. */
export function useGameSounds(game: Item | null, page: string, me?: string) {
  const [soundOn, setSoundOn] = useState(true);
  const prev = useRef<Item | null>(null);
  const opened = useRef<string | null>(null);
  useEffect(() => { AsyncStorage.getItem(KEY).then(v => { enabled = v !== '1'; setSoundOn(enabled); }).catch(() => {}); }, []);
  const toggleSound = () => { enabled = !enabled; setSoundOn(enabled); AsyncStorage.setItem(KEY, enabled ? '0' : '1').catch(() => {}); if (enabled) playSfx('move'); };

  useEffect(() => {
    const g = page === 'game' ? game : null;
    if (!g) { prev.current = null; if (page !== 'game') opened.current = null; return; }
    const p = prev.current && prev.current.id === g.id ? prev.current : null;
    prev.current = g;
    if (opened.current !== g.id) { opened.current = g.id; playSfx('open'); return; }
    if (!p) return;
    const ended = p.status !== 'finished' && g.status === 'finished';
    const inGame = (g.playerIds || []).includes(me);
    if (g.type === 'ludo') {
      let wait = 0;
      if ((g.rolls || 0) > (p.rolls || 0)) { playSfx('dice'); wait = 380; }
      const mv = g.lastMove;
      if (mv && mv.at !== p.lastMove?.at) {
        // One tick per square while the token walks, then the landing: a plain tok, the capture knock, or the home chime.
        const steps = ludoSteps(mv.from, mv.to);
        for (let k = 0; k < steps - 1; k++) playSfx('hop', wait + k * HOP_MS);
        wait += (steps - 1) * HOP_MS;
        playSfx(mv.captured ? 'capture' : mv.to === 56 ? 'home' : 'move', wait); wait += 260;
        // A captured token runs back to its yard.
        if (mv.captured) { playSfx('back', wait); wait += 650; }
      }
      // Everyone at the table hears the win; a player who lost hears the losing notes instead.
      if (ended) { if (!g.cancelled) playSfx(inGame && g.winnerId !== me ? 'lose' : 'win', wait + 200); return; }
      if (p.status === 'waiting' && g.status === 'playing') { playSfx('dice'); return; }
      if (g.status === 'playing' && g.turn === me && g.phase === 'roll' && (p.turn !== me || p.phase !== 'roll')) playSfx('turn', wait + 150);
      return;
    }
    if (g.type === 'uno') {
      if ((g.log?.[0] || '') !== (p.log?.[0] || '')) playSfx('card');
      if (ended && inGame) playSfx(g.winnerId === me ? 'win' : 'lose', 250);
      else if (g.status === 'playing' && g.turn === me && p.turn !== me) playSfx('turn', 200);
      return;
    }
    // Tic-tac-toe, Connect Four and anything with a board.
    if (JSON.stringify(g.board) !== JSON.stringify(p.board)) playSfx('move');
    if (ended && inGame) playSfx(g.winnerId === me ? 'win' : 'lose', 200);
  }, [game, page, me]);

  return { soundOn, toggleSound };
}
