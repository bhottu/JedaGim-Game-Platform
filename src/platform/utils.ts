import type { UserPublic } from './types.ts';
import { getIntlLocale } from './i18n.ts';

export function esc(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeUrl(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (s.startsWith('https://') || s.startsWith('http://')) return s;
  return '';
}

export function safeThumb(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (s.startsWith('https://') || s.startsWith('http://')) return s;
  if (s.startsWith('data:image/')) return s;
  return '';
}

export function fmtNum(n: number): string {
  return Math.round(n).toLocaleString(getIntlLocale());
}

export function fmtDate(ts: number): string {
  if (!ts) return '-';
  try {
    return new Date(ts).toLocaleDateString(getIntlLocale(), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '-';
  }
}

export function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('') || 'P'
  );
}

export function syncUserPrefsToGameStorage(user: UserPublic | null) {
  if (!user) return;
  try {
    localStorage.setItem('lepas_landas_nick', user.displayName.slice(0, 18));
    const existingRaw = localStorage.getItem('lepas_landas_settings_v1');
    const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
    localStorage.setItem(
      'lepas_landas_settings_v1',
      JSON.stringify({
        ...existing,
        timeOfDay: user.preferences.timeOfDay ?? existing.timeOfDay ?? 'day',
        touchMode: user.preferences.touchMode ?? existing.touchMode ?? 'drag',
        quality: user.preferences.quality ?? existing.quality ?? 'auto',
        sound: user.preferences.sound !== false,
      }),
    );
  } catch {
    // Ignore storage quota issues
  }
}
