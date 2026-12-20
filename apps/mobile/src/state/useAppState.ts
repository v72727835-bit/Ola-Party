import { useCallback, useEffect, useRef, useState } from 'react';
import { useGameSounds } from '../games/gameSounds';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Animated, BackHandler, Easing, Platform, ScrollView, useWindowDimensions } from 'react-native';
import { Socket, io } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Item, MIcon } from '../types';
import { AudioConnection, connectAudio } from '../../audio';
import { API } from '../theme';
import { giftMetadata, rememberGifts } from '../../GiftDrawer';
import { showBroadcast, showGift } from '../gifts/giftBus';
import { configureGiphy } from '../gifts/giphy';
import { getBack, ROOM_PAGES } from '../navigation/routes';
import { clearSessionData, loadSessionData } from '../session';

// All app state, socket wiring, effects and actions that used to live at the top of PartyApp.
export function useAppState() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [token, setToken] = useState(''); const [user, setUser] = useState<Item | null>(null); const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState('Party'); const [page, setPage] = useState(''); const [rooms, setRooms] = useState<Item[]>([]); const [posts, setPosts] = useState<Item[]>([]);
  const [catalog, setCatalog] = useState<Record<string, Item[]>>({}); const [room, setRoom] = useState<Item | null>(null); const [messages, setMessages] = useState<Item[]>([]);
  const [dm, setDm] = useState<Item | null>(null); const [conversations, setConversations] = useState<Item[]>([]); const [wallet, setWallet] = useState<Item | null>(null);
  const [q, setQ] = useState(''); const [category, setCategory] = useState('All'); const [notice, setNotice] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false); const [retry, setRetry] = useState(0); const socket = useRef<Socket | null>(null);
   const [bags, setBags] = useState<Item[]>([]); const [bagTotal, setBagTotal] = useState('100'); const [bagCount, setBagCount] = useState('5'); const [queue, setQueue] = useState<Item[]>([]); const [password, setPassword] = useState(''); const [name, setName] = useState('');
  const [text, setText] = useState(''); const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [formCategory, setFormCategory] = useState('Chill'); const [roomMode, setRoomMode] = useState<'party' | 'video' | 'game' | 'live'>('party');
  const [giftFromDm, setGiftFromDm] = useState(false); const [wallUser, setWallUser] = useState(''); const [recipient, setRecipient] = useState(''); const [profile, setProfile] = useState<Item | null>(null); const [comments, setComments] = useState<Item[]>([]); const [post, setPost] = useState<Item | null>(null);
  const audioRef = useRef<AudioConnection | null>(null); const [audioConnected, setAudioConnected] = useState(false); const [micOn, setMicOn] = useState(false); const [videoTracks, setVideoTracks] = useState<Record<string, any>>({}); const [camOn, setCamOnState] = useState(false); const camRef = useRef<{ on: boolean; roomId?: string }>({ on: false });
  const setCamOn = (on: boolean, roomId?: string) => { if (!on && camRef.current.on && camRef.current.roomId) api(`/rooms/${camRef.current.roomId}/camera`, 'POST', { on: false }).catch(() => {}); camRef.current = { on, roomId }; setCamOnState(on); };
  const [game, setGame] = useState<Item | null>(null); const [battle, setBattle] = useState<Item | null>(null);
  const [pendingRoom, setPendingRoom] = useState<Item | null>(null); const [giftEvent, setGiftEvent] = useState<Item | null>(null); const [entrance, setEntrance] = useState<Item | null>(null); const entryShown = useRef(''); const [dmEmoji, setDmEmoji] = useState(false); const [postMedia, setPostMedia] = useState<Item[]>([]); const [voiceFx, setVoiceFx] = useState('original'); const [reactions, setReactions] = useState<Record<string, { emoji: string; key: string }>>({}); const [notifs, setNotifs] = useState<Item[]>([]); const [notifUnread, setNotifUnread] = useState(0);
  const activeChat = useRef<{ page: string; roomId?: string; peerId?: string; userId?: string }>({ page: '' });

  activeChat.current = { page, roomId: room?.id, peerId: dm?.id, userId: user?.id };
  const stopAudio = async () => { const audio = audioRef.current; audioRef.current = null; setAudioConnected(false); setMicOn(false); setCamOn(false); setVideoTracks({}); if (audio) await audio.disconnect(); };

  const api = useCallback(async (path: string, method = 'GET', body?: Item, auth = token) => {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 15000);
    try { const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: controller.signal });
      const json = await res.json(); if (!res.ok) { if (res.status === 401 && auth) { await clearSessionData(); socket.current?.disconnect(); setToken(''); setUser(null); setRoom(null); setDm(null); setMessages([]); setPage(''); setNotice('Your session has expired. Please sign in again.'); } const err: any = new Error(json.error?.message || `Request failed (${res.status})`); err.code = json.error?.code; throw err; } return json.data;
    } catch (e: any) { if (e.name === 'AbortError' || e.message === 'Failed to fetch' || e.message === 'Network request failed') throw new Error('Couldn’t reach the server. Check your connection and try again. The server can take up to 50 seconds to wake up.'); throw e; } finally { clearTimeout(timeout); }
  }, [token]);
  const act = async (fn: () => Promise<void>) => { if (busy) return; setBusy(true); setError(''); try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
  const refresh = useCallback(async () => { if (!token) return; setLoading(true); setError(''); try { const results = await Promise.allSettled([api('/rooms'), api('/posts'), api('/me'), api('/conversations')]); const [r, p, me, c] = results; if (r.status === 'fulfilled') setRooms(r.value); if (p.status === 'fulfilled') setPosts(p.value); if (me.status === 'fulfilled') setUser(me.value); if (c.status === 'fulfilled') setConversations(c.value); const failed = results.find(x => x.status === 'rejected') as PromiseRejectedResult | undefined; if (failed) setError(failed.reason?.message || 'Some content didn’t load. Tap Refresh to try again.'); } catch (e: any) { setError(e.message); } finally { setLoading(false); } }, [api, token]);
  useEffect(() => { AsyncStorage.getItem('voice-fx').then(v => { if (v) setVoiceFx(v); }).catch(() => {}); }, []);
  useEffect(() => { loadSessionData().then(data => { if (data) { setToken(data.token); setUser(data.user); } }).catch(() => {}).finally(() => setHydrated(true)); }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (token) api('/gifts').then(rememberGifts).catch(() => {}); }, [token]);
  useEffect(() => { if (!token) return; const client = io(API.replace(/\/api$/, ''), { auth: { token }, reconnectionAttempts: Infinity, reconnectionDelayMax: 10000 }); socket.current = client;
    client.on('connect', () => setConnected(true)); client.on('disconnect', () => setConnected(false)); client.on('connect_error', () => setConnected(false));
    client.on('room:updated', (r: Item) => { setRooms(prev => prev.map(x => x.id === r.id ? r : x)); setRoom(prev => prev?.id === r.id ? r : prev); });
    const add = (m: Item) => { const active = activeChat.current; const belongs = m.roomId ? active.page === 'room' && m.roomId === active.roomId : active.page === 'dm' && ((m.fromId === active.peerId && m.toId === active.userId) || (m.fromId === active.userId && m.toId === active.peerId)); if (belongs) setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]); };
    client.on('room:message', add); client.on('dm:message', (m: Item) => { add(m); api('/conversations').then(setConversations).catch(() => {}); });
    client.on('wallet:updated', (w: Item) => { setUser(prev => prev ? { ...prev, ...w } : prev); setWallet(prev => prev ? { ...prev, ...w } : prev); });
    client.on('room:seat-invite', setSeatInvite); client.on('gift:broadcast', (t: Item) => showBroadcast(t));
    client.on('gift:sent', (t: Item) => { showGift(t); setGiftEvent({ ...t, key: `${t.id}-${Date.now()}` }); }); client.on('room:queue', (q: Item[]) => setQueue(q)); client.on('room:lucky-bag', () => setNotice('A lucky bag just dropped. Grab your share!'));
    client.on('game:updated', (g: Item) => setGame(prev => prev?.id === g.id ? g : prev)); client.on('broadcast', (b: Item) => { setNotifUnread(x => x + 1); setNotice(`${b.title}: ${b.text}`); }); client.on('notification', (n: Item) => { setNotifUnread(x => x + 1); if (n.type !== 'visit') setNotice(n.text); }); client.on('room:reaction', (e: Item) => { setReactions(prev => ({ ...prev, [e.userId]: { emoji: e.emoji, key: e.key } })); setTimeout(() => setReactions(prev => prev[e.userId]?.key === e.key ? (({ [e.userId]: _, ...rest }) => rest)(prev) : prev), 3000); }); client.on('room:entry-gift-sent', (e: Item) => setNotice(`${e.from?.name} sent ${e.to?.name} ${e.quantity > 1 ? e.quantity + ' × ' : ''}${e.giftName} entry gift`)); client.on('room:entrance', (e: Item) => setEntrance({ ...e, key: `${e.user?.id}-${Date.now()}` }));
    client.on('pk:updated', () => setNotice('The PK battle score changed.'));
    client.on('room:deleted', (e: Item) => { setRooms(prev => prev.filter(x => x.id !== e.roomId)); setRoom(prev => { if (prev?.id !== e.roomId) return prev; stopAudio().catch(() => {}); setPage(p => p === 'room' || ROOM_PAGES.includes(p) ? '' : p); setNotice(e.reason || 'This room was closed.'); return null; }); });
    client.on('support:message', (m: Item) => { setSupportMsgs(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]); if (activeChat.current.page !== 'support') setSupportUnread(x => x + 1); });
    return () => { client.disconnect(); socket.current = null; };
  }, [token, retry]);
  useEffect(() => { if (room && connected) socket.current?.emit('room:subscribe', room.id); }, [room?.id, connected]);
  const currentSeat = room?.seats?.find((seat: Item) => seat.userId === user?.id);
  useEffect(() => { if (!audioRef.current) return; stopAudio().catch(() => {}); }, [room?.id, currentSeat?.index, currentSeat?.muted, room?.members?.includes(user?.id)]);
  useEffect(() => () => { audioRef.current?.disconnect().catch(() => {}); }, []);
  useEffect(() => { if (!token) stopAudio().catch(() => {}); }, [token]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(t); }, [notice]);

  const navigate = (p: string) => { setPage(p); setText(''); setError(''); };
  const loadCatalog = (p: string) => act(async () => { const key = p === 'leaderboard' ? 'rankings' : p; const data = await api('/' + key); setCatalog(prev => ({ ...prev, [p]: Array.isArray(data) ? data : data?.items || data?.plans || [] })); navigate(p); });
  const openWallet = () => act(async () => { setWallet(await api('/wallet')); navigate('wallet'); });
  const joinRoom = async (r: Item, roomPassword?: string) => { await api(`/rooms/${r.id}/join`, 'POST', { password: roomPassword }); if (room && room.id !== r.id) { await api(`/rooms/${room.id}/leave`, 'POST', {}); await stopAudio(); } const current = await api(`/rooms/${r.id}`); setRoom(current); setDm(null); setMessages(await api(`/rooms/${r.id}/messages`)); return current; };
  // Locked rooms: try to enter first (the host, admins, members and invited people get in without a PIN), ask for the PIN only when the server says so.
  const enterRoom = (r: Item, roomPassword?: string) => act(async () => { try { await joinRoom(r, roomPassword); navigate('room'); } catch (e: any) { if (e.code === 'ROOM_LOCKED') { setPendingRoom(r); setPassword(''); navigate('join-locked'); return; } throw e; } });
  // Ludo entry points: open the room's Ludo table (joins the open one, or opens a new one and announces it in the room).
  const openLudo = (r: Item) => act(async () => { if (r.locked && r.ownerId !== user?.id) { setPendingRoom(r); setPassword(''); navigate('join-locked'); return; } if (room?.id !== r.id) await joinRoom(r); if (!r.ludo) { setLudoMe(await api('/ludo/me')); setMessages(await api(`/rooms/${r.id}/messages`)); navigate('ludo-setup'); return; } setGame(await api('/games/ludo', 'POST', { roomId: r.id })); setMessages(await api(`/rooms/${r.id}/messages`)); navigate('game'); });
  // Quick play from the Game tab: an open table with a free seat, else a new Ludo room of your own.
  const quickLudo = () => act(async () => { const open = rooms.find(r => r.ludo?.status === 'waiting' && (r.ludo.players?.length || 0) < 4 && (!r.locked || r.ownerId === user?.id)); let target = open || rooms.find(r => r.ownerId === user?.id && (r.category === 'Gaming' || r.ludo) && r.mode !== 'video' && r.mode !== 'live'); if (!target) { const first = (user?.name || 'My').split(' ')[0]; target = await api('/rooms', 'POST', { title: `${first}'s Ludo table`, category: 'Gaming', description: 'Play Ludo and make friends' }); } if (room?.id !== target!.id) await joinRoom(target!); setGame(await api('/games/ludo', 'POST', { roomId: target!.id })); setMessages(await api(`/rooms/${target!.id}/messages`)); navigate('game'); });
  // Leaving a Ludo seat mid-game is a defeat, so ask first. '' = no dialog.
  const [ludoConfirm, setLudoConfirm] = useState<'' | 'room' | 'seat'>('');
  const inLiveLudo = (r: Item | null) => r?.ludo?.status === 'playing' && (r.ludo.players || []).some((p: Item) => p.id === user?.id);
  const forceLeaveRoom = () => act(async () => { setLudoConfirm(''); await api(`/rooms/${room!.id}/leave`, 'POST', {}); await stopAudio(); setRoom(null); navigate(''); await refresh(); });
  const leaveRoom = () => { if (inLiveLudo(room)) { setLudoConfirm('room'); return; } forceLeaveRoom(); };
  const leaveLudoSeat = () => act(async () => { setLudoConfirm(''); if (!game) return; setGame(await api(`/games/${game.id}/ludo-leave`, 'POST', {})); });
  // Small "play Ludo together" tip, shown for the first few room visits only.
  const [ludoGuideSeen, setLudoGuideSeen] = useState<number | null>(null);
  useEffect(() => { AsyncStorage.getItem('ludo-guide-seen').then(v => setLudoGuideSeen(Number(v) || 0)).catch(() => setLudoGuideSeen(0)); }, []);
  const [ludoGuideRoom, setLudoGuideRoom] = useState('');
  useEffect(() => { if (!room?.id || ludoGuideSeen === null || ludoGuideSeen >= 3 || ludoGuideRoom === room.id) return; setLudoGuideRoom(room.id); const n = ludoGuideSeen + 1; setLudoGuideSeen(n); AsyncStorage.setItem('ludo-guide-seen', String(n)).catch(() => {}); }, [room?.id, ludoGuideSeen]);
  const showLudoGuide = !!room && ludoGuideRoom === room.id;
  const dismissLudoGuide = () => { setLudoGuideRoom(''); setLudoGuideSeen(3); AsyncStorage.setItem('ludo-guide-seen', '3').catch(() => {}); };
  const openDm = (u: Item) => act(async () => { setMessages(await api(`/users/${u.id}/messages`)); setDm(u); navigate('dm'); });
  const sendMessage = () => act(async () => { if (!text.trim()) return; const m = await api(page === 'dm' ? `/users/${dm!.id}/messages` : `/rooms/${room!.id}/messages`, 'POST', { text }); setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]); setText(''); });
  // Seat changes show at once (point 42: fast seat lock, invite and take); the server answer then replaces the guess, or the room reloads if it refused.
  const seatAction = (index: number, action: string) => { const r = room; if (!r?.seats?.[index]) return; const me = user?.id; const seats = r.seats.map((x: Item) => ({ ...x })); const seat = seats[index];
    if (action === 'take') { seats.forEach((x: Item) => { if (x.userId === me) { x.userId = null; x.muted = false; } }); seat.userId = me; } else if (action === 'leave') { seat.userId = null; seat.muted = false; } else if (action === 'lock' || action === 'unlock') seat.locked = action === 'lock'; else if (action === 'mute' || action === 'unmute') seat.muted = action === 'mute';
    setError(''); setRoom({ ...r, seats });
    api(`/rooms/${r.id}/seats/${index}`, 'POST', { action }).then((next: Item) => setRoom(cur => cur?.id === next.id ? next : cur)).catch((e: Error) => { setError(e.message); api(`/rooms/${r.id}`).then((fresh: Item) => setRoom(cur => cur?.id === fresh.id ? fresh : cur)).catch(() => {}); }); };
  const inviteToSeat = (index: number, userId: string) => { const r = room; if (!r) return; setSeatMenu(null); setNotice('Seat invitation sent.'); api(`/rooms/${r.id}/seats/${index}/invite`, 'POST', { userId }).catch((e: Error) => { setNotice(''); setError(e.message); }); };
  const openProfile = (id: string) => act(async () => { setProfile(await api(`/users/${id}`)); setDescription(''); navigate('user'); });
  const joinAudio = () => act(async () => { if (audioConnected) { await stopAudio(); return; } const credentials = await api(`/rooms/${room!.id}/rtc-token`, 'POST', {}); audioRef.current = await connectAudio(credentials.url, credentials.token, () => { audioRef.current = null; setAudioConnected(false); setMicOn(false); setCamOn(false); setVideoTracks({}); }, setVideoTracks); setAudioConnected(true); audioRef.current?.setVoice(voiceFx).catch(() => {}); setNotice('Audio connected. Your mic is off.'); });
  const toggleCamera = () => act(async () => {
    if (!currentSeat) throw new Error('Take a seat first to go live on camera.');
    if (camOn) { await audioRef.current?.setCamera(false).catch(() => {}); setCamOn(false); return; }
    if (!audioRef.current) { const credentials = await api(`/rooms/${room!.id}/rtc-token`, 'POST', {}); audioRef.current = await connectAudio(credentials.url, credentials.token, () => { audioRef.current = null; setAudioConnected(false); setMicOn(false); setCamOn(false); setVideoTracks({}); }, setVideoTracks); setAudioConnected(true); audioRef.current?.setVoice(voiceFx).catch(() => {}); }
    await audioRef.current!.setCamera(true); await api(`/rooms/${room!.id}/camera`, 'POST', { on: true }); setCamOn(true, room!.id); setNotice('You are live on camera.');
  });
  const chooseVoice = (fx: string) => act(async () => { setVoiceFx(fx); AsyncStorage.setItem('voice-fx', fx).catch(() => {}); await audioRef.current?.setVoice(fx); });
  const toggleMic = () => act(async () => { if (!currentSeat || currentSeat.muted) throw new Error('Take an open seat first. If the host has muted your seat, you can’t speak.'); if (!audioRef.current) throw new Error('Connect to live audio first.'); await audioRef.current.setMicrophone(!micOn); setMicOn(!micOn); });
  const goHome = () => { navigate(''); setDm(null); };
  const featureButtons: { name: string; note: string; key: string; icon: MIcon; colors: [string, string] }[] = [{ name: 'Rankings', note: 'Top gifters', key: 'leaderboard', icon: 'crown', colors: ['#FFB21C', '#FF6A00'] }, { name: 'Events', note: 'This week', key: 'events', icon: 'calendar-star', colors: ['#FF2E74', '#C026D3'] }, { name: 'Families', note: 'Find your gang', key: 'families', icon: 'account-group', colors: ['#8B3DFF', '#3D7BFF'] }, { name: 'Rewards', note: 'Free coins', key: 'tasks', icon: 'gift', colors: ['#00B89C', '#0EA5E9'] }];
  const filteredRooms = rooms.filter(r => (category === 'All' || r.category?.toLowerCase() === category.toLowerCase()) && `${r.title} ${r.description} ${r.category} ${r.code || ''}`.toLowerCase().includes(q.toLowerCase()));
  const plainBack = getBack({ page, giftFromDm, dm, room, navigate, setGiftFromDm, goHome });
  // Leaving a game that is still running asks first (Back button and Android back both come through here).
  const gameRunning = page === 'game' && !!game && game.status === 'playing' && (game.playerIds || []).includes(user?.id) && !(game.forfeited || []).includes(user?.id);
  const back = gameRunning ? () => setLudoQuitAsk(true) : plainBack;


  const scrollRef = useRef<ScrollView>(null);
  const chatRef = useRef<ScrollView>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [page, tab]);
  const [homeTab, setHomeTab] = useState('Live'); const [exploreTab, setExploreTab] = useState('Moments'); const [meTab, setMeTab] = useState('About me');
  const [people, setPeople] = useState<Item[]>([]); const [sheet, setSheet] = useState<'' | 'gift' | 'more' | 'theme' | 'members' | 'emoji' | 'voice' | 'seats' | 'lock' | 'delete'>('');
  // Point 41: people and rooms found by the search box (ID or name).
  const [searchRes, setSearchRes] = useState<{ users: Item[]; rooms: Item[] } | null>(null); const searchSeq = useRef(0);
  useEffect(() => { const t = q.trim(); if (!t || !token) { setSearchRes(null); return; } const n = ++searchSeq.current; const h = setTimeout(() => api('/search?q=' + encodeURIComponent(t)).then((d: Item) => { if (n === searchSeq.current) setSearchRes(d as any); }).catch(() => {}), 150); return () => clearTimeout(h); }, [q, token]);
  // Point 43: Customer Care chat.
  const [supportMsgs, setSupportMsgs] = useState<Item[]>([]); const [supportUnread, setSupportUnread] = useState(0); const [limitRoom, setLimitRoom] = useState<Item | null>(null);
  useEffect(() => { if (token) api('/me/support').then((d: Item) => { setSupportMsgs(d.messages || []); setSupportUnread(d.unread || 0); }).catch(() => {}); }, [token]);
  const [showRoomTasks, setShowRoomTasks] = useState(false);
  const [roomProfile, setRoomProfile] = useState<string | null>(null); const [seatMenu, setSeatMenu] = useState<Item | null>(null); const [inviting, setInviting] = useState(false); const [seatInvite, setSeatInvite] = useState<Item | null>(null);
  const [honor, setHonor] = useState<Item[]>([]); const [visitors, setVisitors] = useState<Item[]>([]); const [peopleQ, setPeopleQ] = useState(''); const [found, setFound] = useState<Item[]>([]); const [burst, setBurst] = useState<Item | null>(null); const [pickColor, setPickColor] = useState<string | null>(null); const [unoHand, setUnoHand] = useState<Item>({ cards: [], playable: [] });
  // Ludo coins: wallet/stats/props from /ludo/me, and the entry fee picked on the setup page.
  const [ludoMe, setLudoMe] = useState<Item | null>(null); const [ludoStake, setLudoStake] = useState(0); const [ludoQuitAsk, setLudoQuitAsk] = useState(false);
  const { soundOn, toggleSound } = useGameSounds(game, page, user?.id);
  const [hometown, setHometown] = useState(''); const [birthday, setBirthday] = useState(''); const [gender, setGender] = useState(''); const [tagsText, setTagsText] = useState(''); const [entryShow, setEntryShow] = useState<Item | null>(null);
  const entryX = useRef(new Animated.Value(-520)).current; const [banner, setBanner] = useState<Item | null>(null); const [speakers, setSpeakers] = useState<string[]>([]); const [slide, setSlide] = useState(0);
  const bannerX = useRef(new Animated.Value(500)).current;
  const joinedAt = useRef<{ id?: string; at: string }>({ at: '' });
  if (room && joinedAt.current.id !== room.id) joinedAt.current = { id: room.id, at: new Date().toISOString() };

  const allPeople: Record<string, Item> = {}; for (const r of rooms) for (const p of r.people || []) allPeople[p.id] = p; for (const p of room?.people || []) allPeople[p.id] = p;
  const who = (id?: string): Item => id === user?.id ? { ...user, name: 'You' } : allPeople[id || ''] || { id, name: 'Guest' };
  const seatedIds: string[] = (room?.seats || []).map((x: Item) => x.userId).filter(Boolean);

  // Android hardware back button
  useEffect(() => { if (Platform.OS !== 'android') return; const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (showRoomTasks) { setShowRoomTasks(false); return true; } if (roomProfile) { setRoomProfile(null); return true; } if (seatMenu) { setSeatMenu(null); return true; } if (sheet) { setSheet(''); return true; } if (page) { back(); return true; } if (tab !== 'Party') { setTab('Party'); return true; } return false; }); return () => sub.remove(); });
  useEffect(() => { if (token && tab === 'Explore' && !people.length) api('/rankings?period=all').then((d: Item[]) => setPeople(d.map(x => x.user))).catch(() => {}); }, [token, tab]);
  // Gifts: unlock GIF gifts and collect today's free gift once signed in.
  useEffect(() => { if (!token) return;
    api('/gifts/giphy-key').then((d: Item) => configureGiphy(d?.apiKey || '')).catch(() => {});
    api('/gifts/catalog').then((d: Item) => rememberGifts(d.gifts || [])).catch(() => {});
    api('/me/free-gifts/claim', 'POST', {}).then((r: Item) => { const meta = giftMetadata(r.giftId); const name = meta ? meta.name + (r.granted > 1 && !meta.name.endsWith('s') ? 's' : '') : 'gifts'; if (r.granted > 0) setNotice(`Your ${r.granted} free ${name} for today are in your Parcel.`); else if (r.reset) setNotice('Your unused free gifts reached the limit and were cleared. New ones arrive tomorrow.'); }).catch(() => {});
  }, [token]);
  // Demo rooms only: simulate who is talking and the odd gift so the sample rooms feel alive. Real rooms show real events only.
  useEffect(() => { if (page !== 'room' || !room?.demo) { setSpeakers(micOn && user ? [user.id] : []); return; } let tick = 0; const t = setInterval(() => { tick++; const others = seatedIds.filter(id => id !== user?.id); const pick = others.filter(() => Math.random() < .35).slice(0, 2); setSpeakers([...pick, ...(micOn && user ? [user.id] : [])]); if (tick % 4 === 0 && others.length > 1) { const a = others[Math.floor(Math.random() * others.length)]; const rest = others.filter(x => x !== a); const b2 = rest[Math.floor(Math.random() * rest.length)]; const g = ['rose', 'heart', 'crown', 'rocket'][Math.floor(Math.random() * 4)]; const key = `demo-${Date.now()}`; showGift({ id: key, key, fromId: a, recipientId: b2, from: who(a), to: who(b2), giftId: g, quantity: [1, 1, 5, 10][Math.floor(Math.random() * 4)] }); } }, 2800); return () => clearInterval(t); }, [page, room?.id, micOn, seatedIds.join()]);
  useEffect(() => { if (!token) return; api('/me/notifications').then((n: Item[]) => { setNotifs(n); setNotifUnread(n.filter(x => !x.read).length); }).catch(() => {}); }, [token]);
  useEffect(() => { const id = page === 'user' ? profile?.id : !page && tab === 'Me' ? user?.id : null; if (!token || !id) return; setHonor([]); api(`/users/${id}/honor`).then(setHonor).catch(() => {}); }, [token, page, tab, profile?.id]);
  useEffect(() => { if (!peopleQ.trim()) { setFound([]); return; } const t = setTimeout(() => api('/people/search?q=' + encodeURIComponent(peopleQ.trim())).then(setFound).catch(() => {}), 350); return () => clearTimeout(t); }, [peopleQ]);
  useEffect(() => { if (page !== 'game' || game?.type !== 'uno' || game.status === 'waiting' || !game.playerIds?.includes(user?.id)) return; api(`/games/${game.id}/uno-hand`).then(setUnoHand).catch(() => {}); }, [page, game?.id, game?.turn, game?.top?.id, game?.phase, JSON.stringify(game?.counts || {})]);
  useEffect(() => { if (banner) setBurst({ ...banner, key: 'b' + banner.key }); }, [banner?.key]);
  useEffect(() => { if (!entrance || entrance.roomId !== room?.id || (entrance.user?.id === user?.id && !entrance.entryGift) || entryShown.current === entrance.key) return; entryShown.current = entrance.key; setEntryShow(entrance); if (entrance.entryGift) return; entryX.setValue(-520); Animated.sequence([Animated.timing(entryX, { toValue: 0, duration: 500, easing: Easing.out(Easing.back(1.1)), useNativeDriver: Platform.OS !== 'web' }), Animated.delay(2400), Animated.timing(entryX, { toValue: 520, duration: 400, useNativeDriver: Platform.OS !== 'web' })]).start(() => setEntryShow(x => x?.key === entrance.key ? null : x)); }, [entrance?.key, room?.id]);
  useEffect(() => { if (!banner) return; bannerX.setValue(500); Animated.sequence([Animated.timing(bannerX, { toValue: 0, duration: 450, easing: Easing.out(Easing.back(1.2)), useNativeDriver: Platform.OS !== 'web' }), Animated.delay(2600), Animated.timing(bannerX, { toValue: -520, duration: 400, useNativeDriver: Platform.OS !== 'web' })]).start(() => setBanner(x => x?.key === banner.key ? null : x)); }, [banner?.key]);
  useEffect(() => { if (page === 'room') setTimeout(() => chatRef.current?.scrollToEnd({ animated: true }), 150); }, [messages.length, page]);
  useEffect(() => { const t = setInterval(() => setSlide(x => (x + 1) % 3), 4500); return () => clearInterval(t); }, []);

  return {
    insets, width, token, setToken, user, setUser, hydrated, setHydrated, tab, setTab, page, setPage, rooms,
    setRooms, posts, setPosts, catalog, setCatalog, room, setRoom, messages, setMessages, dm, setDm, conversations,
    setConversations, wallet, setWallet, q, setQ, category, setCategory, notice, setNotice, error, setError, busy,
    setBusy, loading, setLoading, connected, setConnected, retry, setRetry, socket, bags, setBags, bagTotal,
    setBagTotal, bagCount, setBagCount, queue, setQueue, password, setPassword, name, setName, text, setText,
    title, setTitle, description, setDescription, formCategory, setFormCategory, roomMode, setRoomMode, giftFromDm, setGiftFromDm,
    wallUser, setWallUser, recipient, setRecipient, profile, setProfile, comments, setComments, post, setPost, audioRef, audioConnected, videoTracks, camOn, toggleCamera,
    setAudioConnected, micOn, setMicOn, game, setGame, battle, setBattle, pendingRoom, setPendingRoom, giftEvent,
    setGiftEvent, entrance, setEntrance, reactions, dmEmoji, setDmEmoji, postMedia, setPostMedia, voiceFx, chooseVoice, notifs, setNotifs, notifUnread, setNotifUnread, activeChat, stopAudio,
    api, act, refresh, currentSeat, navigate, loadCatalog, openWallet, enterRoom, leaveRoom, openDm, sendMessage,
    openLudo, quickLudo, ludoConfirm, setLudoConfirm, forceLeaveRoom, leaveLudoSeat, showLudoGuide, dismissLudoGuide,
    seatAction, openProfile, joinAudio, toggleMic, goHome, featureButtons, filteredRooms, back, scrollRef, chatRef,
    homeTab, setHomeTab, exploreTab, setExploreTab, meTab, setMeTab, people, setPeople, sheet, setSheet,
    showRoomTasks, setShowRoomTasks, roomProfile, setRoomProfile, seatMenu, setSeatMenu, inviting, setInviting,
    seatInvite, setSeatInvite, honor, setHonor, visitors, setVisitors, peopleQ, setPeopleQ, found, setFound, burst,
    setBurst, pickColor, setPickColor, unoHand, setUnoHand, ludoMe, setLudoMe, ludoStake, setLudoStake, ludoQuitAsk, setLudoQuitAsk, plainBack, soundOn, toggleSound, hometown, setHometown, birthday, setBirthday, gender,
    setGender, tagsText, setTagsText, entryShow, setEntryShow, entryX, banner, setBanner, speakers, setSpeakers,
    slide, setSlide, bannerX, joinedAt, allPeople, who, seatedIds, inviteToSeat, searchRes, setSearchRes, supportMsgs, setSupportMsgs, supportUnread, setSupportUnread, limitRoom, setLimitRoom,
  };
}
