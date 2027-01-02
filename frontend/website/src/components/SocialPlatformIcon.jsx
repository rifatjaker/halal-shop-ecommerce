import { getSocialPlatform } from '../lib/socialPlatformIcon';

export default function SocialPlatformIcon({ label, fallback = '🔗', className = 'h-5 w-5', dark = false }) {
  const platform = getSocialPlatform(label);
  if (!platform) {
    return <span className={className} aria-hidden="true">{fallback}</span>;
  }

  const Icon = platform.Icon;
  return (
    <Icon
      className={className}
      style={{ color: dark && platform.darkColor ? platform.darkColor : platform.color }}
      aria-hidden="true"
    />
  );
}
