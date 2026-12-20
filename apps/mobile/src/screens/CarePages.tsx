// Point 43: Chat with Customer Care. Point 45: Terms & Conditions and Privacy Policy.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { s } from '../styles';
import { brand, c } from '../theme';
import { ago } from '../utils';
import type { AppCtx } from '../state/context';

export function renderCarePages(ctx: AppCtx) {
  if (ctx.page === 'support') return <SupportChat ctx={ctx} />;
  if (ctx.page === 'terms') return <LegalPage sections={TERMS} updated="20 December 2026" />;
  if (ctx.page === 'privacy') return <LegalPage sections={PRIVACY} updated="20 December 2026" />;
  return null;
}

function SupportChat({ ctx }: { ctx: AppCtx }) {
  const { api, supportMsgs, setSupportMsgs, setSupportUnread, scrollRef } = ctx;
  const [draft, setDraft] = useState(''); const [sending, setSending] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { api('/me/support/read', 'POST', {}).then(() => setSupportUnread(0)).catch(() => {}); }, [supportMsgs.length]);
  useEffect(() => { const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 60); return () => clearTimeout(t); }, [supportMsgs.length]);
  const send = async () => {
    const text = draft.trim(); if (!text || sending) return; setSending(true); setErr('');
    try { const m = await api('/me/support', 'POST', { text }); setSupportMsgs(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]); setDraft(''); } catch (e: any) { setErr(e.message); } finally { setSending(false); }
  };
  return <>
    <LinearGradient colors={['#FF2E74', '#8B3DFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF33', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name="headset" size={26} color="white" /></View>
      <View style={{ flex: 1 }}><Text style={s.heroTitle}>Customer Care</Text><Text style={s.heroSub}>Ask about coins, gifts, rooms or your account. We usually reply within a few hours, and you get a notification when we do.</Text></View>
    </LinearGradient>
    <View style={{ gap: 12, paddingVertical: 12 }}>
      {!supportMsgs.length && <View style={[s.bubble, { alignSelf: 'flex-start', maxWidth: '86%' }]}><Text style={s.body}>Hi! How can we help you today? Write your question below and our team will answer here.</Text></View>}
      {supportMsgs.map(m => { const mine = m.from === 'user'; return <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%' }}>
        {mine ? <LinearGradient colors={brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.bubble, s.bubbleMine]}><Text style={[s.body, { color: 'white' }]}>{m.text}</Text><Text style={[s.bubbleTime, { color: '#FFFFFFB3' }]}>{ago(m.at)}</Text></LinearGradient>
          : <View style={s.bubble}><Text style={[s.tiny, { color: c.brand, fontWeight: '800' }]}>Customer Care{m.staffName ? ` · ${m.staffName}` : ''}</Text><Text style={s.body}>{m.text}</Text><Text style={s.bubbleTime}>{ago(m.at)}</Text></View>}
      </View>; })}
    </View>
    {!!err && <Text style={[s.small, { color: c.red }]}>{err}</Text>}
    <View style={s.composer}>
      <TextInput accessibilityLabel="Message to Customer Care" placeholder="Type your question..." placeholderTextColor={c.faint} value={draft} onChangeText={setDraft} style={s.composerInput} onSubmitEditing={send} multiline />
      <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!draft.trim() || sending} onPress={send}><LinearGradient colors={brand} style={[s.sendBtn, (!draft.trim() || sending) && { opacity: .5 }]}>{sending ? <ActivityIndicator color="white" size="small" /> : <Ionicons name="send" size={16} color="white" />}</LinearGradient></Pressable>
    </View>
  </>;
}

function LegalPage({ sections, updated }: { sections: [string, string][]; updated: string }) {
  return <View style={{ gap: 16, paddingVertical: 8 }}>
    <Text style={s.small}>Last updated {updated}</Text>
    {sections.map(([h, body]) => <View key={h} style={{ gap: 6 }}><Text style={s.sectionTitle}>{h}</Text><Text style={[s.body, { lineHeight: 22 }]}>{body}</Text></View>)}
    <Text style={s.small}>Questions? Open Me → Chat with Customer Care.</Text>
  </View>;
}

const TERMS: [string, string][] = [
  ['1. About these terms', 'These terms apply when you use Party App, including voice rooms, video and live rooms, games, chat, gifts and the wallet. By creating an account or using the app you agree to them. If you do not agree, please do not use the app.'],
  ['2. Your account', 'You must be at least 18 years old. Give correct details, keep your password private and tell us through Customer Care if you think someone else is using your account. You are responsible for what happens on your account. One person may hold one account.'],
  ['3. Community rules', 'Be respectful. Do not post or stream sexual content, content involving minors, violence, hate, harassment, threats, scams, spam or anything illegal. Do not impersonate other people. Room hosts and admins must moderate their rooms. We may remove content, close rooms, and suspend or delete accounts that break these rules, without notice where safety requires it.'],
  ['4. Rooms', 'Each person can create one Party room, one Video camera room, one Game room and one Live room. A room closes automatically when neither the host nor a room admin has sat on the first seat for 48 hours. Hosts can lock a room with a PIN and add up to 6 admins. Admins can manage seats and music but cannot delete the room.'],
  ['5. Coins, diamonds and gifts', 'Coins, diamonds, gifts, VIP IDs and other virtual items have no cash value outside the app, cannot be transferred except as the app allows, and are not refundable except where the law requires. Prices and features of virtual items may change. We may correct balances that result from errors, fraud or misuse.'],
  ['6. Your content', 'You keep ownership of what you post. You give us permission to host, show and share it inside the app so the service works. Do not upload anything you do not have the right to share.'],
  ['7. Availability', 'We work to keep the app running but cannot promise it will always be available or free of errors. Features may change or be removed.'],
  ['8. Liability', 'To the extent the law allows, Party App is provided "as is" and we are not liable for indirect losses or for content and behaviour of other users.'],
  ['9. Changes', 'We may update these terms. When the changes are important we will tell you in the app. Using the app after an update means you accept the new terms.'],
  ['10. Contact', 'For questions, complaints or to report a problem, use Chat with Customer Care in the Me menu.'],
];

const PRIVACY: [string, string][] = [
  ['1. What we collect', 'Account details you give us (name, email or mobile number, photo, profile details), what you do in the app (rooms you join, seat time, messages, gifts and wallet records), and technical details such as device type and IP address used to keep the service secure.'],
  ['2. Sign-in with Google or Facebook', 'If you sign in with Google or Facebook we receive your name, email address and profile photo from them. We do not receive your Google or Facebook password.'],
  ['3. Voice, video and live rooms', 'Voice and video in rooms are carried in real time through our streaming provider so other people in the room can hear and see you. We do not record room audio or video.'],
  ['4. How we use it', 'To run the app and its features, show your profile to others, deliver messages and notifications, process virtual gifts, keep the community safe (including reviewing reports), prevent fraud, and answer you in Customer Care.'],
  ['5. Who can see what', 'Your public profile (name, photo, ID, level and badges) is visible to other users. Private messages are visible to you and the person you chat with. Customer Care messages are visible to you and our support team. We do not sell your personal data.'],
  ['6. Security', 'Passwords are stored only as secure hashes. On phones your sign-in is kept in the device keychain. Accounts lock for 15 minutes after 10 wrong passwords, and administrator accounts can use an authenticator app. No system is perfectly secure, so please use a strong password and never share it.'],
  ['7. Keeping and deleting data', 'We keep your data while your account is open. You can download your data or delete your account from Settings. Some wallet records are kept after deletion where the law requires.'],
  ['8. Your choices', 'In Settings you can control who can message you, whether your visits show up in Visitors, and which pop-up alerts you get.'],
  ['9. Children', 'Party App is not for anyone under 18. If we learn an account belongs to a child, we delete it.'],
  ['10. Contact', 'For privacy questions or requests, use Chat with Customer Care in the Me menu.'],
];
