export function brandMarkSvg(size = 26): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#ff5c28"/>
    <rect x="7.5" y="8.5" width="4.5" height="15" rx="1.5" fill="#ffffff"/>
    <path d="M15.2 9.4c0-1.1 1.2-1.78 2.15-1.21l7.85 4.7a1.42 1.42 0 0 1 0 2.43l-7.85 4.7c-.95.57-2.15-.11-2.15-1.21V9.4z" fill="#ffffff" transform="translate(0, 1.9)"/>
  </svg>`;
}

export const icons = {
  search: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  play: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 4.8v14.4c0 .9 1 1.46 1.78.98l11.6-7.2a1.15 1.15 0 0 0 0-1.96L8.28 3.82A1.15 1.15 0 0 0 6.5 4.8z"/></svg>`,
  grid: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  shield: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6.2V11c0 5 3.2 8.7 7.5 10 4.3-1.3 7.5-5 7.5-10V6.2L12 3z"/></svg>`,
  chart: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19h16"/><path d="M7 15v-4"/><path d="M12 15V7"/><path d="M17 15v-6"/></svg>`,
  back: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`,
  reload: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
  fullscreen: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>`,
  external: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`,
  star: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/></svg>`,
  plus: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`,
  gamepad: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="5"/><path d="M6 12h4M8 10v4"/><circle cx="15.5" cy="11" r=".8" fill="currentColor"/><circle cx="18" cy="13" r=".8" fill="currentColor"/></svg>`,
  eye: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a18.2 18.2 0 0 1-3.1 4.2"/><path d="M6.6 6.6C4 8.3 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.5 5-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m3 3 18 18"/></svg>`,
  starOutline: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 5.68 6.27.91-4.54 4.42 1.07 6.24L12 17.1l-5.6 2.95 1.07-6.24L2.93 9.4l6.27-.91L12 2.8z"/></svg>`,
  edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>`,
};

export function categoryIconSvg(slug: string): string {
  switch (slug) {
    case 'semua':
      return icons.grid;
    case 'aksi-3d':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>`;
    case 'arcade':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M7 12h4M9 10v4"/><circle cx="16" cy="12" r="1" fill="currentColor"/></svg>`;
    case 'petualangan':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/></svg>`;
    case 'balapan':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15v-4a2 2 0 0 1 2-2h10l3 3v3"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/><path d="M9.5 16.5h5"/></svg>`;
    case 'strategi':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>`;
    case 'kasual':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.3L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.7L12 3z"/></svg>`;
    default:
      return icons.gamepad;
  }
}

export function orbitCoverArtSvg(): string {
  return `<svg class="cover-vector" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="480" height="300" fill="#0b101b"/>
    <circle cx="52" cy="48" r="1.4" fill="#d1d5db" opacity=".7"/>
    <circle cx="118" cy="28" r="1" fill="#e5e7eb" opacity=".5"/>
    <circle cx="196" cy="64" r="1.3" fill="#ffffff" opacity=".6"/>
    <circle cx="294" cy="36" r="1.6" fill="#e5e7eb" opacity=".75"/>
    <circle cx="384" cy="54" r="1.2" fill="#ffffff" opacity=".55"/>
    <circle cx="432" cy="96" r="1.5" fill="#d1d5db" opacity=".65"/>
    <circle cx="84" cy="112" r="1.1" fill="#ffffff" opacity=".45"/>
    <circle cx="342" cy="108" r="1" fill="#e5e7eb" opacity=".45"/>
    <circle cx="240" cy="435" r="245" fill="#132646" stroke="#3b82f6" stroke-width="2" stroke-opacity=".55"/>
    <circle cx="240" cy="435" r="236" fill="none" stroke="#ff5c28" stroke-width="1.5" stroke-opacity=".45"/>
    <ellipse cx="240" cy="166" rx="168" ry="34" fill="none" stroke="#9ca3af" stroke-width="1" stroke-opacity=".28" stroke-dasharray="4 6"/>
    <path d="M240 62l13 24-13 8-13-8 13-24z" fill="#f3f4f6"/>
    <path d="M227 86l-9 18 11-5 2-13h-4zm26 0l9 18-11-5-2-13h4z" fill="#9ca3af"/>
    <circle cx="240" cy="79" r="3.6" fill="#ff5c28"/>
    <path d="M236 96l4 24 4-24h-8z" fill="#ff5c28"/>
    <path d="M237.8 96l2.2 14 2.2-14h-4.4z" fill="#fde68a"/>
    <text x="24" y="274" fill="#f3f4f6" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="700" letter-spacing="1.4" opacity=".9">LEPAS LANDAS</text>
    <text x="456" y="274" text-anchor="end" fill="#8b94a8" font-family="IBM Plex Mono, monospace" font-size="11" letter-spacing=".8">3D ORBIT</text>
  </svg>`;
}
