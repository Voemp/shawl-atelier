import type { JSX } from '@solidjs/web';

interface IconProps {
  class?: string;
}

interface IconBaseProps extends IconProps {
  children?: JSX.Element;
  size?: number;
  strokeWidth?: number;
}

function IconBase(props: IconBaseProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={props.size ?? 16}
      height={props.size ?? 16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={props.strokeWidth ?? 2.2}
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

export function IconUpload(props: IconProps) {
  return (
    <IconBase class={props.class} size={13} strokeWidth={2.3}>
      <path d="M12 3v12" />
      <path d="m17 8-5-5-5 5" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    </IconBase>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <IconBase class={props.class} size={17} strokeWidth={2.4}>
      <path d="M12 15V3" />
      <path d="m7 10 5 5 5-5" />
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    </IconBase>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <IconBase class={props.class} size={14} strokeWidth={3}>
      <path d="M20 6 9 17l-5-5" />
    </IconBase>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <IconBase class={props.class} size={14}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </IconBase>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <IconBase class={props.class} size={15}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </IconBase>
  );
}

export function IconLockKeyhole(props: IconProps) {
  return (
    <IconBase class={props.class} size={13} strokeWidth={2.1}>
      <circle cx="12" cy="16" r="1" />
      <rect x="3" y="10" width="18" height="12" rx="2" />
      <path d="M7 10V7a5 5 0 0 1 10 0v3" />
    </IconBase>
  );
}

export function IconShieldCheck(props: IconProps) {
  return (
    <IconBase class={props.class} size={14}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </IconBase>
  );
}

export function IconRotateCcw(props: IconProps) {
  return (
    <IconBase class={props.class} size={14} strokeWidth={2.3}>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </IconBase>
  );
}
