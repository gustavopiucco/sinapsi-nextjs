import type { ReactNode } from "react";

/**
 * Generic, vendor-neutral glyphs drawn on a 24×24 grid with round strokes (drawn by `TechIcon`,
 * in ./index). Keys are referenced by the catalog (lib/diagram/catalog), by templates and by the
 * nodes' `icon`; their search words are in ./keywords.
 */
export const GLYPHS: Record<string, ReactNode> = {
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

  // ---- Games: engine ----
  engine: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 6v2M12 16v2M6 12h2M16 12h2M7.8 7.8l1.4 1.4M14.8 14.8l1.4 1.4M7.8 16.2l1.4-1.4M14.8 9.2l1.4-1.4" />
    </>
  ),
  loop: <path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3M18 2.5v4.2h-4.2M6 21.5v-4.2h4.2" />,
  ecs: (
    <>
      <rect x="2.5" y="9" width="6" height="6" rx="1" />
      <rect x="15.5" y="2.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="9.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
      <path d="M8.5 12h7M12 12V5h3.5M12 12v7h3.5" />
    </>
  ),
  entity: (
    <>
      <path d="M12 2.5 21.5 12 12 21.5 2.5 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  scene: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2" />
      <path d="m2.5 16 5-5 4 4 3-3 7 7" />
      <circle cx="16" cy="8.5" r="1.5" />
    </>
  ),
  sceneGraph: (
    <>
      <circle cx="12" cy="4.5" r="2" />
      <circle cx="5" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
      <circle cx="5" cy="19.5" r="2" />
      <circle cx="12" cy="19.5" r="2" />
      <path d="M10.6 5.9 6.4 10.6M13.4 5.9l4.2 4.7M5 14v3.5M6.4 13.4l4.2 4.7" />
    </>
  ),
  prefab: (
    <>
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M5.5 16h-1A1.5 1.5 0 0 1 3 14.5v-10A1.5 1.5 0 0 1 4.5 3h10A1.5 1.5 0 0 1 16 4.5v1M12 14.5h5M14.5 12v5" />
    </>
  ),
  scroll: (
    <path d="M5 3h12a2 2 0 0 1 2 2v12M5 3a2 2 0 0 0-2 2v2h4M5 3a2 2 0 0 1 2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2H11v2a2 2 0 0 1-2 2M10 8h5M10 12h5" />
  ),
  eventBus: (
    <>
      <circle cx="6" cy="4.5" r="1.5" />
      <circle cx="12" cy="4.5" r="1.5" />
      <circle cx="6" cy="19.5" r="1.5" />
      <circle cx="18" cy="19.5" r="1.5" />
      <path d="M2.5 12h19M6 6v12M12 6v6M18 12v6" />
    </>
  ),
  fsm: (
    <>
      <circle cx="5.5" cy="12" r="3" />
      <circle cx="18.5" cy="5.5" r="3" />
      <circle cx="18.5" cy="18.5" r="3" />
      <path d="m8.2 10.6 7.6-3.8M8.2 13.4l7.6 3.8M18.5 8.5v7" />
    </>
  ),
  inputs: (
    <>
      <rect x="2" y="9" width="13" height="10" rx="1.5" />
      <rect x="17" y="10" width="5" height="8" rx="2.5" />
      <path d="M5 12.5h.01M8.5 12.5h.01M12 12.5h.01M5.5 16h6M19.5 10V6.5c0-1.5-1-2.5-2.5-2.5" />
    </>
  ),
  jobs: <path d="M3 5h12M3 12h16M3 19h9M12 2l3 3-3 3M16 9l3 3-3 3M9 16l3 3-3 3" />,
  memPool: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M3 15h18M9 3v6M14 9v6M8 15v6" />
    </>
  ),
  save: <path d="M4 3h13l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM7 3v5h9V3M7 21v-7h10v7" />,
  profiler: <path d="M2.5 20.5h19M2.5 16h17M4.5 11.5h10M6.5 7h5M8.5 2.5h2" />,

  // ---- Games: rendering ----
  renderPipe: (
    <>
      <rect x="2" y="9" width="5" height="6" rx="1" />
      <rect x="9.5" y="9" width="5" height="6" rx="1" />
      <rect x="17" y="9" width="5" height="6" rx="1" />
      <path d="M7 12h2.5M14.5 12H17M4.5 9V5.5h15V9" />
    </>
  ),
  renderPass: (
    <>
      <rect x="2.5" y="4" width="13" height="10" rx="1.5" />
      <rect x="8.5" y="10" width="13" height="10" rx="1.5" />
    </>
  ),
  cmdBuffer: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M7 7.5h.01M7 12h.01M7 16.5h.01M10.5 7.5H17M10.5 12H17M10.5 16.5h4" />
    </>
  ),
  gfxApi: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="1.5" />
      <circle cx="9" cy="12" r="3" />
      <path d="M15 10h4M15 14h4M5 18v3M9 18v3M13 18v3" />
    </>
  ),
  shader: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M16 5c2 1.6 3.3 4 3.3 7s-1.3 5.4-3.3 7M13 3c1.7 2.4 2.6 5.5 2.6 9s-.9 6.6-2.6 9" />
    </>
  ),
  computeShader: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="2" />
      <path d="M10 9.5 8 12l2 2.5M14 9.5l2 2.5-2 2.5M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
    </>
  ),
  material: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M7.5 8.5a5 5 0 0 1 4-3M2.5 13c3 2 6 2.5 9.5 2.5s6.5-.5 9.5-2.5" />
    </>
  ),
  camera: (
    <>
      <rect x="2" y="7" width="13" height="11" rx="2" />
      <path d="m15 11 6-3.5v10L15 14" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </>
  ),
  shadow: (
    <>
      <circle cx="10" cy="9" r="5" />
      <path d="M8 21c-2.5 0-4-.9-4-2s1.5-2 4-2h8c2.5 0 4 .9 4 2s-1.5 2-4 2zM21 2.5l-3 2" />
    </>
  ),
  gbuffer: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <rect x="13" y="3" width="8" height="8" rx="1" />
      <rect x="3" y="13" width="8" height="8" rx="1" />
      <rect x="13" y="13" width="8" height="8" rx="1" />
      <path d="m5.5 8.5 3-3M15.5 7h3M15.5 18.5l3-3" />
    </>
  ),
  renderTarget: (
    <>
      <rect x="5" y="2.5" width="16.5" height="13" rx="1.5" />
      <path d="M2.5 6v13.5a2 2 0 0 0 2 2H18M5 12l4-4 4 4 3-3 5.5 5.5" />
    </>
  ),
  postFx: <path d="M3 21 15 9l-2-2L1 19zM15 3v3M16.5 4.5h-3M20 2v2M21 3h-2M20 10v3M21.5 11.5h-3" />,
  rayTrace: (
    <>
      <circle cx="5" cy="5" r="2.5" />
      <path d="M6.6 7 12 21l4-10 5.5 6M2.5 21h19" />
    </>
  ),
  culling: (
    <>
      <path d="M3 12 21 4.5v15z" />
      <circle cx="15" cy="12" r="2" />
    </>
  ),
  lod: (
    <>
      <circle cx="5" cy="12" r="3.5" />
      <path d="m12 8.5 3 1.75v3.5L12 15.5l-3-1.75v-3.5zM19.5 9 22 15h-5z" />
    </>
  ),
  particles: (
    <>
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="5" cy="6" r="1" />
      <circle cx="19" cy="5" r="1.5" />
      <circle cx="18" cy="17.5" r="1" />
      <circle cx="6" cy="18" r="1.5" />
      <path d="M12 3.5h.01M20.5 11h.01M3.5 12h.01M12 20.5h.01" />
    </>
  ),
  skybox: <path d="M8 3h8v6h5v6h-5v6H8v-6H3V9h5zM8 9h8v6H8z" />,
  upscale: (
    <>
      <rect x="2.5" y="13" width="8.5" height="8.5" rx="1" />
      <path d="M2.5 9V4A1.5 1.5 0 0 1 4 2.5h16A1.5 1.5 0 0 1 21.5 4v16a1.5 1.5 0 0 1-1.5 1.5h-5M14 10l4.5-4.5M14 5.5h4.5V10" />
    </>
  ),

  // ---- Games: assets ----
  cube: <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7zM3.5 7l8.5 4.5L20.5 7M12 11.5v10" />,
  mesh: <path d="m3 5 9-2.5L21 5l-2 14-7 2.5L5 19zM3 5l9 6 9-6M12 2.5V11M5 19l7-8 7 8M12 11v10.5" />,
  texture: <path d="M3 3h18v12l-6 6H3zM21 15h-6v6M3 9h18M9 3v18M15 3v12M3 15h12" />,
  sprite: <path d="M8 3h8v3h2v6h-2v3h2v6h-4v-3h-4v3H6v-6h2v-3H6V6h2zM10 8.5h.01M14 8.5h.01" />,
  atlas: (
    <>
      <rect x="2.5" y="2.5" width="19" height="19" rx="1.5" />
      <path d="M2.5 10h10M12.5 2.5v19M12.5 14h9M7 10v11.5" />
    </>
  ),
  tilemap: (
    <>
      <path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18" />
      <path d="M3.5 15.5h5v5h-5zM9.5 15.5h5v5h-5zM9.5 9.5h5v5h-5zM15.5 3.5h5v5h-5z" fill="currentColor" stroke="none" opacity={0.35} />
    </>
  ),
  skeleton: (
    <>
      <circle cx="12" cy="4" r="2" />
      <circle cx="7" cy="12" r="1" />
      <circle cx="17" cy="12" r="1" />
      <path d="M12 6v8M12 9l-4.2 2.5M12 9l4.2 2.5M12 14l-4 7M12 14l4 7" />
    </>
  ),
  animClip: <path d="M2.5 5h19M2.5 19h19M2.5 12h19M6 9l3 3-3 3-3-3zM15 9l3 3-3 3-3-3z" />,
  font: (
    <>
      <path d="M2.5 19 8 5l5.5 14M4.5 14h7M21 13v6" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  level: <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20" />,
  terrain: <path d="m2 20 6.5-11 4 6.5 3-4.5L22 20zM6 13l2.5 1.5 2-1" />,
  assetPipe: <path d="M2.5 7h6l3 5-3 5h-6l3-5zM13 7h6l3 5-3 5h-6l3-5z" />,
  assetBundle: (
    <>
      <rect x="2.5" y="3.5" width="19" height="5" rx="1" />
      <path d="M4 8.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19V8.5M10 12.5h4" />
    </>
  ),

  // ---- Games: gameplay ----
  physics: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M12 13v6M9 16.5l3 3 3-3M3 21.5h18" />
    </>
  ),
  collision: (
    <>
      <rect x="2.5" y="8" width="9" height="9" rx="1" />
      <circle cx="16" cy="12.5" r="5" />
      <path d="M12 2.5V5M8 4l1.3 1.8M16 4l-1.3 1.8" />
    </>
  ),
  rigidBody: (
    <>
      <rect x="9.5" y="6.5" width="11" height="11" rx="1.5" />
      <path d="M2.5 9h4.5M3.5 12.5H7M2.5 16H7" />
    </>
  ),
  navmesh: <path d="M2.5 17 7 7l8 2 6.5 8-9 4zM7 7l5.5 14M15 9l-2.5 12" />,
  path: (
    <>
      <circle cx="5" cy="19" r="2.5" />
      <path d="M19 3.5a3 3 0 0 0-3 3c0 2.2 3 5 3 5s3-2.8 3-5a3 3 0 0 0-3-3z" />
      <path d="M7.5 19H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h4" strokeDasharray="2 2.5" />
    </>
  ),
  btree: (
    <>
      <rect x="9" y="2.5" width="6" height="5" rx="1" />
      <rect x="2.5" y="16.5" width="6" height="5" rx="1" />
      <rect x="9" y="16.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
      <path d="M12 7.5V12M5.5 16.5V12h13v4.5M12 12v4.5" />
    </>
  ),
  npc: (
    <>
      <rect x="4" y="7" width="16" height="13" rx="3" />
      <path d="M12 3v4M9 12.5h.01M15 12.5h.01M9 16.5h6M2 12.5v3M22 12.5v3" />
    </>
  ),
  animator: (
    <>
      <circle cx="14" cy="4" r="2" />
      <path d="m6 21 3.5-6 3 2.5V22M5 10l3.5-1.5 3-1 3 2.5 3.5 1M11.5 7.5 9.5 15" />
    </>
  ),
  hud: (
    <>
      <rect x="2" y="3.5" width="20" height="17" rx="2" />
      <circle cx="17.5" cy="15.5" r="2" />
      <path d="M5 7h6M5 16.5h2M8.5 16.5h2" />
    </>
  ),
  inventory: <path d="M6 8a6 6 0 0 1 12 0v11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5zM9.5 4.7V3h5v1.7M9 14h6v3.5H9z" />,
  quest: <path d="M5 21.5v-18h13l-2.5 4.5 2.5 4.5H5" />,
  dialogue: (
    <path d="M3 4.5h11A1.5 1.5 0 0 1 15.5 6v6a1.5 1.5 0 0 1-1.5 1.5H8l-3.5 3v-3H3A1.5 1.5 0 0 1 1.5 12V6A1.5 1.5 0 0 1 3 4.5zM18 9h2.5A1.5 1.5 0 0 1 22 10.5V17a1.5 1.5 0 0 1-1.5 1.5H20v3l-3.5-3H12a1.5 1.5 0 0 1-1.5-1.5v-1" />
  ),
  dice: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" />
    </>
  ),

  // ---- Games: audio ----
  speaker: <path d="M3 9.5v5h4l5 4.5v-14L7 9.5zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />,
  mixer: (
    <>
      <rect x="3" y="9" width="4" height="4" rx="1" />
      <rect x="10" y="15" width="4" height="4" rx="1" />
      <rect x="17" y="6" width="4" height="4" rx="1" />
      <path d="M5 3v6M5 13v8M12 3v12M12 19v2M19 3v3M19 10v11" />
    </>
  ),
  spatial: (
    <>
      <circle cx="12" cy="12" r="2.5" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" />
      <path d="M12 2.5v3M12 18.5v3" />
    </>
  ),
  music: (
    <>
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
      <path d="M9 18V5l11-2v13" />
    </>
  ),
  waveform: <path d="M2.5 12H4M6 8v8M9.5 4v16M13 9v6M16.5 6v12M20 10v4M21.5 12h.01" />,

  // ---- Games: network ----
  netcode: (
    <>
      <rect x="2" y="8" width="5" height="8" rx="1" />
      <rect x="17" y="8" width="5" height="8" rx="1" />
      <path d="M7 10.5h10M14.5 8l2.5 2.5M17 13.5H7M9.5 16 7 13.5" />
    </>
  ),
  gameServer: (
    <>
      <rect x="3" y="3" width="18" height="8" rx="1.5" />
      <rect x="3" y="13" width="18" height="8" rx="1.5" />
      <path d="M6.5 7h.01M6.5 17h.01M14 5l3 2-3 2zM14 15l3 2-3 2z" />
    </>
  ),
  matchmaking: (
    <>
      <circle cx="6" cy="7" r="3" />
      <circle cx="18" cy="7" r="3" />
      <path d="M1.5 19c0-3 2-5 4.5-5s4.5 2 4.5 5M13.5 19c0-3 2-5 4.5-5s4.5 2 4.5 5M10 9.5h4M12.5 8l1.5 1.5-1.5 1.5" />
    </>
  ),
  lobby: (
    <>
      <circle cx="9" cy="12" r="1.8" />
      <circle cx="15" cy="12" r="1.8" />
      <path d="M3 21V5l9-2.5L21 5v16M2 21h20M6.5 18c0-1.5 1.1-2.5 2.5-2.5s2.5 1 2.5 2.5M12.5 18c0-1.5 1.1-2.5 2.5-2.5s2.5 1 2.5 2.5" />
    </>
  ),
  relayNode: (
    <>
      <circle cx="4" cy="12" r="2" />
      <circle cx="20" cy="12" r="2" />
      <rect x="9" y="7.5" width="6" height="9" rx="1" />
      <path d="M6 12h3M15 12h3M11 10.5h2" />
    </>
  ),
  p2p: (
    <>
      <circle cx="5" cy="5" r="2.5" />
      <circle cx="19" cy="5" r="2.5" />
      <circle cx="5" cy="19" r="2.5" />
      <circle cx="19" cy="19" r="2.5" />
      <path d="M7.5 5h9M7.5 19h9M5 7.5v9M19 7.5v9M6.8 6.8l10.4 10.4M17.2 6.8 6.8 17.2" />
    </>
  ),
  replication: (
    <>
      <rect x="2.5" y="3" width="8" height="8" rx="1.5" />
      <rect x="13.5" y="13" width="8" height="8" rx="1.5" />
      <path d="M14 4.5h3.5A2.5 2.5 0 0 1 20 7v3M18 8l2 2 2-2M10 19.5H6.5A2.5 2.5 0 0 1 4 17v-3M6 16l-2-2-2 2" />
    </>
  ),
  prediction: (
    <>
      <circle cx="7" cy="12" r="3.5" />
      <circle cx="17.5" cy="12" r="3.5" strokeDasharray="2 2" />
      <path d="M10.5 12H14" />
    </>
  ),
  lagComp: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" />,
  rollback: <path d="M11 6 3 12l8 6zM21 6l-8 6 8 6z" />,
  tick: <path d="M2.5 12h19M4 9v6M8 9v6M12 7.5v9M16 9v6M20 9v6" />,
  snapshot: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
    </>
  ),
  rpc: (
    <>
      <rect x="2.5" y="4" width="7" height="16" rx="1.5" />
      <rect x="14.5" y="4" width="7" height="16" rx="1.5" />
      <path d="M9.5 9h5M12.5 7l2 2-2 2M14.5 15h-5M11.5 13l-2 2 2 2" />
    </>
  ),
  packet: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6.5 9.5v5M10 9.5h2.5v5H10zM16 9.5v5M18.5 9.5v5" />
    </>
  ),
  antiCheat: <path d="M12 2.5 20 5.5v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6zM9 9l6 6M15 9l-6 6" />,
  mic: (
    <>
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" />
    </>
  ),

  // ---- Games: platforms & live ops ----
  console: (
    <>
      <rect x="7" y="2.5" width="10" height="18" rx="2" />
      <path d="M10 6.5h4M12 16.5h.01M9.5 20.5v1.5M14.5 20.5v1.5" />
    </>
  ),
  handheld: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="3" />
      <rect x="7" y="8.5" width="10" height="7" rx=".5" />
      <path d="M3.5 12h2M4.5 11v2M19 11h.01M20 13h.01" />
    </>
  ),
  vr: <path d="M4 7h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-4l-2-2.5h-4L8 17H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" />,
  gamepad: (
    <path d="M6.5 7h11a4.5 4.5 0 0 1 4.3 3.2l1 4.3a2.8 2.8 0 0 1-4.8 2.5L16 15H8l-2 2a2.8 2.8 0 0 1-4.8-2.5l1-4.3A4.5 4.5 0 0 1 6.5 7zM7.5 10v3M6 11.5h3M15.5 11h.01M18 12.5h.01" />
  ),
  store: (
    <path d="M3 9 4.5 3.5h15L21 9M3 9v11.5h18V9M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3M9.5 20.5v-5h5v5" />
  ),
  iap: (
    <>
      <circle cx="12" cy="14" r="2.5" />
      <path d="M5 7.5h14l-1 14H6zM9 7.5V6a3 3 0 0 1 6 0v1.5" />
    </>
  ),
  leaderboard: <path d="M8.5 21.5V9h7v12.5M2.5 21.5V14h6M15.5 16h6v5.5M2 21.5h20M12 3.5v2" />,
  liveOps: (
    <>
      <circle cx="12" cy="10" r="2" />
      <path d="M8.5 6.5a5 5 0 0 0 0 7M15.5 6.5a5 5 0 0 1 0 7M5.6 3.6a9 9 0 0 0 0 12.8M18.4 3.6a9 9 0 0 1 0 12.8M12 12v9.5" />
    </>
  ),
  patch: (
    <>
      <rect x="1.8" y="8" width="20.4" height="8" rx="4" transform="rotate(-45 12 12)" />
      <path d="M10 12h.01M12 10h.01M14 12h.01M12 14h.01" />
    </>
  ),
  crash: (
    <>
      <rect x="2.5" y="3.5" width="19" height="17" rx="2" />
      <path d="M2.5 8h19M13 10.5l-3 4h4l-3 4" />
    </>
  ),
  puzzle: (
    <path d="M4 7h3.5a2 2 0 1 1 4 0H15v3.5a2 2 0 1 1 0 4V18h-3.5a2 2 0 1 0-4 0H4v-3.5a2 2 0 1 0 0-4z" />
  ),

  // ---- General purpose ----
  home: <path d="M3 10.5 12 3l9 7.5M5 9v11.5h5v-6h4v6h5V9" />,
  heart: <path d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.6 3.6 4.5 6.9 4.5c2 0 3.4 1.1 5.1 3 1.7-1.9 3.1-3 5.1-3 3.3 0 5.2 3.1 4.1 6.2C19.5 15.4 12 20 12 20z" />,
  flag: <path d="M5 21V3.5M5 4h12l-2.5 4.5L17 13H5" />,
  phone: <path d="M5 3h3.5l2 5-2.5 1.5a11 11 0 0 0 6.5 6.5L16 13.5l5 2V19a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z" />,
  chat: <path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L3 21l1.4-5.3A8.5 8.5 0 1 1 21 12z" />,
  send: <path d="M21.5 2.5 10.5 13.5M21.5 2.5l-7 19-4-8-8-4z" />,
  paperclip: <path d="M21 11.5 12.5 20a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6L15 7" />,
  video: (
    <>
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="m16 10.5 6-3.5v10l-6-3.5" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-5-5L5 21" />
    </>
  ),
  film: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M7.5 3v18M16.5 3v18M3 7.5h4.5M3 12h18M3 16.5h4.5M16.5 7.5H21M16.5 16.5H21" />
    </>
  ),
  headphones: <path d="M3 18v-6a9 9 0 0 1 18 0v6M21 19a2 2 0 0 1-2 2h-1.5v-6.5H21zM3 19a2 2 0 0 0 2 2h1.5v-6.5H3z" />,
  play: <path d="M7 4.5v15l12-7.5z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  lock: (
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  unlock: (
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 7.7-1.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  trash: <path d="M3 6h18M8.5 6V3.5h7V6M5.5 6l1 15h11l1-15M10 10.5v6M14 10.5v6" />,
  link: <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />,
  copy: (
    <>
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M16 8V4.5A1.5 1.5 0 0 0 14.5 3h-10A1.5 1.5 0 0 0 3 4.5v10A1.5 1.5 0 0 0 4.5 16H8" />
    </>
  ),
  bookmark: <path d="M6 3h12v18l-6-4.5L6 21z" />,
  list: <path d="M8.5 6H21M8.5 12H21M8.5 18H21M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  sliders: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1.5 14h5M9.5 8h5M17.5 16h5" />,
  hash: <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />,
  at: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.3 9a2.8 2.8 0 0 1 5.4 1c0 2-2.7 2.5-2.7 4M12 17.5h.01" />
    </>
  ),
  alert: <path d="M10.3 3.9 1.8 18.5a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9.5V14M12 17.5h.01" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  arrowRight: <path d="M4 12h16M14 6l6 6-6 6" />,
  arrowLeft: <path d="M20 12H4M10 6l-6 6 6 6" />,
  arrowUp: <path d="M12 20V4M6 10l6-6 6 6" />,
  arrowDown: <path d="M12 4v16M6 14l6 6 6-6" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.5-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.5 4.5L21 15M21 20v-5h-5" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 17v3.5h16V17" />,
  upload: <path d="M12 15V3M7 8l5-5 5 5M4 17v3.5h16V17" />,
  folder: <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />,
  file: <path d="M14 2.5H6.5A1.5 1.5 0 0 0 5 4v16a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 20V7.5zM14 2.5v5h5" />,
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17.5" rx="2" />
      <path d="M9 2.5h6v3H9zM8.5 11h7M8.5 15h5" />
    </>
  ),
  printer: (
    <>
      <path d="M6 9V3h12v6M6 18H4a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 4 9h16a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 20 18h-2" />
      <rect x="6" y="14" width="12" height="7" />
    </>
  ),
  archive: (
    <>
      <rect x="2.5" y="3.5" width="19" height="5" rx="1" />
      <path d="M4.5 8.5V20h15V8.5M10 12.5h4" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.5" r="8" />
      <path d="M12 9.5v4l2.5 2M9.5 2.5h5" />
    </>
  ),
  hourglass: <path d="M6 2.5h12M6 21.5h12M7 2.5c0 4 5 5.5 5 9.5 0-4 5-5.5 5-9.5M7 21.5c0-4 5-5.5 5-9.5 0 4 5 5.5 5 9.5" />,
  pieChart: <path d="M21 12.5A9 9 0 1 1 11.5 3v9.5zM14.5 2.6A9 9 0 0 1 21.4 9.5h-6.9z" />,
  cart: (
    <>
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.8a1.5 1.5 0 0 0 1.5-1.2L21 8H6" />
    </>
  ),
  gift: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M5 12v9h14v-9M12 8v13M12 8S10.5 3 7.5 3a2.5 2.5 0 0 0 0 5M12 8s1.5-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </>
  ),
  briefcase: (
    <>
      <rect x="2.5" y="7" width="19" height="13" rx="2" />
      <path d="M8.5 7V5a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 5v2M2.5 13h19" />
    </>
  ),
  graduation: <path d="M2 9.5 12 4.5l10 5-10 5zM6 11.5V17c3.5 2.5 8.5 2.5 12 0v-5.5M22 9.5V15" />,
  trophy: <path d="M7 3.5h10v6a5 5 0 0 1-10 0zM7 5.5H3.5V7A3.5 3.5 0 0 0 7 10.5M17 5.5h3.5V7a3.5 3.5 0 0 1-3.5 3.5M12 14.5V18M9.5 18h5v3h-5zM7.5 21h9" />,
  crown: <path d="M3 7.5 7.5 12 12 5l4.5 7L21 7.5 19 18H5zM5 21h14" />,
  diamond: <path d="M6 3.5h12l3.5 5L12 21 2.5 8.5zM2.5 8.5h19M9.5 3.5 8 8.5l4 12.5 4-12.5-1.5-5" />,
  thumbsUp: <path d="M7 10v11H3.5V10zM7 10l4-7.5a2.5 2.5 0 0 1 3 2.5L13.5 9H19a2 2 0 0 1 2 2.3l-1.4 8a2 2 0 0 1-2 1.7H7" />,
  smile: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8 14.5s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" />
    </>
  ),
  brain: <path d="M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 3.5 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19zM12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20.5 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19zM12 5v14" />,
  robot: (
    <>
      <rect x="4" y="8" width="16" height="12" rx="3" />
      <path d="M12 8V4.5M12 3.5h.01M2 13v3M22 13v3M9 13.5v1M15 13.5v1" />
    </>
  ),
  truck: (
    <>
      <path d="M2 5h12v11H2zM14 9h4l4 4v3h-8" />
      <circle cx="6.5" cy="18" r="2" />
      <circle cx="17.5" cy="18" r="2" />
    </>
  ),
  car: (
    <>
      <path d="M3 17v-5l2-5.5A2 2 0 0 1 6.9 5h10.2a2 2 0 0 1 1.9 1.5L21 12v5zM3 12h18" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  plane: <path d="M21 15.5v-2L13.5 9V4a1.5 1.5 0 0 0-3 0v5L3 13.5v2l7.5-2.5v5L8 19.5V21l4-1 4 1v-1.5L13.5 18v-5z" />,
  map: <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  anchor: (
    <>
      <circle cx="12" cy="5" r="2.5" />
      <path d="M12 7.5V21M8 11h8M4 13c0 4.5 3.6 8 8 8s8-3.5 8-8" />
    </>
  ),
  umbrella: <path d="M2.5 12a9.5 9.5 0 0 1 19 0zM12 12v7a2 2 0 0 1-4 0" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />,
  flame: <path d="M12 22c4 0 7-2.8 7-6.8 0-3.7-2.5-6-4-8.7-.6 2-1.6 3.2-3 3.7.3-3.3-1-6.2-3.5-8.2.2 3.5-1.7 5.6-3.3 7.6A8.3 8.3 0 0 0 5 15.2C5 19.2 8 22 12 22z" />,
  leaf: <path d="M5 21c0-9 5-15 16-16-1 11-7 16-16 16zM5 21l8-8" />,
  tree: <path d="M12 22v-5M12 2.5 5 12h3l-3 5h14l-3-5h3z" />,
  mountain: <path d="m2 20 7.5-13 4.5 7.5 2.5-3.5L22 20z" />,
  droplet: <path d="M12 2.5S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.5 12 2.5z" />,
  palette: (
    <>
      <path d="M12 2.5a9.5 9.5 0 0 0 0 19c1.4 0 2-1 2-2 0-1.5-1-1.7-1-3a2 2 0 0 1 2-2h2.5a4 4 0 0 0 4-4c0-4.4-4.3-8-9.5-8z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="15" cy="7.5" r="1" />
    </>
  ),
  scissors: (
    <>
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M8.2 8.2 20 20M8.2 15.8 20 4" />
    </>
  ),
  magnet: <path d="M5 3h4v8a3 3 0 0 0 6 0V3h4v8a7 7 0 0 1-14 0zM5 7h4M15 7h4" />,
  atom: (
    <>
      <circle cx="12" cy="12" r="1.5" />
      <ellipse cx="12" cy="12" rx="10" ry="4" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
    </>
  ),
  dna: <path d="M7 2.5c0 6 10 7 10 13v6M17 2.5c0 6-10 7-10 13v6M8.5 6h7M7.5 18.5h9M9.5 9.5h5" />,
  pill: (
    <>
      <rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)" />
      <path d="m8.5 8.5 7 7" />
    </>
  ),
  stethoscope: (
    <>
      <path d="M5 3H4v5a5 5 0 0 0 10 0V3h-1M9 13v2a5 5 0 0 0 10 0v-2" />
      <circle cx="19" cy="11" r="2" />
    </>
  ),
  medical: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M12 8.5v8M8 12.5h8" />
    </>
  ),
  coffee: <path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9.5h1.5a2.5 2.5 0 0 1 0 5H17M7 2.5V5M10.5 2.5V5M14 2.5V5" />,
  infinity: <path d="M12 12c-2-2.7-3.7-4-5.5-4a4 4 0 0 0 0 8c1.8 0 3.5-1.3 5.5-4zm0 0c2 2.7 3.7 4 5.5 4a4 4 0 0 0 0-8c-1.8 0-3.5 1.3-5.5 4z" />,
};
