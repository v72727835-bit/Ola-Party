// How each Ludo prop looks. Ids and prices come from the API (/ludo/props); this file only holds the colours.
export type DiceLook = { face: string; pip: string; accent: string; border: string };
export type TokenLook = { icon: 'star' | 'heart' | 'crown' | null; ring: string };

export const DICE_LOOKS: Record<string, DiceLook> = {
  'dice-classic': { face: '#FFFFFF', pip: '#1D1238', accent: '#E5484D', border: '#E4E0EE' },
  'dice-midnight': { face: '#1D1238', pip: '#FFFFFF', accent: '#FFC23C', border: '#3B1E7A' },
  'dice-mango': { face: '#FFC23C', pip: '#5A2A00', accent: '#E5484D', border: '#F59E0B' },
  'dice-mint': { face: '#CFFAEA', pip: '#065F46', accent: '#7C3AED', border: '#34D399' },
};
export const TOKEN_LOOKS: Record<string, TokenLook> = {
  'token-classic': { icon: null, ring: '#FFFFFF' },
  'token-star': { icon: 'star', ring: '#FFF3B0' },
  'token-heart': { icon: 'heart', ring: '#FFD1E1' },
  'token-crown': { icon: 'crown', ring: '#FFC23C' },
};
export const diceLook = (id?: string) => DICE_LOOKS[id || ''] || DICE_LOOKS['dice-classic'];
export const tokenLook = (id?: string) => TOKEN_LOOKS[id || ''] || TOKEN_LOOKS['token-classic'];
