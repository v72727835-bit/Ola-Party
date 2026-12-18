// Admin pages for the "Live Party" PDF: seat time in rooms (5 hours in a row, breaks, totals), gifting per room,
// messages to every user, and VIP ID prices.
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
type Room = { id: string; title: string };
type Seat = { userId: string; userName: string; roomId: string; roomTitle: string; totalMs: number; longestMs: number; fiveHours: boolean; sittingNow: boolean; sessions: number; breaks: { from: string; to: string; minutes: number }[]; firstAt: string; lastAt: string };
type RoomGift = { roomId: string; roomTitle: string; gifts: number; coins: number; receivers: { id: string; name: string; coins: number }[]; senders: { id: string; name: string; coins: number }[] };
type Broadcast = { id: string; title: string; text: string; at: string; by: string };
type Badge = { id: string; label: string; colors: string[]; price: number; days: number; hidden: boolean; defaultPrice: number; owners: number };

const hrs = (ms: number) => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const when = (iso: string) => new Date(iso).toLocaleString();
const Err = ({ text }: { text: string }) => text ? <div role="alert" className="error">{text}</div> : null;

/** Point 35: how long each user sat on a seat in each room, whether they did 5 hours without a break, and the breaks. */
export function SeatTime({ api, rooms, query }: { api: Api; rooms: Room[]; query: string }) {
  const [rows, setRows] = useState<Seat[] | null>(null); const [roomId, setRoomId] = useState(''); const [days, setDays] = useState(30); const [error, setError] = useState(''); const [open, setOpen] = useState('');
  useEffect(() => { setRows(null); api<Seat[]>(`/admin/seat-time?days=${days}${roomId ? '&roomId=' + roomId : ''}`).then(setRows).catch(e => { setRows([]); setError((e as Error).message); }); }, [roomId, days]);
  const q = query.trim().toLowerCase(); const shown = (rows || []).filter(r => !q || `${r.userName} ${r.roomTitle}`.toLowerCase().includes(q));
  return <div className="gift-settings">
    <Err text={error} />
    <div className="live-filters"><label>Room <select value={roomId} onChange={e => setRoomId(e.target.value)}><option value="">All rooms</option>{rooms.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label><label>Period <select value={days} onChange={e => setDays(Number(e.target.value))}>{[1, 7, 30, 90, 365].map(d => <option key={d} value={d}>{d === 1 ? 'Today' : `Last ${d} days`}</option>)}</select></label><small>5 hours in a row = longest stretch without leaving the seat. Gaps under 1 minute (seat swaps, reconnects) are not counted as breaks.</small></div>
    <div className="table-wrap"><table><thead><tr><th>User</th><th>Room</th><th>Total on seat</th><th>Longest in a row</th><th>5 hours in a row</th><th>Breaks</th><th>Last seen</th></tr></thead><tbody>
      {shown.map(r => { const key = r.userId + r.roomId; return <React.Fragment key={key}><tr>
        <td><strong>{r.userName}</strong>{r.sittingNow && <span className="badge">On seat now</span>}<br /><small>{r.userId}</small></td>
        <td>{r.roomTitle}</td><td><strong>{hrs(r.totalMs)}</strong></td><td>{hrs(r.longestMs)}</td>
        <td><span className={'status ' + (r.fiveHours ? '' : 'disabled')}>{r.fiveHours ? 'Yes' : 'No'}</span></td>
        <td>{r.breaks.length ? <button className="text-button" onClick={() => setOpen(open === key ? '' : key)}>{r.breaks.length} {r.breaks.length === 1 ? 'break' : 'breaks'}</button> : <small>None</small>}</td>
        <td><small>{when(r.lastAt)}</small></td></tr>
        {open === key && <tr><td colSpan={7}><div className="live-breaks">{r.breaks.map((b, i) => <span key={i}>Left {when(b.from)} · back {when(b.to)} · <strong>{b.minutes} min</strong> gap</span>)}</div></td></tr>}
      </React.Fragment>; })}
    </tbody></table>{rows === null ? <p className="gift-muted">Loading…</p> : !shown.length && <p className="gift-muted">No seat time recorded for this filter yet.</p>}</div>
  </div>;
}

/** Point 35: total gifts and their coin value in each room, with top receivers and senders. */
export function RoomGifts({ api, query }: { api: Api; query: string }) {
  const [rows, setRows] = useState<RoomGift[] | null>(null); const [days, setDays] = useState(30); const [error, setError] = useState('');
  useEffect(() => { setRows(null); api<RoomGift[]>(`/admin/room-gifts?days=${days}`).then(setRows).catch(e => { setRows([]); setError((e as Error).message); }); }, [days]);
  const q = query.trim().toLowerCase(); const shown = (rows || []).filter(r => !q || r.roomTitle.toLowerCase().includes(q));
  const total = shown.reduce((n, r) => n + r.coins, 0);
  return <div className="gift-settings">
    <Err text={error} />
    <div className="live-filters"><label>Period <select value={days} onChange={e => setDays(Number(e.target.value))}>{[1, 7, 30, 90, 365].map(d => <option key={d} value={d}>{d === 1 ? 'Today' : `Last ${d} days`}</option>)}</select></label><small>{shown.length} rooms · {total.toLocaleString()} coins of gifts</small></div>
    <div className="table-wrap"><table><thead><tr><th>Room</th><th>Gifts</th><th>Value (coins)</th><th>Top receivers</th><th>Top senders</th></tr></thead><tbody>
      {shown.map(r => <tr key={r.roomId}><td><strong>{r.roomTitle}</strong><br /><small>{r.roomId}</small></td><td>{r.gifts.toLocaleString()}</td><td><strong>{r.coins.toLocaleString()}</strong></td><td>{r.receivers.map(x => <div key={x.id}><small>{x.name} · {x.coins.toLocaleString()}</small></div>)}</td><td>{r.senders.map(x => <div key={x.id}><small>{x.name} · {x.coins.toLocaleString()}</small></div>)}</td></tr>)}
    </tbody></table>{rows === null ? <p className="gift-muted">Loading…</p> : !shown.length && <p className="gift-muted">No gifts sent in rooms in this period.</p>}</div>
  </div>;
}

/** Point 37: send one message to every user. It shows in their inbox under "Party App Team" with a count. */
export function BroadcastPage({ api }: { api: Api }) {
  const [list, setList] = useState<Broadcast[]>([]); const [title, setTitle] = useState('Party App Team'); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [saved, setSaved] = useState('');
  const load = () => api<Broadcast[]>('/admin/broadcasts').then(setList).catch(e => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  const send = async () => { if (!text.trim()) return; if (!window.confirm('Send this message to every user?')) return; setBusy(true); setError(''); setSaved(''); try { const r = await api<{ recipients: number }>('/admin/broadcast', 'POST', { title, text }); setText(''); setSaved(`Sent to ${r.recipients.toLocaleString()} users.`); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return <div className="gift-settings">
    <Card className="gift-card"><h3>Message all users</h3><p className="gift-muted">Every user gets it in their Messages inbox under “Party App Team”, with the number of messages and an unread badge.</p>
      <Err text={error} />{saved && <div className="gift-saved">{saved}</div>}
      <label className="gift-field"><span>From</span><Input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} /></label>
      <label className="gift-field"><span>Message</span><textarea className="live-textarea" rows={4} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder="e.g. Diwali party tonight at 8 PM. Double coins on all gifts!" /><small>{text.length}/2000</small></label>
      <Button className="primary" disabled={busy || !text.trim()} onClick={() => void send()}>{busy ? 'Sending…' : 'Send to everyone'}</Button>
    </Card>
    <div className="table-wrap"><table><thead><tr><th>Message</th><th>From</th><th>Sent by</th><th>When</th></tr></thead><tbody>{list.map(b => <tr key={b.id}><td>{b.text}</td><td>{b.title}</td><td>{b.by}</td><td><small>{when(b.at)}</small></td></tr>)}</tbody></table>{!list.length && <p className="gift-muted">No messages sent yet. Total sent: 0</p>}{!!list.length && <p className="gift-muted">Total messages sent: {list.length}</p>}</div>
  </div>;
}

/** Point 26: prices (coins), how long each VIP ID lasts, and hide/show in the shop. */
export function VipIds({ api }: { api: Api }) {
  const [list, setList] = useState<Badge[] | null>(null); const [edits, setEdits] = useState<Record<string, { price: number; days: number }>>({}); const [busy, setBusy] = useState(''); const [error, setError] = useState(''); const [saved, setSaved] = useState('');
  const load = () => api<Badge[]>('/admin/id-badges').then(l => { setList(l); setEdits({}); }).catch(e => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  const save = async (b: Badge, body: Record<string, unknown>) => { setBusy(b.id); setError(''); setSaved(''); try { await api('/admin/id-badges/' + b.id, 'PUT', body); await load(); setSaved(`${b.label} saved.`); } catch (e) { setError((e as Error).message); } finally { setBusy(''); } };
  if (!list) return <div className="table-wrap"><p className="gift-muted">{error || 'Loading VIP IDs…'}</p></div>;
  return <div className="gift-settings">
    <p className="gift-muted">Users buy these in the app (Me → VIP ID). The ID shows next to their level on their profile and in every message. Days = 0 means it never expires.</p>
    <Err text={error} />{saved && <div className="gift-saved">{saved}</div>}
    <div className="table-wrap"><table><thead><tr><th>ID</th><th>Price (coins)</th><th>Days</th><th>Owners</th><th>In shop</th><th></th></tr></thead><tbody>
      {list.map(b => { const e = edits[b.id] || { price: b.price, days: b.days }; const changed = e.price !== b.price || e.days !== b.days; return <tr key={b.id}>
        <td><span className="live-badge" style={{ background: `linear-gradient(135deg, ${b.colors[0]}, ${b.colors[1]})`, color: ['vip-silver', 'vip-gold', 'vip-3'].includes(b.id) ? '#3A2A00' : 'white' }}>{b.label} | ID 1234567890</span></td>
        <td><Input type="number" min={0} value={e.price} onChange={x => setEdits({ ...edits, [b.id]: { ...e, price: Number(x.target.value) } })} /></td>
        <td><Input type="number" min={0} value={e.days} onChange={x => setEdits({ ...edits, [b.id]: { ...e, days: Number(x.target.value) } })} /></td>
        <td>{b.owners}</td>
        <td><button className={b.hidden ? 'secondary' : 'quiet'} disabled={!!busy} onClick={() => void save(b, { hidden: !b.hidden })}>{b.hidden ? 'Hidden · show' : 'Shown · hide'}</button></td>
        <td><Button className="primary" disabled={!changed || !!busy} onClick={() => void save(b, { price: Math.max(0, Math.round(e.price)), days: Math.max(0, Math.round(e.days)) })}>{busy === b.id ? 'Saving…' : 'Save'}</Button></td>
      </tr>; })}
    </tbody></table></div>
  </div>;
}
