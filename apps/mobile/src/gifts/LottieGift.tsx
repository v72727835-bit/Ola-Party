import { Image as ExpoImage } from 'expo-image';
import { giftNotoCodepoint } from '../../giftMotion';

// Web preview: the same Noto animation, as Google's animated WebP.
export function LottieGift({ id, size }: { id: string; size: number }) {
  const cp = giftNotoCodepoint[id];
  if (!cp) return null;
  return <ExpoImage source={{ uri: `https://fonts.gstatic.com/s/e/notoemoji/latest/${cp}/512.webp` }} contentFit="contain" style={{ width: size, height: size }} />;
}
export const hasLottie = (id?: string) => !!id && !!giftNotoCodepoint[id];
