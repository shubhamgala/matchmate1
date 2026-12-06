import type { Team } from '../../types/cricket';

interface TeamLogoProps {
  team: Team;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 30,
  md: 40,
  lg: 46,
};

export function TeamLogo({ team, size = 'md' }: TeamLogoProps) {
  const px = SIZE_PX[size];
  const gradientId = `team-grad-${team.id}-${size}`;
  const fontSize = size === 'sm' ? 9.5 : size === 'md' ? 11.5 : 13;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 44 44"
      fill="none"
      aria-label={`${team.name} crest`}
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={team.primaryColor} />
          <stop offset="100%" stopColor={team.secondaryColor} />
        </linearGradient>
      </defs>

      <path
        d="M22 3L37 8.5V20.5C37 30.2 30.6 37.8 22 41C13.4 37.8 7 30.2 7 20.5V8.5L22 3Z"
        fill={`url(#${gradientId})`}
        stroke={team.accentColor}
        strokeOpacity="0.72"
        strokeWidth="1.6"
      />
      <path
        d="M22 6.5L33.5 10.8V20.3C33.5 28 28.4 34.1 22 36.9C15.6 34.1 10.5 28 10.5 20.3V10.8L22 6.5Z"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1"
      />
      <text
        x="22"
        y="25.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, Inter, sans-serif"
        fontWeight="800"
        fontSize={fontSize}
        letterSpacing="0.04em"
      >
        {team.shortName}
      </text>
    </svg>
  );
}
