import './ui/styles.css';
import { DEFAULT_SETTINGS } from './config/defaults.ts';
import type { GameSettings } from './types.ts';
import { GameEngine } from './engine/GameEngine.ts';
import { NetworkClient } from './network/NetworkClient.ts';
import { UIController } from './ui/UIController.ts';

const SETTINGS_KEY = 'lepas_landas_settings_v1';

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      return { ...DEFAULT_SETTINGS, touchMode: isTouch ? 'drag' : 'drag' };
    }
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(s: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage quota errors
  }
}

const canvas = document.getElementById('kanvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const initialSettings = loadSettings();
const net = new NetworkClient();

let ui!: UIController;

const engine = new GameEngine(canvas, initialSettings, net, {
  onHudUpdate: (snapshot) => ui.updateHud(snapshot),
  onFinish: (result) => ui.onFinish(result),
  onPauseChange: (paused) => ui.onPauseChange(paused),
  onSettingsChange: (next) => {
    saveSettings(next);
    ui.onSettingsChange(next);
  },
});

ui = new UIController(uiRoot, engine, net, initialSettings);

// Initial data loads (UMKM rotation, leaderboard stats, live WebSocket pilots)
let latestUmkmCount = 12;
let latestOnlineCount = 8;
let latestRuns = 0;

async function refreshUmkm() {
  const rot = await net.fetchUmkmRotation();
  latestUmkmCount = rot.ikut;
  engine.setUmkmAds(rot.aktif);
  ui.setMetaCounts(latestUmkmCount, latestOnlineCount, latestRuns);
}

void refreshUmkm();
window.setInterval(() => void refreshUmkm(), 60_000);

void net.fetchLeaderboard('sepanjang-masa').then((lb) => {
  latestRuns = lb.totalRuns;
  ui.setMetaCounts(latestUmkmCount, latestOnlineCount, latestRuns);
});

net.connectLive((pilots, onlineCount) => {
  latestOnlineCount = onlineCount;
  engine.setLivePilots(pilots, onlineCount);
  ui.setMetaCounts(latestUmkmCount, latestOnlineCount, latestRuns);
});
