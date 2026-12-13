// Upload a photo, video or song picked on the phone to the API (/media) and build full URLs for stored media.
import { API } from './theme';

export type MediaKind = 'image' | 'video' | 'audio';
export type Uploaded = { id: string; kind: MediaKind; url: string; mime: string; size: number; name?: string };
export const mediaUrl = (url?: string) => !url ? '' : /^https?:/.test(url) ? url : API.replace(/\/api$/, '') + url;

const guess = (kind: MediaKind, uri: string, mime?: string | null) => {
  if (mime && mime.includes('/')) return mime.toLowerCase();
  const ext = (uri.split('?')[0].split('.').pop() || '').toLowerCase();
  const map: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', webm: kind === 'audio' ? 'audio/webm' : 'video/webm', '3gp': 'video/3gpp', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', amr: 'audio/amr' };
  return map[ext] || (kind === 'image' ? 'image/jpeg' : kind === 'video' ? 'video/mp4' : 'audio/mpeg');
};

export async function uploadMedia(token: string, file: { uri: string; mime?: string | null; name?: string | null }, kind: MediaKind): Promise<Uploaded> {
  const mime = guess(kind, file.uri, file.mime);
  const blob = await (await fetch(file.uri)).blob();
  const q = `kind=${kind}&mime=${encodeURIComponent(mime)}${file.name ? '&name=' + encodeURIComponent(file.name.slice(0, 100)) : ''}`;
  const res = await fetch(`${API}/media?${q}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/octet-stream' }, body: blob });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || 'Upload failed. Please try again.');
  return json.data;
}
