import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

function SvgIcon({ size = 18, children, className = '', ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`ic ${className}`.trim()}
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconChart(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M3 3v18h18" />
      <path d="m7 14 4-4 3 3 5-6" />
    </SvgIcon>
  );
}

export function IconHelp(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 0 1 4.7 1.1c0 1.6-2.3 2.1-2.3 3.5" />
      <path d="M12 17.2h.01" />
    </SvgIcon>
  );
}

export function IconVolumeOn(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
    </SvgIcon>
  );
}

export function IconVolumeOff(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="m21 9-6 6" />
      <path d="m15 9 6 6" />
    </SvgIcon>
  );
}

export function IconPhone(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </SvgIcon>
  );
}

export function IconMonitor(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8 20h8" />
      <path d="M12 17v3" />
    </SvgIcon>
  );
}

export function IconGlobe(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8" />
      <path d="M3.6 15h16.8" />
      <path d="M12 3a13.5 13.5 0 0 1 0 18" />
      <path d="M12 3a13.5 13.5 0 0 0 0 18" />
    </SvgIcon>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m9 6 6 6-6 6" />
    </SvgIcon>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m6 9 6 6 6-6" />
    </SvgIcon>
  );
}

export function IconLock(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </SvgIcon>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m5 12 5 5L20 6" />
    </SvgIcon>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7 5.5 18.5 12 7 18.5V5.5Z" />
    </SvgIcon>
  );
}

export function IconRadar(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 12 18.5 5.5" />
    </SvgIcon>
  );
}

export function IconWrench(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.1 2.1-2.2-2.2 2.3-2.9Z" />
    </SvgIcon>
  );
}

export function IconBuilding(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16" />
      <path d="M3 21h18" />
      <path d="M9 7h2" />
      <path d="M13 7h2" />
      <path d="M9 11h2" />
      <path d="M13 11h2" />
      <path d="M10 21v-5h4v5" />
    </SvgIcon>
  );
}

export function IconSparkles(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m12 3 1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6-4.7-1.9 4.7-1.9L12 3Z" />
      <path d="M19 16l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
    </SvgIcon>
  );
}

export function IconSun(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </SvgIcon>
  );
}

export function IconCloud(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7.5 18h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.5a4 4 0 0 0 .5 8.5Z" />
    </SvgIcon>
  );
}

export function IconCloudRain(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M7.5 15.5h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 7a4 4 0 0 0 .5 8.5Z" />
      <path d="M9 18.5v2M12.5 18.5v2M16 18.5v2" />
    </SvgIcon>
  );
}

export function IconBolt(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z" />
    </SvgIcon>
  );
}

export function IconTrendingUp(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="m3 17 6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </SvgIcon>
  );
}

export function IconArrowRight(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </SvgIcon>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <SvgIcon {...props}>
      <path d="M19 12H5" />
      <path d="m11 18-6-6 6-6" />
    </SvgIcon>
  );
}
