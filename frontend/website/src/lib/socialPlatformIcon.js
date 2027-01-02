import {
  FaDiscord,
  FaFacebook,
  FaInstagram,
  FaLine,
  FaLinkedin,
  FaPinterest,
  FaReddit,
  FaSnapchat,
  FaThreads,
  FaTiktok,
  FaTelegram,
  FaTwitch,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from 'react-icons/fa6';

const SOCIAL_PLATFORMS = [
  { tokens: ['instagram', 'ig'], emoji: '📸', Icon: FaInstagram, color: '#E4405F' },
  { tokens: ['facebook', 'fb'], emoji: '📘', Icon: FaFacebook, color: '#1877F2' },
  { tokens: ['tiktok'], emoji: '🎵', Icon: FaTiktok, color: '#25F4EE' },
  { tokens: ['youtube', 'yt'], emoji: '▶️', Icon: FaYoutube, color: '#FF0033' },
  { tokens: ['twitter'], emoji: '🐦', Icon: FaXTwitter, color: '#1DA1F2' },
  { tokens: ['x'], emoji: '❎', Icon: FaXTwitter, color: '#111827', darkColor: '#FFFFFF' },
  { tokens: ['whatsapp'], emoji: '💬', Icon: FaWhatsapp, color: '#25D366' },
  { tokens: ['telegram'], emoji: '✈️', Icon: FaTelegram, color: '#26A5E4' },
  { tokens: ['line'], emoji: '💚', Icon: FaLine, color: '#06C755' },
  { tokens: ['linkedin'], emoji: '💼', Icon: FaLinkedin, color: '#0A66C2' },
  { tokens: ['snapchat'], emoji: '👻', Icon: FaSnapchat, color: '#FFFC00' },
  { tokens: ['pinterest'], emoji: '📌', Icon: FaPinterest, color: '#E60023' },
  { tokens: ['threads'], emoji: '🧵', Icon: FaThreads, color: '#111827', darkColor: '#FFFFFF' },
  { tokens: ['twitch'], emoji: '🎮', Icon: FaTwitch, color: '#9146FF' },
  { tokens: ['discord'], emoji: '🎮', Icon: FaDiscord, color: '#5865F2' },
  { tokens: ['reddit'], emoji: '👽', Icon: FaReddit, color: '#FF4500' },
];

export function getSocialPlatform(label) {
  const tokens = String(label ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return SOCIAL_PLATFORMS.find((platform) =>
    platform.tokens.some((token) => tokens.includes(token))
  ) ?? null;
}

export function getSocialPlatformIcon(label, fallback = '🔗') {
  return getSocialPlatform(label)?.emoji || fallback || '🔗';
}
