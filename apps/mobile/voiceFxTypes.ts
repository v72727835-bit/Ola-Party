// The voice changer's voices (same list on every platform).
export type VoiceFx = 'original' | 'ethereal' | 'female' | 'male' | 'childish' | 'heavy-metal' | 'machinery' | 'electric';
export const VOICES: { id: VoiceFx; label: string; icon: string; colors: [string, string] }[] = [
  { id: 'original', label: 'Original', icon: 'microphone', colors: ['#3D7BFF', '#6366F1'] },
  { id: 'ethereal', label: 'Ethereal', icon: 'ghost-outline', colors: ['#7DD3FC', '#818CF8'] },
  { id: 'female', label: 'Female', icon: 'face-woman-shimmer', colors: ['#FF8FB1', '#FF2E74'] },
  { id: 'male', label: 'Male', icon: 'face-man', colors: ['#FF9F1C', '#B45309'] },
  { id: 'childish', label: 'Childish', icon: 'baby-face-outline', colors: ['#FDBA74', '#FB7185'] },
  { id: 'heavy-metal', label: 'Heavy Metal', icon: 'guitar-electric', colors: ['#64748B', '#0F172A'] },
  { id: 'machinery', label: 'Machinery', icon: 'robot-outline', colors: ['#94A3B8', '#475569'] },
  { id: 'electric', label: 'Electric Current', icon: 'flash', colors: ['#FDE047', '#F59E0B'] },
];
