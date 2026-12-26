import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { sanitizeNickname } from './scoreService.js';

interface ClientPilot {
  id: string;
  name: string;
  unit: string;
  altitude: number;
  speed: number;
  finished: boolean;
  isBot: boolean;
  lastSeen: number;
}

interface BotState extends ClientPilot {
  baseSpeed: number;
  phase: number;
  waitMs: number;
}

const TARGET_ALTITUDE = 10000;
const VALID_UNITS = new Set([
  'jetpack-rakitan',
  'hoverboard-ion',
  'kapsul-elpiji',
  'kargo-umkm',
]);

const BOTS: BotState[] = [
  { id: 'bot-raka', name: 'Raka', unit: 'hoverboard-ion', altitude: 620, speed: 162, baseSpeed: 162, finished: false, isBot: true, lastSeen: 0, phase: 0.4, waitMs: 0 },
  { id: 'bot-salsa', name: 'Salsa', unit: 'jetpack-rakitan', altitude: 1850, speed: 141, baseSpeed: 141, finished: false, isBot: true, lastSeen: 0, phase: 1.7, waitMs: 0 },
  { id: 'bot-dika', name: 'Dika', unit: 'kapsul-elpiji', altitude: 3100, speed: 148, baseSpeed: 148, finished: false, isBot: true, lastSeen: 0, phase: 2.9, waitMs: 0 },
  { id: 'bot-nadia', name: 'Nadia', unit: 'kargo-umkm', altitude: 4720, speed: 171, baseSpeed: 171, finished: false, isBot: true, lastSeen: 0, phase: 4.1, waitMs: 0 },
  { id: 'bot-bima', name: 'Bima', unit: 'jetpack-rakitan', altitude: 6050, speed: 129, baseSpeed: 129, finished: false, isBot: true, lastSeen: 0, phase: 5.2, waitMs: 0 },
  { id: 'bot-tari', name: 'Tari', unit: 'hoverboard-ion', altitude: 7400, speed: 156, baseSpeed: 156, finished: false, isBot: true, lastSeen: 0, phase: 0.9, waitMs: 0 },
  { id: 'bot-fajar', name: 'Fajar', unit: 'kapsul-elpiji', altitude: 8650, speed: 143, baseSpeed: 143, finished: false, isBot: true, lastSeen: 0, phase: 3.3, waitMs: 0 },
];

export function attachLiveHub(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws/live' });
  const clients = new Map<WebSocket, ClientPilot>();

  wss.on('connection', (ws) => {
    const id = `p-${randomBytes(4).toString('hex')}`;
    const pilot: ClientPilot = {
      id,
      name: 'Pilot',
      unit: 'jetpack-rakitan',
      altitude: 0,
      speed: 0,
      finished: false,
      isBot: false,
      lastSeen: Date.now(),
    };
    clients.set(ws, pilot);

    ws.send(JSON.stringify({ type: 'welcome', id }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        pilot.lastSeen = Date.now();
        if (msg.type === 'join') {
          pilot.name = sanitizeNickname(msg.name);
          pilot.unit =
            typeof msg.unit === 'string' && VALID_UNITS.has(msg.unit)
              ? msg.unit
              : 'jetpack-rakitan';
          pilot.altitude = 0;
          pilot.finished = false;
        } else if (msg.type === 'pos') {
          const alt = Number(msg.altitude);
          const spd = Number(msg.speed);
          if (Number.isFinite(alt)) {
            pilot.altitude = Math.max(0, Math.min(TARGET_ALTITUDE, alt));
          }
          if (Number.isFinite(spd)) {
            pilot.speed = Math.max(0, Math.min(400, spd));
          }
          pilot.finished = Boolean(msg.finished);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });
    ws.on('error', () => {
      clients.delete(ws);
    });
  });

  const dtSec = 0.25;
  const tick = setInterval(() => {
    const now = Date.now();

    for (const bot of BOTS) {
      bot.phase += dtSec * 0.9;
      if (bot.finished) {
        bot.waitMs -= dtSec * 1000;
        if (bot.waitMs <= 0) {
          bot.altitude = Math.random() * 260;
          bot.finished = false;
        }
      } else {
        bot.speed = Math.round(bot.baseSpeed + Math.sin(bot.phase) * 22);
        bot.altitude += bot.speed * dtSec;
        if (bot.altitude >= TARGET_ALTITUDE) {
          bot.altitude = TARGET_ALTITUDE;
          bot.finished = true;
          bot.waitMs = 3500 + Math.random() * 3500;
        }
      }
      bot.lastSeen = now;
    }

    const activeHumans: ClientPilot[] = [];
    for (const [ws, p] of clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN || now - p.lastSeen > 60_000) {
        clients.delete(ws);
        continue;
      }
      activeHumans.push(p);
    }

    const visibleBots = activeHumans.length < 8 ? BOTS.slice(0, 8 - activeHumans.length) : [];
    const payload = JSON.stringify({
      type: 'pilots',
      onlineCount: activeHumans.length + visibleBots.length,
      pilots: [...activeHumans, ...visibleBots].map((p) => ({
        id: p.id,
        name: p.name,
        unit: p.unit,
        altitude: Math.round(p.altitude),
        speed: Math.round(p.speed),
        finished: p.finished,
        isBot: p.isBot,
      })),
    });

    for (const ws of clients.keys()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }, 250);

  wss.on('close', () => {
    clearInterval(tick);
  });

  return {
    getOnlineCount: () => Math.max(clients.size + BOTS.length, BOTS.length),
  };
}
