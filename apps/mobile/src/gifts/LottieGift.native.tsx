import LottieView from 'lottie-react-native';
import { giftLottie } from '../../giftMotion';

// Real designed animation (Google Noto Animated Emoji, CC BY 4.0), played with Lottie on Android/iOS.
export function LottieGift({ id, size }: { id: string; size: number }) {
  const source = giftLottie(id);
  if (!source) return null;
  return <LottieView source={source as any} autoPlay loop style={{ width: size, height: size }} />;
}
export const hasLottie = (id?: string) => !!id && !!giftLottie(id);
