import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { sanitizeNickname } from './scoreService.js';
import { getClientIp, isAllowedOrigin, logSecurityEvent } from './security.js';

const MAX_TOTAL_CLIENTS = 200;
const MAX_CLIENTS_PER_IP = 5;
const MAX_WS_PAYLOAD_BYTES = 2048;
const MAX_MSGS_PER_SEC = 20;
const MAX_BROADCAST_HUMANS = 25;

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
  const wss = new WebSocketServer({
    server,
    path: '/ws/live',
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });
  const clients = new Map<WebSocket, ClientPilot>();
  const ipCounts = new Map<string, number>();

  wss.on('connection', (ws, req) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (originHeader && !isAllowedOrigin(originHeader)) {
      logSecurityEvent('ws_origin_blocked', { origin: originHeader });
      ws.close(1008, 'Origin tidak diizinkan');
      return;
    }

    const clientIp = getClientIp(req.socket.remoteAddress, req.headers);
    const currentIpCount = ipCounts.get(clientIp) ?? 0;
    if (clients.size >= MAX_TOTAL_CLIENTS || currentIpCount >= MAX_CLIENTS_PER_IP) {
      logSecurityEvent('ws_limit_exceeded', { ip: clientIp, total: clients.size, ipCount: currentIpCount });
      ws.close(1013, 'Server penuh');
      return;
    }

    ipCounts.set(clientIp, currentIpCount + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      clients.delete(ws);
      const next = (ipCounts.get(clientIp) ?? 1) - 1;
      if (next <= 0) ipCounts.delete(clientIp);
      else ipCounts.set(clientIp, next);
    };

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

    let msgWindowStart = Date.now();
    let msgCount = 0;

    ws.send(JSON.stringify({ type: 'welcome', id }));

    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - msgWindowStart > 1000) {
        msgWindowStart = now;
        msgCount = 0;
      }
      msgCount++;
      if (msgCount > MAX_MSGS_PER_SEC) {
        return;
      }
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        pilot.lastSeen = now;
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

    ws.on('close', release);
    ws.on('error', release);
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
        try {
          ws.close();
        } catch {
          clients.delete(ws);
        }
        continue;
      }
      activeHumans.push(p);
    }

    const boundedHumans = activeHumans.slice(0, MAX_BROADCAST_HUMANS);
    const visibleBots = boundedHumans.length < 8 ? BOTS.slice(0, 8 - boundedHumans.length) : [];
    const payload = JSON.stringify({
      type: 'pilots',
      onlineCount: activeHumans.length + visibleBots.length,
      pilots: [...boundedHumans, ...visibleBots].map((p) => ({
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
