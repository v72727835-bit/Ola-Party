import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Item } from '../types';
import { diceLook, tokenLook } from './ludoSkins';
type MIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

// Printed-ink colours of a card Ludo board, slightly muted so they read like ink on board, not screen neon.
export const LUDO: Record<string, string> = { red: '#C8323C', green: '#1F8A4D', yellow: '#E2A40B', blue: '#2463B5' };
export const LUDO_SOFT: Record<string, string> = { red: '#F6D9D6', green: '#D6EDDC', yellow: '#F8E9BF', blue: '#D5E2F4' };
/** The table the board sits on: birch board, walnut frame, brown ink, green felt dice tray. */
export const TABLE = { board: '#F4E7CC', ink: '#2B1D14', wood: '#8A5530', woodLight: '#B57A48', felt: '#1F4D3A', feltDark: '#173B2C' };
/** Mixes a hex colour toward black (amount < 0) or white (amount > 0). */
export const shade = (hex: string, amount: number) => { const n = parseInt(hex.slice(1), 16); const t = amount < 0 ? 0 : 255; const a = Math.abs(amount); const ch = (v: number) => Math.round(v + (t - v) * a); return `rgb(${ch(n >> 16)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`; };
const native = Platform.OS !== 'web';
export const L_OFFSET: Record<string, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
export const L_SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
export const L_TRACK: [number, number][] = [[6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0]];
export const L_HOMECOL: Record<string, [number, number][]> = { red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] };
export const L_YARD: Record<string, [number, number]> = { red: [0, 0], green: [0, 9], yellow: [9, 9], blue: [9, 0] };
export const L_FINISH: Record<string, [number, number]> = { red: [7, 6.3], green: [6.3, 7], yellow: [7, 7.7], blue: [7.7, 7] };
export const ludoLegal = (g: Item, id: string, dice: number) => ((g.tokens?.[id] || []) as number[]).map((p, i) => ((p === -1 && dice === 6) || (p >= 0 && p + dice <= 56) ? i : -1)).filter(i => i >= 0);
export const ludoCell = (color: string, pos: number, i: number): [number, number] => {
  if (pos === -1) { const [r, cc] = L_YARD[color]; return [r + 1.5 + (i >= 2 ? 2 : 0), cc + 1.5 + (i % 2 ? 2 : 0)]; }
  if (pos <= 50) return L_TRACK[(pos + L_OFFSET[color]) % 52];
  if (pos <= 55) return L_HOMECOL[color][pos - 51];
  return L_FINISH[color];
};

export function Dice({ value, rolling, size = 64, skin }: { value?: number | null; rolling?: boolean; size?: number; skin?: string }) {
  const look = diceLook(skin);
  const spin = useRef(new Animated.Value(1)).current;
  // A short tumble when a new value lands. Nothing moves while the dice sits still.
  useEffect(() => { if (!value) return; spin.setValue(0); Animated.timing(spin, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start(); }, [value, rolling]);
  const pips: Record<number, [number, number][]> = { 1: [[1, 1]], 2: [[0, 2], [2, 0]], 3: [[0, 2], [1, 1], [2, 0]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]], 6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]] };
  const inset = Math.max(2, size * .045); const face = size - inset * 2;
  const d = face * (value === 1 ? .24 : .17); const pad = face * .18; const step = (face - pad * 2 - d) / 2;
  return <Animated.View style={{ width: size, height: size, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['-70deg', '0deg'] }) }, { scale: spin.interpolate({ inputRange: [0, .6, 1], outputRange: [.86, 1.06, 1] }) }] }}>
    <View style={{ position: 'absolute', left: size * .06, right: size * .06, bottom: -size * .07, height: size * .2, borderRadius: size, backgroundColor: 'rgba(0,0,0,.28)' }} />
    <View style={{ flex: 1, borderRadius: size * .2, backgroundColor: look.border, padding: inset }}>
      <View style={{ flex: 1, borderRadius: size * .16, backgroundColor: look.face, borderBottomWidth: inset * .8, borderBottomColor: 'rgba(0,0,0,.08)' }}>
        {(pips[value || 0] || []).map(([r, cc], k) => <View key={k} style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, backgroundColor: value === 1 ? look.accent : look.pip, borderTopWidth: d * .14, borderTopColor: 'rgba(0,0,0,.25)', top: (value === 1 ? (face - d) / 2 : pad + r * step), left: (value === 1 ? (face - d) / 2 : pad + cc * step) }} />)}
        {!value && <Text style={{ position: 'absolute', alignSelf: 'center', top: face * .2, fontSize: face * .42, fontWeight: '800', color: look.pip, opacity: .35 }}>?</Text>}
      </View>
    </View>
  </Animated.View>;
}

/** A domed playing piece: soft floor shadow, darker rim, inked body, one highlight. */
export function Pawn({ color, size, skin, dim = false }: { color: string; size: number; skin?: string; dim?: boolean }) {
  const tl = tokenLook(skin); const base = LUDO[color] || '#888';
  return <View style={{ width: size, height: size, opacity: dim ? .45 : 1 }}>
    <View style={{ position: 'absolute', left: size * .1, right: size * .1, bottom: -size * .1, height: size * .32, borderRadius: size, backgroundColor: 'rgba(43,29,20,.32)' }} />
    <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: shade(base, -.32), padding: size * .07 }}>
      <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: base, borderWidth: size * .06, borderColor: tl.icon ? tl.ring : shade(base, .18), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: size * .06, left: size * .14, width: size * .34, height: size * .2, borderRadius: size, backgroundColor: 'rgba(255,255,255,.42)', transform: [{ rotate: '-25deg' }] }} />
        {tl.icon ? <MaterialCommunityIcons name={tl.icon} size={size * .46} color="rgba(255,255,255,.92)" /> : <View style={{ width: size * .24, height: size * .24, borderRadius: size, backgroundColor: shade(base, -.25) }} />}
      </View>
    </View>
  </View>;
}

export function LudoBoard({ g, me, size, onToken }: { g: Item; me?: string; size: number; onToken: (i: number) => void }) {
  const frame = Math.round(size * .028) + 4; const inner = size - frame * 2; const cell = inner / 15;
  const at = (r: number, cc: number) => ({ position: 'absolute' as const, top: r * cell, left: cc * cell, width: cell, height: cell });
  const bob = useRef(new Animated.Value(0)).current;
  const movable = g.status === 'playing' && g.turn === me && g.phase === 'move' ? ludoLegal(g, me!, g.dice) : [];
  // Movable pieces rise and settle so the player sees which ones they can tap.
  useEffect(() => { if (!movable.length) { bob.setValue(0); return; } const loop = Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: native }), Animated.timing(bob, { toValue: 0, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: native })])); loop.start(); return () => loop.stop(); }, [movable.length, g.turn, g.dice]);
  const active = new Set(Object.values(g.colors || {}) as string[]);
  const turnCol: string | null = g.status === 'playing' ? g.colors?.[g.turn] || null : null;
  // The yard of the player whose turn it is breathes softly; the others step back a little.
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (!turnCol) return; glow.setValue(0); const loop = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: native }), Animated.timing(glow, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: native })])); loop.start(); return () => loop.stop(); }, [turnCol]);
  const tokens: { id: string; color: string; i: number; pos: number }[] = []; for (const id of g.playerIds || []) if (!(g.forfeited || []).includes(id)) (g.tokens?.[id] || []).forEach((pos: number, i: number) => tokens.push({ id, color: g.colors[id], i, pos }));
  const stack: Record<string, number> = {};
  const c3 = cell * 1.5; const line = 'rgba(43,29,20,.22)';
  const startArrow: Record<string, MIconName> = { red: 'arrow-right-thin', green: 'arrow-down-thin', yellow: 'arrow-left-thin', blue: 'arrow-up-thin' };
  return <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: TABLE.wood, padding: frame, borderTopWidth: 2, borderTopColor: TABLE.woodLight, ...Platform.select({ web: { boxShadow: '0 14px 28px rgba(43,29,20,.28), 0 2px 4px rgba(43,29,20,.2)' } as any, default: { elevation: 8 } }) }}>
    <View style={{ width: inner, height: inner, backgroundColor: TABLE.board, borderRadius: 4, overflow: 'hidden' }}>
      {(['red', 'green', 'yellow', 'blue'] as const).map(col => { const [r, cc] = L_YARD[col]; const off = active.size > 0 && !active.has(col); return <View key={col} style={{ position: 'absolute', top: r * cell, left: cc * cell, width: cell * 6, height: cell * 6, backgroundColor: off ? shade(LUDO[col], .62) : LUDO[col], borderWidth: .5, borderColor: line, alignItems: 'center', justifyContent: 'center' }}>
        {turnCol === col && <Animated.View pointerEvents="none" style={{ position: 'absolute', top: cell * .22, left: cell * .22, right: cell * .22, bottom: cell * .22, borderRadius: cell * .8, borderWidth: Math.max(3, cell * .2), borderColor: 'rgba(255,255,255,.95)', opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [.35, 1] }) }} />}
        {turnCol && turnCol !== col && !off && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(244,231,204,.28)' }} />}
        <View style={{ width: cell * 4.3, height: cell * 4.3, borderRadius: cell * .5, backgroundColor: TABLE.board, borderTopWidth: 3, borderTopColor: 'rgba(43,29,20,.16)' }}>{[0, 1, 2, 3].map(i => <View key={i} style={{ position: 'absolute', width: cell * 1.2, height: cell * 1.2, borderRadius: cell, backgroundColor: shade(LUDO[col], .78), borderTopWidth: 2, borderTopColor: 'rgba(43,29,20,.18)', top: cell * (0.5 + (i >= 2 ? 2 : 0)) - cell * .05, left: cell * (0.5 + (i % 2 ? 2 : 0)) - cell * .05 }} />)}</View>
      </View>; })}
      {L_TRACK.map(([r, cc], k) => { const startCol = Object.keys(L_OFFSET).find(col => L_OFFSET[col] === k); return <View key={'t' + k} style={[at(r, cc), { borderWidth: .5, borderColor: line, backgroundColor: startCol ? LUDO[startCol] : TABLE.board, alignItems: 'center', justifyContent: 'center' }]}>{startCol ? <MaterialCommunityIcons name={startArrow[startCol]} size={cell * .8} color="rgba(255,255,255,.85)" /> : L_SAFE.includes(k) ? <MaterialCommunityIcons name="star-outline" size={cell * .72} color="rgba(43,29,20,.38)" /> : null}</View>; })}
      {Object.entries(L_HOMECOL).map(([col, cells]) => cells.map(([r, cc], k) => <View key={col + k} style={[at(r, cc), { borderWidth: .5, borderColor: line, backgroundColor: shade(LUDO[col], k * .07) }]} />))}
      <View style={{ position: 'absolute', top: 6 * cell, left: 6 * cell, width: 3 * cell, height: 3 * cell }}>
        <View style={{ position: 'absolute', top: 0, left: 0, borderTopWidth: c3, borderBottomWidth: c3, borderLeftWidth: c3, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: LUDO.red }} />
        <View style={{ position: 'absolute', top: 0, left: 0, borderLeftWidth: c3, borderRightWidth: c3, borderTopWidth: c3, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: LUDO.green }} />
        <View style={{ position: 'absolute', top: 0, right: 0, borderTopWidth: c3, borderBottomWidth: c3, borderRightWidth: c3, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: LUDO.yellow }} />
        <View style={{ position: 'absolute', bottom: 0, left: 0, borderLeftWidth: c3, borderRightWidth: c3, borderBottomWidth: c3, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: LUDO.blue }} />
        <View style={{ position: 'absolute', top: cell * 1.05, left: cell * 1.05, width: cell * .9, height: cell * .9, borderRadius: cell, backgroundColor: TABLE.board, borderWidth: 1, borderColor: line }} />
      </View>
      {tokens.map(t => { const [r, cc] = ludoCell(t.color, t.pos, t.i); const key = `${r},${cc}`; const n = t.pos === -1 ? 0 : (stack[key] = (stack[key] ?? -1) + 1); const can = t.id === me && movable.includes(t.i); const sz = cell * (t.pos === -1 ? 1.05 : .86); const off = n * cell * .2;
        return <Animated.View key={t.id + t.i} style={{ position: 'absolute', top: r * cell + (cell - sz) / 2 - off - (t.pos === -1 ? 0 : cell * .06), left: cc * cell + (cell - sz) / 2 + off, width: sz, height: sz, zIndex: can ? 30 : 10 + n, transform: can ? [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -cell * .28] }) }] : [] }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t.color} token ${t.i + 1}${can ? ', can move' : ''}`} disabled={!can} onPress={() => onToken(t.i)} hitSlop={cell * .3} style={{ flex: 1 }}><Pawn color={t.color} size={sz} skin={g.skins?.[t.id]?.token} /></Pressable>
        </Animated.View>; })}
    </View>
  </View>;
}
