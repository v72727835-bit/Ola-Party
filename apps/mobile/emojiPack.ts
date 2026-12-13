// 3D emoji pack for rooms (seat reactions) and chats. Art: Microsoft Fluent Emoji 3D (MIT licence), see assets/emoji/CREDITS.md.
import type { ImageSourcePropType } from 'react-native';
export type PackEmoji = { id: string; char: string; src: ImageSourcePropType };
export const emojiPack: PackEmoji[] = [
  { id: 'grinning-face', char: '😀', src: require('./assets/emoji/grinning-face.webp') },
  { id: 'face-with-tears-of-joy', char: '😂', src: require('./assets/emoji/face-with-tears-of-joy.webp') },
  { id: 'face-blowing-a-kiss', char: '😘', src: require('./assets/emoji/face-blowing-a-kiss.webp') },
  { id: 'winking-face', char: '😉', src: require('./assets/emoji/winking-face.webp') },
  { id: 'smiling-face-with-sunglasses', char: '😎', src: require('./assets/emoji/smiling-face-with-sunglasses.webp') },
  { id: 'partying-face', char: '🥳', src: require('./assets/emoji/partying-face.webp') },
  { id: 'pleading-face', char: '🥺', src: require('./assets/emoji/pleading-face.webp') },
  { id: 'zany-face', char: '🤪', src: require('./assets/emoji/zany-face.webp') },
  { id: 'thinking-face', char: '🤔', src: require('./assets/emoji/thinking-face.webp') },
  { id: 'shushing-face', char: '🤫', src: require('./assets/emoji/shushing-face.webp') },
  { id: 'face-with-rolling-eyes', char: '🙄', src: require('./assets/emoji/face-with-rolling-eyes.webp') },
  { id: 'sleeping-face', char: '😴', src: require('./assets/emoji/sleeping-face.webp') },
  { id: 'crying-face', char: '😢', src: require('./assets/emoji/crying-face.webp') },
  { id: 'loudly-crying-face', char: '😭', src: require('./assets/emoji/loudly-crying-face.webp') },
  { id: 'angry-face', char: '😠', src: require('./assets/emoji/angry-face.webp') },
  { id: 'face-screaming-in-fear', char: '😱', src: require('./assets/emoji/face-screaming-in-fear.webp') },
  { id: 'red-heart', char: '❤️', src: require('./assets/emoji/red-heart.webp') },
  { id: 'kiss-mark', char: '💋', src: require('./assets/emoji/kiss-mark.webp') },
  { id: 'rose', char: '🌹', src: require('./assets/emoji/rose.webp') },
  { id: 'fire', char: '🔥', src: require('./assets/emoji/fire.webp') },
  { id: 'hundred-points', char: '💯', src: require('./assets/emoji/hundred-points.webp') },
  { id: 'party-popper', char: '🎉', src: require('./assets/emoji/party-popper.webp') },
  { id: 'clapping-hands', char: '👏', src: require('./assets/emoji/clapping-hands.webp') },
  { id: 'thumbs-up', char: '👍', src: require('./assets/emoji/thumbs-up.webp') },
  { id: 'waving-hand', char: '👋', src: require('./assets/emoji/waving-hand.webp') },
  { id: 'folded-hands', char: '🙏', src: require('./assets/emoji/folded-hands.webp') },
];
export const emojiById: Record<string, PackEmoji> = Object.fromEntries(emojiPack.map(e => [e.id, e]));
export const emojiByChar: Record<string, PackEmoji> = Object.fromEntries(emojiPack.map(e => [e.char, e]));
