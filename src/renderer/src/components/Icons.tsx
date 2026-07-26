/** Minimal inline SVG icon set (no external icon dependency). */
import React from 'react'

type IconProps = { size?: number; className?: string }

const base = (path: React.ReactNode, size = 20, className = ''): React.ReactElement => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {path}
  </svg>
)

export const Icon = {
  Dashboard: (p: IconProps) =>
    base(
      <>
        <rect x="3" y="3" width="7" height="9" />
        <rect x="14" y="3" width="7" height="5" />
        <rect x="14" y="12" width="7" height="9" />
        <rect x="3" y="16" width="7" height="5" />
      </>,
      p.size,
      p.className
    ),
  Servers: (p: IconProps) =>
    base(
      <>
        <rect x="2" y="2" width="20" height="8" rx="2" />
        <rect x="2" y="14" width="20" height="8" rx="2" />
        <path d="M6 6h.01M6 18h.01" />
      </>,
      p.size,
      p.className
    ),
  Console: (p: IconProps) =>
    base(
      <>
        <rect x="2" y="3" width="20" height="18" rx="2" />
        <path d="m7 9 3 3-3 3M13 15h4" />
      </>,
      p.size,
      p.className
    ),
  Plus: (p: IconProps) => base(<path d="M12 5v14M5 12h14" />, p.size, p.className),
  Play: (p: IconProps) => base(<polygon points="6 3 20 12 6 21 6 3" />, p.size, p.className),
  Stop: (p: IconProps) => base(<rect x="5" y="5" width="14" height="14" rx="2" />, p.size, p.className),
  Restart: (p: IconProps) =>
    base(
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
      </>,
      p.size,
      p.className
    ),
  Power: (p: IconProps) =>
    base(
      <>
        <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
        <line x1="12" y1="2" x2="12" y2="12" />
      </>,
      p.size,
      p.className
    ),
  Folder: (p: IconProps) =>
    base(<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />, p.size, p.className),
  Files: (p: IconProps) =>
    base(
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
      </>,
      p.size,
      p.className
    ),
  Settings: (p: IconProps) =>
    base(
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </>,
      p.size,
      p.className
    ),
  Cpu: (p: IconProps) =>
    base(
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="9" y="9" width="6" height="6" />
        <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
      </>,
      p.size,
      p.className
    ),
  Memory: (p: IconProps) =>
    base(
      <>
        <rect x="3" y="7" width="18" height="10" rx="2" />
        <path d="M7 7v10M11 7v10M15 7v10" />
      </>,
      p.size,
      p.className
    ),
  Disk: (p: IconProps) =>
    base(
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="3" />
      </>,
      p.size,
      p.className
    ),
  Users: (p: IconProps) =>
    base(
      <>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>,
      p.size,
      p.className
    ),
  Trash: (p: IconProps) =>
    base(
      <>
        <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      </>,
      p.size,
      p.className
    ),
  Copy: (p: IconProps) =>
    base(
      <>
        <rect x="9" y="9" width="13" height="13" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </>,
      p.size,
      p.className
    ),
  Star: (p: IconProps) =>
    base(
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
      p.size,
      p.className
    ),
  Search: (p: IconProps) =>
    base(
      <>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </>,
      p.size,
      p.className
    ),
  Backup: (p: IconProps) =>
    base(
      <>
        <path d="M21 12a9 9 0 1 1-3-6.7" />
        <path d="M21 3v6h-6" />
      </>,
      p.size,
      p.className
    ),
  Network: (p: IconProps) =>
    base(
      <>
        <rect x="16" y="16" width="6" height="6" rx="1" />
        <rect x="2" y="16" width="6" height="6" rx="1" />
        <rect x="9" y="2" width="6" height="6" rx="1" />
        <path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3M12 12V8" />
      </>,
      p.size,
      p.className
    ),
  Puzzle: (p: IconProps) =>
    base(
      <path d="M19.4 13a2 2 0 0 0 0-4h-1V6a2 2 0 0 0-2-2h-3a2 2 0 1 0-4 0H6a2 2 0 0 0-2 2v3a2 2 0 1 0 0 4v3a2 2 0 0 0 2 2h3a2 2 0 1 1 4 0h3a2 2 0 0 0 2-2v-3z" />,
      p.size,
      p.className
    ),
  Globe: (p: IconProps) =>
    base(
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
      </>,
      p.size,
      p.className
    ),
  Sliders: (p: IconProps) =>
    base(
      <>
        <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
        <path d="M1 14h6M9 8h6M17 16h6" />
      </>,
      p.size,
      p.className
    ),
  Clock: (p: IconProps) =>
    base(
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>,
      p.size,
      p.className
    ),
  List: (p: IconProps) =>
    base(
      <>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <path d="M3 6h.01M3 12h.01M3 18h.01" />
      </>,
      p.size,
      p.className
    )
}
