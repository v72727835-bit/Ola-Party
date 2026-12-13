import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Item } from '../types';
import { diceLook, tokenLook } from './ludoSkins';
import { HOP_MS as HOP, ludoSteps as ludoStepCount } from './gameSounds';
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

/**
 * A Ludo piece shaped like a little doll: a round face (eyes with a shine, rosy cheeks, a smile) under a cap of hair
 * in the player's colour, on a rounded body in the player's colour, standing on a soft floor shadow.
 * Skins put their icon on the chest.
 */
export function Pawn({ color, size, skin, dim = false }: { color: string; size: number; skin?: string; dim?: boolean }) {
  const tl = tokenLook(skin); const base = LUDO[color] || '#888';
  const rim = shade(base, -.38); const hair = shade(base, -.22);
  const H = size * .58; const hx = (size - H) / 2; const hy = size * .02; // head
  const bw = size * .74; const bh = size * .46; const bx = (size - bw) / 2; const by = size * .5; // body
  const eye = Math.max(1.6, H * .13); const ln = Math.max(1, size * .035);
  return <View style={{ width: size, height: size, opacity: dim ? .45 : 1 }}>
    <View style={{ position: 'absolute', left: size * .2, right: size * .2, bottom: -size * .03, height: size * .12, borderRadius: size, backgroundColor: 'rgba(30,20,12,.24)' }} />
    <View style={{ position: 'absolute', left: bx, top: by, width: bw, height: bh, borderTopLeftRadius: bw * .5, borderTopRightRadius: bw * .5, borderBottomLeftRadius: bw * .22, borderBottomRightRadius: bw * .22, backgroundColor: rim }} />
    <View style={{ position: 'absolute', left: bx + ln, top: by + ln, width: bw - ln * 2, height: bh - ln * 2.6, borderTopLeftRadius: bw * .5, borderTopRightRadius: bw * .5, borderBottomLeftRadius: bw * .2, borderBottomRightRadius: bw * .2, backgroundColor: base, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: bh * .1, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', top: bh * .1, left: bw * .14, width: bw * .22, height: bh * .4, borderRadius: bw, backgroundColor: 'rgba(255,255,255,.28)', transform: [{ rotate: '18deg' }] }} />
      {tl.icon ? <View style={{ width: bh * .5, height: bh * .5, borderRadius: bh, backgroundColor: tl.ring, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={tl.icon} size={bh * .36} color={base} /></View>
        : <View style={{ width: bh * .22, height: bh * .22, borderRadius: bh, backgroundColor: '#FFFFFFCC' }} />}
    </View>
    <View style={{ position: 'absolute', left: hx, top: hy, width: H, height: H, borderRadius: H / 2, backgroundColor: rim }} />
    <View style={{ position: 'absolute', left: hx + ln, top: hy + ln, width: H - ln * 2, height: H - ln * 2, borderRadius: H, backgroundColor: '#FFDCC2', overflow: 'hidden', alignItems: 'center' }}>
      <View style={{ position: 'absolute', top: -H * .3, left: -H * .1, right: -H * .1, height: H * .62, borderBottomLeftRadius: H * .5, borderBottomRightRadius: H * .5, backgroundColor: hair }} />
      <View style={{ position: 'absolute', top: H * .08, left: H * .2, width: H * .26, height: H * .1, borderRadius: H, backgroundColor: 'rgba(255,255,255,.35)', transform: [{ rotate: '-20deg' }] }} />
      <View style={{ position: 'absolute', top: H * .44, flexDirection: 'row', gap: H * .2 }}>
        {[0, 1].map(i => <View key={i} style={{ width: eye, height: eye * 1.15, borderRadius: eye, backgroundColor: '#2B1B12' }}><View style={{ position: 'absolute', top: eye * .15, left: eye * .2, width: eye * .38, height: eye * .38, borderRadius: eye, backgroundColor: 'white' }} /></View>)}
      </View>
      <View style={{ position: 'absolute', top: H * .6, flexDirection: 'row', gap: H * .42 }}>{[0, 1].map(i => <View key={i} style={{ width: H * .14, height: H * .08, borderRadius: H, backgroundColor: '#FF8FA0AA' }} />)}</View>
      <View style={{ position: 'absolute', top: H * .6, width: H * .2, height: H * .1, borderBottomLeftRadius: H * .12, borderBottomRightRadius: H * .12, borderWidth: Math.max(1, ln * .8), borderTopWidth: 0, borderColor: '#9B3B2E' }} />
    </View>
  </View>;
}

type Cell = [number, number];
/** Squares a token walks through for a move: one hop out of the yard, else every square from `from` to `to`. */
const walkPath = (color: string, from: number, to: number, i: number): Cell[] => {
  if (from < 0) return [ludoCell(color, 0, i)];
  const out: Cell[] = []; for (let p = from + 1; p <= to; p++) out.push(ludoCell(color, p, i)); return out;
};
/** The way back for a captured token: backwards along the track to its start square, then into the yard. */
const backPath = (color: string, from: number, i: number): Cell[] => { const out: Cell[] = []; for (let p = from - 1; p >= 0; p--) out.push(ludoCell(color, p, i)); out.push(ludoCell(color, -1, i)); return out; };

/** One token on the board. It walks square by square when it moves, and runs back to the yard when captured. */
function Token({ x, y, sz, cell, walk, delay, can, bob, label, onPress, color, skin, z }: {
  x: number; y: number; sz: number; cell: number; walk: { key: string; path: [number, number][]; ms: number } | null; delay: number;
  can: boolean; bob: Animated.Value; label: string; onPress: () => void; color: string; skin?: string; z: number;
}) {
  const pos = useRef(new Animated.ValueXY({ x, y })).current;
  const hop = useRef(new Animated.Value(0)).current;
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (walk && done.current !== walk.key) {
      done.current = walk.key;
      const steps = walk.path.map(([px, py]) => Animated.parallel([
        Animated.timing(pos, { toValue: { x: px, y: py }, duration: walk.ms, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.sequence([Animated.timing(hop, { toValue: 1, duration: walk.ms / 2, easing: Easing.out(Easing.quad), useNativeDriver: false }), Animated.timing(hop, { toValue: 0, duration: walk.ms / 2, easing: Easing.in(Easing.quad), useNativeDriver: false })]),
      ]));
      Animated.sequence([Animated.delay(delay), ...steps, Animated.timing(pos, { toValue: { x, y }, duration: 90, useNativeDriver: false })]).start();
      return;
    }
    Animated.timing(pos, { toValue: { x, y }, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [x, y, walk?.key]);
  const lift = Animated.add(hop.interpolate({ inputRange: [0, 1], outputRange: [0, -cell * .45] }), can ? bob.interpolate({ inputRange: [0, 1], outputRange: [0, -cell * .28] }) : 0);
  return <Animated.View style={{ position: 'absolute', left: pos.x, top: Animated.add(pos.y, lift), width: sz, height: sz, zIndex: can ? 30 : z }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!can} onPress={onPress} hitSlop={cell * .3} style={{ flex: 1 }}><Pawn color={color} size={sz} skin={skin} /></Pressable>
  </Animated.View>;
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
  // Only animate moves that happened while the board was open, not the last move of a game you just walked into.
  const firstMove = useRef<number | null | undefined>(undefined); if (firstMove.current === undefined) firstMove.current = g.lastMove?.at ?? null;
  const mv: Item | null = g.lastMove && g.lastMove.at !== firstMove.current ? g.lastMove : null;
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
      {tokens.map(t => { const [r, cc] = ludoCell(t.color, t.pos, t.i); const key = `${r},${cc}`; const n = t.pos === -1 ? 0 : (stack[key] = (stack[key] ?? -1) + 1); const can = t.id === me && movable.includes(t.i); const sz = cell * (t.pos === -1 ? 1.2 : 1.02); const off = n * cell * .2;
        const place = ([pr, pc]: Cell) => ({ x: pc * cell + (cell - sz) / 2, y: pr * cell + (cell - sz) / 2 - cell * .14 });
        const at0 = place([r, cc]);
        // The latest move: the mover walks its squares, then any captured token runs back to its yard.
        let walk: { key: string; path: [number, number][]; ms: number } | null = null; let delay = 0;
        if (mv && mv.playerId === t.id && mv.token === t.i && mv.to === t.pos) walk = { key: `m${mv.at}`, path: walkPath(t.color, mv.from, mv.to, t.i).map(c2 => { const p2 = place(c2); return [p2.x, p2.y]; }), ms: HOP };
        const v = mv?.victims?.find((x: Item) => x.playerId === t.id && x.token === t.i);
        if (mv && v && t.pos === -1) { const back = backPath(t.color, v.from, t.i); walk = { key: `v${mv.at}`, path: back.map(c2 => { const p2 = place(c2); return [p2.x, p2.y]; }), ms: Math.max(28, Math.min(70, 1100 / back.length)) }; delay = ludoStepCount(mv.from, mv.to) * HOP + 260; }
        return <Token key={t.id + t.i} x={at0.x + off} y={at0.y - off} sz={sz} cell={cell} walk={walk} delay={delay} can={can} bob={bob} z={10 + n} label={`${t.color} token ${t.i + 1}${can ? ', can move' : ''}`} onPress={() => onToken(t.i)} color={t.color} skin={g.skins?.[t.id]?.token} />; })}
    </View>
  </View>;
}
