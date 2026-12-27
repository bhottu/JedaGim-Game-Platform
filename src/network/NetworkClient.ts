import type {
  LeaderboardEntry,
  LeaderboardResponse,
  LivePilot,
  UmkmAd,
  UmkmRegisterPayload,
  UmkmRotationResponse,
  VehicleId,
} from '../types.ts';
import { BOT_PILOTS_TEMPLATE, FALLBACK_UMKM_ADS } from '../config/defaults.ts';
import { TARGET_ALTITUDE } from '../config/zones.ts';

const LOCAL_SCORES_KEY = 'lepas_landas_local_scores_v1';

export class NetworkClient {
  private ws: WebSocket | null = null;
  private wsReconnectTimer: number | null = null;
  private localBotTimer: number | null = null;
  private myPilotId: string | null = null;
  private onPilotsCallback: ((pilots: LivePilot[], onlineCount: number) => void) | null = null;

  private fallbackBots: LivePilot[] = BOT_PILOTS_TEMPLATE.map((b) => ({
    id: b.id,
    name: b.name,
    unit: b.unit,
    altitude: b.offset,
    speed: b.speedBase,
    finished: false,
    isBot: true,
  }));

  public async fetchUmkmRotation(): Promise<UmkmRotationResponse> {
    try {
      const res = await fetch('/api/umkm/daftar', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP error');
      return (await res.json()) as UmkmRotationResponse;
    } catch {
      return {
        ok: true,
        ikut: FALLBACK_UMKM_ADS.length,
        intervalMs: 300_000,
        sisaMs: 240_000,
        aktif: FALLBACK_UMKM_ADS.slice(0, 4),
        berikut: FALLBACK_UMKM_ADS.slice(4).map((a) => ({ id: a.id, name: a.name })),
      };
    }
  }

  public async reportImpressions(ids: string[]) {
    if (ids.length === 0) return;
    try {
      await fetch('/api/umkm/impresi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
    } catch {
      // Non-blocking analytics
    }
  }

  public async registerUmkm(
    payload: UmkmRegisterPayload,
  ): Promise<{ ok: boolean; pendingModeration?: boolean; ad?: UmkmAd; error?: string }> {
    try {
      const res = await fetch('/api/umkm/daftar-baru', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return (await res.json()) as {
        ok: boolean;
        pendingModeration?: boolean;
        ad?: UmkmAd;
        error?: string;
      };
    } catch {
      return {
        ok: false,
        error: 'Server belum terhubung. Jalankan backend terlebih dahulu untuk menyimpan UMKM baru.',
      };
    }
  }

  public async startSession(nickname: string, vehicleId: VehicleId): Promise<string | null> {
    try {
      const res = await fetch('/api/mulai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, vehicleId }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { sessionId?: string };
      return data.sessionId ?? null;
    } catch {
      return null;
    }
  }

  public async submitScore(payload: {
    sessionId: string | null;
    nickname: string;
    vehicleId: VehicleId;
    score: number;
    elapsedMs: number;
    maxCombo: number;
    capsules: number;
  }): Promise<{ ok: boolean; rank: number | null }> {
    try {
      const res = await fetch('/api/skor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('submit failed');
      const data = (await res.json()) as { ok: boolean; rank?: number };
      return { ok: data.ok, rank: data.rank ?? null };
    } catch {
      // Store locally if offline
      const existing = this.readLocalScores();
      const entry: LeaderboardEntry = {
        nickname: payload.nickname,
        vehicleId: payload.vehicleId,
        score: payload.score,
        elapsedMs: payload.elapsedMs,
        maxCombo: payload.maxCombo,
        capsules: payload.capsules,
        isSpecial: payload.vehicleId === 'kargo-umkm',
        createdAt: Date.now(),
      };
      existing.push(entry);
      existing.sort((a, b) => b.score - a.score || a.elapsedMs - b.elapsedMs);
      localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(existing.slice(0, 50)));
      const idx = existing.indexOf(entry);
      return { ok: true, rank: idx >= 0 ? idx + 1 : null };
    }
  }

  public async fetchLeaderboard(
    period: 'hari-ini' | 'sepanjang-masa',
  ): Promise<LeaderboardResponse> {
    try {
      const res = await fetch(`/api/papan-skor?periode=${period}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('fetch failed');
      return (await res.json()) as LeaderboardResponse;
    } catch {
      const entries = this.readLocalScores().map((e, i) => ({ ...e, rank: i + 1 }));
      return {
        ok: true,
        period,
        totalRuns: entries.length,
        totalPlayers: new Set(entries.map((e) => e.nickname)).size,
        entries,
      };
    }
  }

  private readLocalScores(): LeaderboardEntry[] {
    try {
      const raw = localStorage.getItem(LOCAL_SCORES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]) : [];
    } catch {
      return [];
    }
  }

  public connectLive(cb: (pilots: LivePilot[], onlineCount: number) => void) {
    this.onPilotsCallback = cb;
    this.openSocket();
  }

  private openSocket() {
    this.stopFallbackBots();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/live`;

    try {
      this.ws = new WebSocket(url);
    } catch {
      this.startFallbackBots();
      return;
    }

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          id?: string;
          pilots?: LivePilot[];
          onlineCount?: number;
        };
        if (msg.type === 'welcome' && msg.id) {
          this.myPilotId = msg.id;
        } else if (msg.type === 'pilots' && Array.isArray(msg.pilots)) {
          const others = msg.pilots.filter((p) => p.id !== this.myPilotId);
          this.onPilotsCallback?.(others, msg.onlineCount ?? others.length + 1);
        }
      } catch {
        // Ignore parse errors
      }
    };

    this.ws.onclose = () => {
      this.ws = null;
      this.startFallbackBots();
      if (this.wsReconnectTimer === null) {
        this.wsReconnectTimer = window.setTimeout(() => {
          this.wsReconnectTimer = null;
          this.openSocket();
        }, 6000);
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  private startFallbackBots() {
    if (this.localBotTimer !== null) return;
    this.localBotTimer = window.setInterval(() => {
      for (const b of this.fallbackBots) {
        b.altitude += b.speed * 0.25;
        if (b.altitude >= TARGET_ALTITUDE) {
          b.altitude = 120;
        }
      }
      this.onPilotsCallback?.(this.fallbackBots, this.fallbackBots.length + 1);
    }, 250);
  }

  private stopFallbackBots() {
    if (this.localBotTimer !== null) {
      window.clearInterval(this.localBotTimer);
      this.localBotTimer = null;
    }
  }

  public sendJoin(name: string, unit: VehicleId) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'join', name, unit }));
    }
  }

  public sendPosition(altitude: number, speed: number, finished: boolean) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'pos', altitude, speed, finished }));
    }
  }

  public dispose() {
    if (this.wsReconnectTimer !== null) window.clearTimeout(this.wsReconnectTimer);
    this.stopFallbackBots();
    this.ws?.close();
  }
}
