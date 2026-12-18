// Opens rooms and profiles from shared links: partyapp://room/<room ID> and partyapp://user/<user id>.
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import type { AppCtx } from '../state/context';

export default function DeepLinks({ ctx }: { ctx: AppCtx }) {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (url?: string | null) => {
      const m = url?.match(/^partyapp:\/\/(room|user)\/([0-9A-Za-z-]+)/); if (!m) return;
      if (m[1] === 'user') { ctx.openProfile(m[2]); return; }
      ctx.act(async () => { const r = await ctx.api('/room-code/' + m[2]).catch(() => ctx.api('/rooms/' + m[2])); await ctx.enterRoom(r); });
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const sub = Linking.addEventListener('url', e => open(e.url)); return () => sub.remove();
  }, []);
  return null;
}
