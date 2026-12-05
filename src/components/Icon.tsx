import type { SVGProps } from 'react'

type IconName =
  | 'atom'
  | 'check'
  | 'chevron'
  | 'code'
  | 'copy'
  | 'desktop'
  | 'download'
  | 'external'
  | 'key'
  | 'logo'
  | 'mobile'
  | 'more'
  | 'plus'
  | 'refresh'
  | 'responsive'
  | 'send'
  | 'settings'
  | 'sparkles'
  | 'stop'
  | 'tablet'
  | 'trash'
  | 'user'
  | 'x'

const paths: Record<IconName, React.ReactNode> = {
  atom: <><circle cx="12" cy="12" r="2"/><path d="M19.5 12c0 1.7-3.4 3-7.5 3S4.5 13.7 4.5 12 7.9 9 12 9s7.5 1.3 7.5 3Z"/><path d="M15.8 18.5c-1.5.85-4.3-1.95-6.35-5.5S6.9 6.65 8.35 5.8c1.5-.85 4.3 1.95 6.35 5.5s2.55 6.35 1.1 7.2Z"/><path d="M8.2 18.5c-1.45-.85-.95-4.05 1.1-7.6s4.85-6.35 6.35-5.5c1.45.85.95 4.05-1.1 7.6s-4.85 6.35-6.35 5.5Z"/></>,
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  code: <><path d="m8 9-3 3 3 3"/><path d="m16 9 3 3-3 3"/><path d="m14 5-4 14"/></>,
  copy: <><rect width="13" height="13" x="9" y="9" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>,
  desktop: <><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8m-4-4v4"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 21h14"/></>,
  external: <><path d="M15 3h6v6"/><path d="m10 14 11-11"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></>,
  key: <><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 8.8-8.8M15 8l2 2m1-5 2 2"/></>,
  logo: <><path d="M12 2 4.8 6.1v8.1L12 18.4l7.2-4.2V6.1L12 2Z" fill="currentColor" stroke="none"/><path d="m12 18.4 4.2 2.4-4.2 2.4-4.2-2.4 4.2-2.4Z" fill="currentColor" stroke="none" opacity=".45"/></>,
  mobile: <><rect width="12" height="20" x="6" y="2" rx="2"/><path d="M11 18h2"/></>,
  more: <><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  refresh: <><path d="M20 11a8.1 8.1 0 1 0 .2 4"/><path d="M20 4v7h-7"/></>,
  responsive: <><rect width="18" height="14" x="3" y="5" rx="2"/><path d="M7 2v6M4 5l3 3 3-3M17 22v-6m-3 3 3-3 3 3"/></>,
  send: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.1a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.1A1.7 1.7 0 0 0 4.65 8.5a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.1A1.7 1.7 0 0 0 15.5 4.65a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.15.37.37.7.68.95.3.26.7.4 1.1.4h.1v4h-.1c-.4 0-.8.14-1.1.4-.31.25-.53.58-.68.95Z"/></>,
  sparkles: <><path d="m12 3-1.1 3.4L7.5 7.5l3.4 1.1L12 12l1.1-3.4 3.4-1.1-3.4-1.1L12 3Z"/><path d="m5 14-.8 2.2L2 17l2.2.8L5 20l.8-2.2L8 17l-2.2-.8L5 14Zm13-1-.8 2.2-2.2.8 2.2.8L18 19l.8-2.2L21 16l-2.2-.8L18 13Z"/></>,
  stop: <rect width="12" height="12" x="6" y="6" rx="2" fill="currentColor" stroke="none"/>,
  tablet: <><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M11 18h2"/></>,
  trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  x: <path d="M18 6 6 18M6 6l12 12"/>,
}

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {paths[name]}
    </svg>
  )
}
