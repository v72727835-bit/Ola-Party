import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
type Anim = { type: 'lottie' | 'webp' | 'mp4-alpha'; url: string; size: number; fullScreen: boolean };
type Gift = { id: string; name: string; emoji: string; cost: number; category: string; minLevel: number; days?: number; disabled?: boolean; badge: string; customizable: boolean; anim?: Anim; bigAnim?: Anim; uploaded?: boolean };
type Upload = <T>(path: string, file: File) => Promise<T>;
const kb = (n?: number) => n ? (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB') : '';
/** Animation type from the file name: .json = Lottie, .webp = animated WebP, .mp4 = full-screen alpha video (colour left, transparency right). */
const typeOf = (name: string) => name.endsWith('.json') ? 'lottie' : name.endsWith('.webp') ? 'webp' : name.endsWith('.mp4') ? 'mp4-alpha' : '';
type Config = { freeGiftId: string; freeDaily: number; freeCap: number; defaultDays: number; gifCost: number; gifEnabled: boolean; bigEffectAt: number };
type Settings = { config: Config; gifts: Gift[]; giphyConfigured: boolean; effects?: Record<string, unknown> };

const numberField = (label: string, hint: string, value: number, onChange: (v: number) => void) => <label className="gift-field">
  <span>{label}</span><Input type="number" min={0} value={Number.isFinite(value) ? value : 0} onChange={e => onChange(Number(e.target.value))} /><small>{hint}</small>
</label>;

/** Admin: gift prices, how many days a received gift stays usable, the free daily gift and GIF gifts. */
export function GiftSettings({ api, upload, query }: { api: Api; upload: Upload; query: string }) {
  const [data, setData] = useState<Settings | null>(null); const [config, setConfig] = useState<Config | null>(null);
  const [edits, setEdits] = useState<Record<string, { cost: number; days: number }>>({}); const [busy, setBusy] = useState(''); const [error, setError] = useState(''); const [saved, setSaved] = useState('');
  const load = async () => { try { const d = await api<Settings>('/admin/gift-settings'); setData(d); setConfig(d.config); setEdits({}); } catch (e) { setError((e as Error).message); } };
  useEffect(() => { void load(); }, []);
  const run = async (key: string, fn: () => Promise<unknown>, message: string) => { setBusy(key); setError(''); setSaved(''); try { await fn(); await load(); setSaved(message); } catch (e) { setError((e as Error).message); } finally { setBusy(''); } };
  if (!data || !config) return <div className="table-wrap"><p className="gift-muted">{error || 'Loading gift settings…'}</p></div>;
  const q = query.trim().toLowerCase();
  const gifts = data.gifts.filter(g => !q || [g.name, g.category, g.id].some(v => v.toLowerCase().includes(q)));
  return <div className="gift-settings">
    <Card className="gift-card">
      <div className="gift-card-head"><div><h3>Gift rules</h3><p className="gift-muted">Apply to every user right away.</p></div>
        <Button disabled={busy === 'config'} onClick={() => run('config', () => api('/admin/gift-settings', 'PUT', config), 'Gift rules saved.')}>{busy === 'config' ? 'Saving…' : 'Save rules'}</Button></div>
      <div className="gift-grid">
        <label className="gift-field"><span>Free gift</span><select value={config.freeGiftId} onChange={e => setConfig({ ...config, freeGiftId: e.target.value })}>{data.gifts.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select><small>Same gift for everyone, old and new users.</small></label>
        {numberField('Free gifts per day', 'Given on the first sign-in of each day.', config.freeDaily, v => setConfig({ ...config, freeDaily: v }))}
        {numberField('Free gift limit', 'Unused free gifts are all removed when they reach this number.', config.freeCap, v => setConfig({ ...config, freeCap: v }))}
        {numberField('Usable days (default)', 'How long a received gift stays in the receiver’s Parcel. 0 = not added.', config.defaultDays, v => setConfig({ ...config, defaultDays: v }))}
        {numberField('Full-screen effect from', 'Gifts worth at least this many coins play full screen.', config.bigEffectAt, v => setConfig({ ...config, bigEffectAt: v }))}
        {numberField('GIF gift price', 'Coins per GIF or sticker from GIPHY.', config.gifCost, v => setConfig({ ...config, gifCost: v }))}
        <label className="gift-field gift-check"><input type="checkbox" checked={config.gifEnabled} onChange={e => setConfig({ ...config, gifEnabled: e.target.checked })} /><span>GIF gifts on</span>
          <small>{data.giphyConfigured ? 'GIPHY key is set on the server.' : 'Needs GIPHY_API_KEY on the API server (Render → Environment).'}</small></label>
      </div>
    </Card>
    {error && <p className="gift-error" role="alert">{error}</p>}{saved && <p className="gift-saved">{saved}</p>}
    <div className="table-wrap"><table><thead><tr><th>Gift</th><th>Category</th><th>Price (coins)</th><th>Usable days</th><th>Animation</th><th>Shown</th><th></th></tr></thead><tbody>
      {gifts.map(g => { const e = edits[g.id] || { cost: g.cost, days: g.days ?? config.defaultDays }; const dirty = e.cost !== g.cost || e.days !== (g.days ?? config.defaultDays);
        return <tr key={g.id} className={g.disabled ? 'gift-off' : ''}>
          <td><div className="person"><span className="transaction-icon">{g.emoji}</span><div><strong>{g.name}</strong><small>{g.id}</small></div></div></td>
          <td>{g.category}</td>
          <td><Input className="gift-num" type="number" min={0} value={e.cost} onChange={ev => setEdits({ ...edits, [g.id]: { ...e, cost: Number(ev.target.value) } })} /></td>
          <td><Input className="gift-num" type="number" min={0} value={e.days} onChange={ev => setEdits({ ...edits, [g.id]: { ...e, days: Number(ev.target.value) } })} /></td>
          <td><div className="gift-anim">
            <small>{g.anim ? `${g.anim.type} ${kb(g.anim.size)}` : 'still image'}{g.bigAnim ? ` · full screen ${kb(g.bigAnim.size)}` : ''}</small>
            <label className="gift-upload"><input type="file" accept=".json,.webp,.mp4" disabled={busy === g.id + ':anim'} onChange={ev => { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return; const t = typeOf(f.name.toLowerCase()); if (!t) { setError('Use a Lottie .json, animated .webp or alpha .mp4 file.'); return; }
              void run(g.id + ':anim', () => upload(`/admin/gifts/${g.id}/effect?type=${t}`, f), `${g.name}: new ${t === 'mp4-alpha' ? 'full-screen video' : 'animation'} is live. Phones download it automatically.`); }} />{busy === g.id + ':anim' ? 'Uploading…' : 'Upload'}</label>
            {!!data.effects?.[g.id] && <button type="button" className="gift-link" disabled={busy === g.id + ':anim'} onClick={() => run(g.id + ':anim', () => api(`/admin/gifts/${g.id}/effect`, 'DELETE'), `${g.name}: back to the built-in animation.`)}>Remove upload</button>}
          </div></td>
          <td><input type="checkbox" aria-label={`Show ${g.name}`} checked={!g.disabled} disabled={busy === g.id} onChange={ev => run(g.id, () => api(`/admin/gifts/${g.id}`, 'PUT', { disabled: !ev.target.checked }), `${g.name} ${ev.target.checked ? 'shown' : 'hidden'}.`)} /></td>
          <td>{dirty && <Button size="sm" disabled={busy === g.id} onClick={() => run(g.id, () => api(`/admin/gifts/${g.id}`, 'PUT', { cost: e.cost, days: e.days }), `${g.name} saved.`)}>Save</Button>}</td>
        </tr>; })}
    </tbody></table></div>
  </div>;
}
