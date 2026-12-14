import { memo, type ReactNode, type SVGProps } from "react";

/**
 * Generic, vendor-neutral tech glyphs drawn on a 24×24 grid with round 2px strokes.
 * Keys are referenced by the catalog (lib/diagram/catalog) and by mind map node icons.
 */
const ICONS: Record<string, ReactNode> = {
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2.4.6 4 2.4 4 5.5" />
    </>
  ),
  browser: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01" />
    </>
  ),
  mobile: (
    <>
      <rect x="6.5" y="2" width="11" height="20" rx="2.5" />
      <path d="M11 18.5h2" />
    </>
  ),
  desktop: (
    <>
      <rect x="2" y="3.5" width="20" height="13.5" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  sensor: (
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M2.5 12h19M12 2.5c2.5 2.6 3.8 5.8 3.8 9.5s-1.3 6.9-3.8 9.5c-2.5-2.6-3.8-5.8-3.8-9.5s1.3-6.9 3.8-9.5z" />
    </>
  ),
  signpost: <path d="M12 2v20M6 4.5h11l3 3-3 3H6zM18 12.5H7l-3 3 3 3h11z" />,
  zap: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  balancer: (
    <>
      <circle cx="12" cy="4.5" r="2.5" />
      <circle cx="4.5" cy="19.5" r="2.5" />
      <circle cx="12" cy="19.5" r="2.5" />
      <circle cx="19.5" cy="19.5" r="2.5" />
      <path d="M12 7v10M10.6 6.7 5.6 17.3M13.4 6.7l5 10.6" />
    </>
  ),
  gateway: <path d="M3 21V10a9 9 0 0 1 18 0v11M7 21v-9.5a5 5 0 0 1 10 0V21M2 21h20" />,
  firewall: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 9.3h18M3 14.6h18M9 4v5.3M15 4v5.3M6 9.3v5.3M12 9.3v5.3M18 9.3v5.3M9 14.6V20M15 14.6V20" />
    </>
  ),
  router: (
    <>
      <rect x="2" y="14" width="20" height="7" rx="2" />
      <path d="M6 17.5h.01M9.5 17.5h.01M14 17.5h4M12 14V10M8.8 7.8a4.5 4.5 0 0 1 6.4 0M6.3 5.2a8 8 0 0 1 11.4 0" />
    </>
  ),
  switch: (
    <>
      <rect x="2" y="7" width="20" height="10" rx="2" />
      <path d="M5.5 11h2v2h-2zM9.5 11h2v2h-2zM13.5 11h2v2h-2zM17.5 11h1v2h-1z" />
    </>
  ),
  vpn: (
    <>
      <path d="M12 2.5 20 5.5v6c0 5-3.4 8.8-8 10.5-4.6-1.7-8-5.5-8-10.5v-6z" />
      <rect x="9" y="11" width="6" height="5" rx="1" />
      <path d="M10 11V9.5a2 2 0 0 1 4 0V11" />
    </>
  ),
  wifi: <path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a14.5 14.5 0 0 1 20 0M12 19.5h.01" />,
  server: (
    <>
      <rect x="3" y="3" width="18" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="18" height="7.5" rx="2" />
      <path d="M7 6.75h.01M7 17.25h.01M11 6.75h6M11 17.25h6" />
    </>
  ),
  vm: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <rect x="7" y="7" width="10" height="6" rx="1" strokeDasharray="2 1.5" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  container: <path d="M21 7.5 12 3 3 7.5v9L12 21l9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9" />,
  helm: (
    <>
      <circle cx="12" cy="12" r="2.5" />
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 2v7.5M12 14.5V22M2 12h7.5M14.5 12H22M4.9 4.9l5.3 5.3M13.8 13.8l5.3 5.3M19.1 4.9l-5.3 5.3M10.2 13.8l-5.3 5.3" />
    </>
  ),
  lambda: <path d="M6 3.5h3.2L18 20.5M12.6 10.8 6 20.5" />,
  grid: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
    </>
  ),
  cog: (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  chip: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
      <rect x="9.5" y="9.5" width="5" height="5" />
      <path d="M9.5 2v4M14.5 2v4M9.5 18v4M14.5 18v4M2 9.5h4M2 14.5h4M18 9.5h4M18 14.5h4" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),
  memory: (
    <>
      <rect x="2" y="6" width="20" height="10" rx="1.5" />
      <path d="M6 9.5v3M10 9.5v3M14 9.5v3M18 9.5v3M5 16v3M9 16v3M15 16v3M19 16v3" />
    </>
  ),
  queue: (
    <>
      <rect x="2" y="7" width="4" height="10" rx="1" />
      <rect x="8" y="7" width="4" height="10" rx="1" />
      <rect x="14" y="7" width="4" height="10" rx="1" />
      <path d="M19.5 12H22M20.5 10l2 2-2 2" />
    </>
  ),
  stream: <path d="M2 7c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 12c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 17c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0" />,
  disk: (
    <>
      <path d="M2 13 5.5 5h13L22 13" />
      <rect x="2" y="13" width="20" height="8" rx="2" />
      <path d="M6 17h.01M10 17h.01" />
    </>
  ),
  bucket: (
    <>
      <ellipse cx="12" cy="6" rx="8.5" ry="2.8" />
      <path d="M3.5 6 6 19.5c.3 1.5 2.8 2.5 6 2.5s5.7-1 6-2.5L20.5 6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="m21 21-5.5-5.5" />
    </>
  ),
  chart: <path d="M3 3v18h18M7 16v-4M11.5 16V7M16 16v-6.5M20.5 16V4.5" />,
  branch: (
    <>
      <circle cx="6" cy="5.5" r="2.5" />
      <circle cx="6" cy="18.5" r="2.5" />
      <circle cx="18" cy="7.5" r="2.5" />
      <path d="M6 8v8M18 10v.5a4.5 4.5 0 0 1-4.5 4.5H9.5a3.5 3.5 0 0 0-3.2 2" />
    </>
  ),
  repo: (
    <>
      <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="m10 11-2 2 2 2M14 11l2 2-2 2" />
    </>
  ),
  workflow: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <path d="M6.75 10.5v4a2.5 2.5 0 0 0 2.5 2.5h4.25" />
    </>
  ),
  wrench: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />,
  rocket: (
    <>
      <path d="M5 15.5c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 4.5-9 13-9 0 8.5-5 12-9 13z" />
      <circle cx="15" cy="9" r="1.5" />
    </>
  ),
  package: (
    <>
      <rect x="3" y="7.5" width="18" height="13" rx="1.5" />
      <path d="M3 7.5 5 3.5h14l2 4M12 3.5v4M9.5 11.5h5" />
    </>
  ),
  activity: <path d="M2.5 12h4l3-8 5 16 3-8h4" />,
  logs: (
    <>
      <path d="M6 2h9l5 5v15H6z" />
      <path d="M14.5 2v5.5H20M9 12.5h7M9 16.5h7M9 8.5h2.5" />
    </>
  ),
  bell: <path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8.5 2.5 8.5h-17S6 15.5 6 9zM10.3 21a1.9 1.9 0 0 0 3.4 0" />,
  key: (
    <>
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="M10.7 12.3 21 2M16.5 6.5l3 3M14 9l2 2" />
    </>
  ),
  layers: <path d="M12 2.5 2 7.5l10 5 10-5zM2 16.5l10 5 10-5M2 12l10 5 10-5" />,
  plug: <path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4" />,
  braces: <path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" />,
  fileCode: (
    <>
      <path d="M6 2h9l5 5v15H6z" />
      <path d="M14.5 2v5.5H20M10.5 12l-2 2.5 2 2.5M14.5 12l2 2.5-2 2.5" />
    </>
  ),
  flask: <path d="M9 2.5h6M10 2.5v7L4.2 19.6A1.2 1.2 0 0 0 5.3 21.5h13.4a1.2 1.2 0 0 0 1.1-1.9L14 9.5v-7M7 15h10" />,
  bug: (
    <>
      <rect x="7.5" y="6" width="9" height="15" rx="4.5" />
      <path d="M12 11v10M7.5 12H3.5M20.5 12h-4M7.5 17H4.5M19.5 17h-3M9 6.5 7 3.5M15 6.5l2-3" />
    </>
  ),
  sparkles: <path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9zM19 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />,
  shield: <path d="M12 2.5 20 5.5v6c0 5-3.4 8.8-8 10.5-4.6-1.7-8-5.5-8-10.5v-6zM8.5 12l2.5 2.5 4.5-4.5" />,
  mail: (
    <>
      <rect x="2" y="4.5" width="20" height="15" rx="2" />
      <path d="m2.5 6.5 9.5 6.5 9.5-6.5" />
    </>
  ),
  card: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 15h4" />
    </>
  ),
  cloud: <path d="M7 19a5 5 0 0 1-.7-9.95A6.5 6.5 0 0 1 18.5 9 4.6 4.6 0 0 1 18 19z" />,
  network: (
    <>
      <rect x="9" y="2" width="6" height="6" rx="1" />
      <rect x="2" y="16" width="6" height="6" rx="1" />
      <rect x="16" y="16" width="6" height="6" rx="1" />
      <path d="M5 16v-3h14v3M12 8v5" />
    </>
  ),
  subnet: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 12h18M12 3v18" />
    </>
  ),
  pin: (
    <>
      <path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  building: <path d="M4 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M16 10h3a1 1 0 0 1 1 1v11M2 22h20M8 6h4M8 10h4M8 14h4M8 18h4" />,
  frame: <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M10 3h4M10 21h4M3 10v4M21 10v4" />,
  note: <path d="M4 4h16v10l-6 6H4zM14 20v-6h6" />,
  code: <path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" />,
  text: <path d="M4 7V4h16v3M12 4v16M9 20h6" />,
  lightbulb: <path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-4 11.6c.6.5 1 1.3 1 2.1V17h6v-.8c0-.8.4-1.6 1-2.1a6.5 6.5 0 0 0-4-11.6z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m7.5 12 3 3 6-6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6.5V12l3.5 2" />
    </>
  ),
  terminal: (
    <>
      <rect x="2" y="3.5" width="20" height="17" rx="2" />
      <path d="m6 9 3.5 3L6 15M12 15.5h6" />
    </>
  ),

  // ---- Electronics ----
  mcu: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="1.5" />
      <path d="M10.5 3a1.5 1.5 0 0 0 3 0M4 7h3M4 10.5h3M4 14h3M4 17.5h3M17 7h3M17 10.5h3M17 14h3M17 17.5h3" />
    </>
  ),
  pcb: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="6.5" cy="7.5" r="1.3" />
      <circle cx="13.5" cy="14" r="1.3" />
      <circle cx="6.5" cy="16.5" r="1.3" />
      <circle cx="17.5" cy="7.7" r="1.3" />
      <path d="M7.8 7.5H11l2.5 2.5v2.7M7.8 16.5h9.7V9" />
    </>
  ),
  resistor: <path d="M2 12h4l1.5-3 3 6 3-6 3 6 1.5-3h4" />,
  capacitor: <path d="M2 12h8M14 12h8M10 6v12M14 6v12" />,
  inductor: <path d="M2 14h1.5a2.5 2.5 0 0 1 5 0 2.5 2.5 0 0 1 5 0 2.5 2.5 0 0 1 5 0H22" />,
  diode: <path d="M2 12h6M16 12h6M8 6.5v11l8-5.5zM16 6.5v11" />,
  led: <path d="M2 14h5M15 14h7M7 9v10l8-5zM15 9v10M14 6.5l3-3M15 3.5h2v2M17.5 7.5l3-3M18.5 4.5h2v2" />,
  transistor: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M3 12h6M9 7.5v9M9 10.5 15 6V2.5M9 13.5l6 4.5v3.5M12.4 17.9l2.6.1-.9-2.5" />
    </>
  ),
  battery: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="2" />
      <path d="M22 10.5v3M6 10v4M9.5 10v4M13 10v4" />
    </>
  ),
  power: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7.5 9h3M9 7.5v3M13.5 9h3M7 15.5c1.2-1.8 2.3-1.8 3.5 0s2.3 1.8 3.5 0 2.3-1.8 3 0" />
    </>
  ),
  ground: <path d="M12 3v9M5 12h14M8 16h8M10.5 20h3" />,
  antenna: <path d="M12 9v12.5M5 3h14l-7 6zM8 21.5h8" />,
  motor: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M8.5 15.5v-7l3.5 4 3.5-4v7M2 12h2M20 12h2" />
    </>
  ),
  relay: (
    <>
      <rect x="3" y="6" width="6" height="12" rx="1" />
      <path d="M3 18 9 6M12 18h3l5-6M20 18h2M10 12h1.5M13.5 12h1.5" />
    </>
  ),
  scope: (
    <>
      <rect x="2" y="3.5" width="20" height="14" rx="2" />
      <path d="M5 11c1.5-4 3-4 4.5 0s3 4 4.5 0 3-4 4.5 0M8 21h8M12 17.5V21" />
    </>
  ),

  // ---- Marketing ----
  megaphone: <path d="M3 10v4a1 1 0 0 0 1 1h3l8 5V4L7 9H4a1 1 0 0 0-1 1zM7.5 15.3 9 20.5h2.5l-1-4.2M19 9a4 4 0 0 1 0 6" />,
  share: (
    <>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5" />
    </>
  ),
  ad: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M6 15.5 8.5 8.5 11 15.5M7 13h3M14 8.5v7h1.5a3.5 3.5 0 0 0 0-7z" />
    </>
  ),
  newsletter: <path d="M6 10.5V3h12v7.5M9 6.5h6M9 9.5h3M3 9.5V20h18V9.5M3 9.5l9 6 9-6" />,
  layout: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 8h18M7 12h10M7 16h4M14 16h3" />
    </>
  ),
  funnel: <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />,
  userPlus: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21c0-4 3.1-6.5 7-6.5s7 2.5 7 6.5M19 8v6M16 11h6" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="6" />
      <path d="M8.5 14 7 21.5l5-3 5 3-1.5-7.5" />
    </>
  ),
  pen: <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4zM14.5 5.5l3 3" />,
  calendar: (
    <>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </>
  ),
  gauge: (
    <>
      <circle cx="12" cy="16" r="1.5" />
      <path d="M3 17.5a9 9 0 1 1 18 0M13 14.8l3.5-5" />
    </>
  ),
  star: <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" />,

  // ---- Finance ----
  wallet: (
    <>
      <rect x="2.5" y="6" width="19" height="14" rx="2" />
      <path d="M5.5 6 15 3l1.2 3M21.5 11h-4a2 2 0 0 0 0 4h4" />
    </>
  ),
  trendUp: <path d="M2.5 17.5 9 11l4 4 8.5-8.5M15 6.5h6.5V13" />,
  trendDown: <path d="M2.5 6.5 9 13l4-4 8.5 8.5M15 17.5h6.5V11" />,
  cashflow: <path d="M3 8h15M14.5 4.5 18 8l-3.5 3.5M21 16H6M9.5 12.5 6 16l3.5 3.5" />,
  invoice: <path d="M6 2h9l5 5v15H6zM14.5 2v5.5H20M9 9h2.5M9 13h7M9 16.5h7M13 19.5h3" />,
  bank: <path d="M3 9.5 12 3.5l9 6zM6 12v6M10 12v6M14 12v6M18 12v6M4 18.5h16M2.5 21.5h19" />,
  sprout: <path d="M12 21v-9M12 12C12 7.5 9 5 4 5c0 4.5 3 7 8 7zM12 14c0-4 2.7-6.5 7.5-6.5 0 4-2.7 6.5-7.5 6.5zM7 21h10" />,
  forecast: (
    <>
      <path d="M3 3v18h18M7 15l4-5 3 3" />
      <path d="m14 13 6-7" strokeDasharray="2 2.5" />
    </>
  ),
  percent: (
    <>
      <circle cx="7" cy="7" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
      <path d="M19 5 5 19" />
    </>
  ),
  coins: (
    <>
      <ellipse cx="9" cy="6" rx="6" ry="2.5" />
      <path d="M3 6v8c0 1.4 2.7 2.5 6 2.5M3 10c0 1.4 2.7 2.5 6 2.5" />
      <ellipse cx="15" cy="13" rx="6" ry="2.5" />
      <path d="M9 13v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5" />
    </>
  ),
  tag: <path d="M2.5 12.5V4A1.5 1.5 0 0 1 4 2.5h8.5l9 9a1.5 1.5 0 0 1 0 2.1l-7.9 7.9a1.5 1.5 0 0 1-2.1 0zM7.5 7.5h.01" />,
  risk: <path d="M12 3 2 20.5h20zM12 10v4.5M12 17.5h.01" />,
  dollar: <path d="M12 2v20M16.5 6.5C16 5 14.4 4.5 12 4.5c-2.8 0-4.5 1.3-4.5 3.3 0 4.7 9 2.4 9 7.4 0 2-1.8 3.3-4.5 3.3-2.6 0-4.3-.7-4.8-2.4" />,

  // ---- Accounting ----
  book: <path d="M4 19.5v-14A2.5 2.5 0 0 1 6.5 3H20v14H6.5A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5M9 7.5h7M9 11h5" />,
  docEdit: <path d="M12 22H6V2h9l5 5v5M14.5 2v5.5H20M9 10h6M9 14h3M14 21.5l.5-2.5 5-5 2 2-5 5z" />,
  tAccount: <path d="M3 5h18M12 5v15M5.5 9.5h4M14.5 9.5h4M5.5 13h3M14.5 13h3" />,
  scale: <path d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a2.5 2.5 0 0 0 5 0zM20 7l-2.5 6a2.5 2.5 0 0 0 5 0z" />,
  report: <path d="M6 2h9l5 5v15H6zM14.5 2v5.5H20M9.5 18v-3M12.5 18v-6M15.5 18v-4.5" />,
  listTree: <path d="M4 4.5h16M7 4.5v15M7 12h3M7 19.5h3M13 12h7M13 19.5h7" />,
  inbox: <path d="M3 13h5l1.5 3h5l1.5-3h5M3 13l3-8h3M15 5h3l3 8M3 13v6.5A1.5 1.5 0 0 0 4.5 21h15a1.5 1.5 0 0 0 1.5-1.5V13M12 2.5v7M9.5 7l2.5 2.5L14.5 7" />,
  outbox: <path d="M3 13h5l1.5 3h5l1.5-3h5M3 13l3-8h3M15 5h3l3 8M3 13v6.5A1.5 1.5 0 0 0 4.5 21h15a1.5 1.5 0 0 0 1.5-1.5V13M12 10V2.5M9.5 5 12 2.5 14.5 5" />,
  receipt: <path d="M5 2.5v19l2.3-1.5 2.4 1.5 2.3-1.5 2.3 1.5 2.4-1.5 2.3 1.5v-19L16.7 4l-2.4-1.5L12 4 9.7 2.5 7.3 4zM9 9h6M9 12.5h6M9 16h3.5" />,
  taxDoc: (
    <>
      <path d="M6 2h9l5 5v15H6zM14.5 2v5.5H20M15 11l-5.5 7" />
      <circle cx="9.8" cy="11.8" r="1.2" />
      <circle cx="14.7" cy="17.2" r="1.2" />
    </>
  ),
  payroll: (
    <>
      <circle cx="9" cy="7.5" r="3.5" />
      <circle cx="17.5" cy="16.5" r="4.5" />
      <path d="M2.5 20c0-3.5 2.9-5.5 6.5-5.5 1.3 0 2.5.3 3.5.8M17.5 14.3v4.4" />
    </>
  ),
  audit: (
    <>
      <circle cx="16.5" cy="16.5" r="3.5" />
      <path d="M12 21.5H6V2h9l5 5v4M14.5 2v5.5H20M9 9h3M9 12.5h2M19 19l2.5 2.5" />
    </>
  ),
  checks: <path d="m2 12.5 4 4 8-9M12 15.5l1 1 8-9" />,
  factory: <path d="M2.5 21V11l5.5 3.5V11l5.5 3.5V4H20v17zM2 21h20M6.5 18h2M12.5 18h2M17 9h1" />,
  calendarCheck: (
    <>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4M9 15l2 2 4-4" />
    </>
  ),
};

export const ICON_NAMES = Object.keys(ICONS);

export const TechIcon = memo(function TechIcon({ name, ...props }: { name: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {ICONS[name] ?? ICONS.grid}
    </svg>
  );
});
