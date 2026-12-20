// Where the sign-in is kept on the phone. Like the Bingoor apps, the session token lives in the
// Android Keystore / iOS Keychain (expo-secure-store), not in plain app storage. The profile copy
// stays in AsyncStorage. Web has no keychain, so it keeps everything in AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'melo-session';
const TOKEN = 'party.session.token';
const secure = Platform.OS !== 'web';

export type Session = { token: string; user: any };

export async function saveSessionData(data: Session) {
  if (!secure) { await AsyncStorage.setItem(KEY, JSON.stringify(data)); return; }
  await SecureStore.setItemAsync(TOKEN, data.token);
  await AsyncStorage.setItem(KEY, JSON.stringify({ user: data.user }));
}

export async function loadSessionData(): Promise<Session | null> {
  const raw = await AsyncStorage.getItem(KEY); if (!raw) return null;
  let data: any; try { data = JSON.parse(raw); } catch { return null; }
  if (secure) {
    const token = await SecureStore.getItemAsync(TOKEN).catch(() => null);
    if (token) data.token = token;
    // Sessions saved by older versions kept the token in plain storage: move it into the keychain.
    else if (data.token) { await SecureStore.setItemAsync(TOKEN, data.token).catch(() => {}); await AsyncStorage.setItem(KEY, JSON.stringify({ user: data.user })); }
  }
  return data.token ? data : null;
}

export async function clearSessionData() {
  await AsyncStorage.removeItem(KEY);
  if (secure) await SecureStore.deleteItemAsync(TOKEN).catch(() => {});
}
