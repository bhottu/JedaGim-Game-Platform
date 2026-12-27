import { LED_MESSAGES } from '../config/defaults.ts';
import { VEHICLE_MAP, VEHICLES } from '../config/vehicles.ts';
import type {
  GameSettings,
  HudSnapshot,
  RunResult,
  UmkmRegisterPayload,
  VehicleId,
} from '../types.ts';
import type { GameEngine } from '../engine/GameEngine.ts';
import type { NetworkClient } from '../network/NetworkClient.ts';

function esc(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url: string): string {
  if (!url) return 'https://instagram.com';
  return url.startsWith('https://') || url.startsWith('http://') ? url : 'https://instagram.com';
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('id-ID');
}

function fmtTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((totalSec * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${tenths}`;
}

export class UIController {
  private readonly root: HTMLElement;
  private readonly engine: GameEngine;
  private readonly net: NetworkClient;

  private vehicleIdx = 0;
  private settings: GameSettings;
  private nickname = localStorage.getItem('lepas_landas_nick') ?? '';
  private umkmCount = 12;
  private onlineCount = 8;
  private totalRuns = 0;
  private ledIdx = 0;
  private activeModal: 'none' | 'pause' | 'finish' | 'leaderboard' | 'guide' | 'umkm' = 'none';
  private leaderboardPeriod: 'hari-ini' | 'sepanjang-masa' = 'sepanjang-masa';

  private lobbyEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private modalHost!: HTMLElement;

  // Dynamic HUD element refs for zero-flicker 20Hz updates
  private elTimer!: HTMLElement;
  private elScore!: HTMLElement;
  private elCapsules!: HTMLElement;
  private elAltBar!: HTMLElement;
  private elPlayerDot!: HTMLElement;
  private elZonePill!: HTMLElement;
  private elComboPill!: HTMLElement;
  private elComboText!: HTMLElement;
  private elComboFill!: HTMLElement;
  private elCallout!: HTMLElement;
  private elProximity!: HTMLElement;
  private elAltValue!: HTMLElement;
  private elSpdValue!: HTMLElement;
  private elBoostFill!: HTMLElement;
  private elBoostLabel!: HTMLElement;
  private elBoostTouch!: HTMLButtonElement;
  private elStormVig!: HTMLElement;
  private elCloudMist!: HTMLElement;
  private elVisor!: HTMLElement;
  private elJoyZone!: HTMLElement;
  private elJoyKnob!: HTMLElement;
  private elDragHint!: HTMLElement;
  private elMuteBtn!: HTMLButtonElement;
  private lastCalloutId = -1;
  private pilotDots: HTMLElement[] = [];

  private ledTimer: number;

  constructor(
    root: HTMLElement,
    engine: GameEngine,
    net: NetworkClient,
    initialSettings: GameSettings,
  ) {
    this.root = root;
    this.engine = engine;
    this.net = net;
    this.settings = { ...initialSettings };

    this.buildShell();
    this.renderLobbyUnit();
    this.renderQuickOptions();
    this.bindJoystick();

    this.ledTimer = window.setInterval(() => {
      this.ledIdx = (this.ledIdx + 1) % LED_MESSAGES.length;
      const led = this.lobbyEl.querySelector('.led-text');
      if (led) led.textContent = LED_MESSAGES[this.ledIdx];
    }, 15500);
  }

  public setMetaCounts(umkmCount: number, onlineCount: number, totalRuns?: number) {
    this.umkmCount = umkmCount;
    this.onlineCount = onlineCount;
    if (totalRuns !== undefined) this.totalRuns = totalRuns;
    const el = this.lobbyEl.querySelector('#lobby-live-pills');
    if (el) {
      el.innerHTML = `
        <span class="pill"><span class="pill-green"></span>${this.onlineCount} pilot online</span>
        <span class="pill">🛰️ ${this.umkmCount} UMKM di orbit</span>
        ${this.totalRuns > 0 ? `<span class="pill">🚀 ${fmtNum(this.totalRuns)} skor tercatat</span>` : ''}
      `;
    }
  }

  private buildShell() {
    this.root.innerHTML = `
      <div class="lobby" id="lobby-layer">
        <div class="lobby-top">
          <div class="brand-badge">
            <h1 class="brand-title">LEPAS LANDAS!</h1>
          </div>
          <p class="brand-sub">Kabur dari Bumi ke Stasiun Orbit Nusantara · 3D Mobile & Desktop</p>
          <button type="button" class="led-ticker" id="led-ticker-btn" title="Klik untuk mendaftarkan UMKM Anda">
            <span class="led-dot"></span>
            <span class="led-text-track"><span class="led-text">${esc(LED_MESSAGES[0])}</span></span>
          </button>
          <div class="live-pills" id="lobby-live-pills"></div>
        </div>

        <div class="lobby-bottom">
          <div class="time-mode-switch" role="group" aria-label="Pilih suasana waktu">
            <button type="button" class="time-btn" id="btn-mode-day">☀️ Mode Siang</button>
            <button type="button" class="time-btn" id="btn-mode-night">🌙 Mode Malam</button>
          </div>

          <div class="unit-card">
            <div class="unit-header">
              <button type="button" class="nav-arrow" id="unit-prev" aria-label="Unit sebelumnya">‹</button>
              <div class="unit-info" id="unit-info"></div>
              <button type="button" class="nav-arrow" id="unit-next" aria-label="Unit berikutnya">›</button>
            </div>
            <div class="stat-grid" id="unit-stats"></div>
            <div class="skill-line" id="unit-skill"></div>
          </div>

          <div class="launch-row">
            <input
              type="text"
              class="nickname-input"
              id="nick-input"
              maxlength="18"
              placeholder="KETIK NAMA PILOT..."
              value="${esc(this.nickname)}"
              aria-label="Nama pilot"
            />
            <button type="button" class="btn-primary" id="btn-start">GAS ORBIT!</button>
          </div>

          <div class="lobby-quick-opts" id="lobby-quick-opts"></div>

          <div class="lobby-actions">
            <button type="button" class="btn-ghost" id="btn-leaderboard">Papan Skor</button>
            <button type="button" class="btn-ghost" id="btn-guide">Cara Main</button>
            <button type="button" class="btn-ghost" id="btn-umkm">Daftar UMKM</button>
            <button type="button" class="btn-ghost" id="btn-sound-lobby">Suara: ON</button>
          </div>
        </div>
      </div>

      <div class="hud hidden" id="hud-layer">
        <div class="cloud-mist-overlay" id="cloud-mist-overlay"></div>
        <div class="storm-vignette" id="storm-vignette"></div>
        <div class="visor-overlay hidden" id="visor-overlay"><div class="visor-reticle"></div></div>

        <div class="hud-top">
          <div class="hud-score-box">
            <div class="hud-timer" id="hud-timer">00:00,0</div>
            <div class="hud-score" id="hud-score">12.000 poin</div>
            <div class="hud-capsules" id="hud-capsules">Kapsul 0/10</div>
          </div>

          <div class="hud-progress-wrap">
            <div class="alt-track-labels">
              <span>BUMI</span>
              <span>ORBIT 10KM</span>
            </div>
            <div class="alt-track" id="alt-track">
              <div class="alt-player-dot" id="alt-player-dot" style="left:0%"></div>
            </div>
            <div class="zone-pill" id="zone-pill">TROPOSFER</div>
            <div class="combo-pill hidden" id="combo-pill">
              <span id="combo-text">x2 KOMBO</span>
              <div class="combo-decay"><div class="combo-decay-fill" id="combo-fill"></div></div>
            </div>
          </div>

          <div class="hud-controls-top">
            <button type="button" class="icon-btn" id="btn-cam-hud" title="Ganti kamera (V)">🎥</button>
            <button type="button" class="icon-btn" id="btn-mute-hud" title="Suara (M)">🔊</button>
            <button type="button" class="icon-btn" id="btn-pause-hud" title="Jeda (P/Esc)">⏸</button>
          </div>
        </div>

        <div class="proximity-feed hidden" id="proximity-feed"></div>
        <div class="callout-banner hidden" id="callout-banner"></div>

        <div class="hud-bottom">
          <div>
            <div class="joy-zone hidden" id="joy-zone"><div class="joy-knob" id="joy-knob"></div></div>
            <div class="drag-hint" id="drag-hint">Geser layar untuk belok</div>
          </div>

          <div class="telemetry-center">
            <div class="telemetry-main">
              <span class="alt-value" id="alt-value">0 m</span>
              <span class="spd-value" id="spd-value">140 m/d</span>
            </div>
            <div class="boost-bar"><div class="boost-fill" id="boost-fill" style="width:100%"></div></div>
            <div class="boost-label ready" id="boost-label">SPASI / BOOST SIAP!</div>
          </div>

          <button type="button" class="btn-boost-touch" id="btn-boost-touch">BOOST</button>
        </div>
      </div>

      <div id="modal-host"></div>
    `;

    this.lobbyEl = this.root.querySelector('#lobby-layer')!;
    this.hudEl = this.root.querySelector('#hud-layer')!;
    this.modalHost = this.root.querySelector('#modal-host')!;

    this.elTimer = this.root.querySelector('#hud-timer')!;
    this.elScore = this.root.querySelector('#hud-score')!;
    this.elCapsules = this.root.querySelector('#hud-capsules')!;
    this.elAltBar = this.root.querySelector('#alt-track')!;
    this.elPlayerDot = this.root.querySelector('#alt-player-dot')!;
    this.elZonePill = this.root.querySelector('#zone-pill')!;
    this.elComboPill = this.root.querySelector('#combo-pill')!;
    this.elComboText = this.root.querySelector('#combo-text')!;
    this.elComboFill = this.root.querySelector('#combo-fill')!;
    this.elCallout = this.root.querySelector('#callout-banner')!;
    this.elProximity = this.root.querySelector('#proximity-feed')!;
    this.elAltValue = this.root.querySelector('#alt-value')!;
    this.elSpdValue = this.root.querySelector('#spd-value')!;
    this.elBoostFill = this.root.querySelector('#boost-fill')!;
    this.elBoostLabel = this.root.querySelector('#boost-label')!;
    this.elBoostTouch = this.root.querySelector('#btn-boost-touch')!;
    this.elStormVig = this.root.querySelector('#storm-vignette')!;
    this.elCloudMist = this.root.querySelector('#cloud-mist-overlay')!;
    this.elVisor = this.root.querySelector('#visor-overlay')!;
    this.elJoyZone = this.root.querySelector('#joy-zone')!;
    this.elJoyKnob = this.root.querySelector('#joy-knob')!;
    this.elDragHint = this.root.querySelector('#drag-hint')!;
    this.elMuteBtn = this.root.querySelector('#btn-mute-hud')!;

    // Pre-create up to 8 live pilot dots
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement('div');
      dot.className = 'alt-pilot-dot hidden';
      this.elAltBar.appendChild(dot);
      this.pilotDots.push(dot);
    }

    // Lobby listeners
    this.root.querySelector('#unit-prev')?.addEventListener('click', () => {
      this.vehicleIdx = (this.vehicleIdx - 1 + VEHICLES.length) % VEHICLES.length;
      this.engine.setVehicle(VEHICLES[this.vehicleIdx].id);
      this.renderLobbyUnit();
    });
    this.root.querySelector('#unit-next')?.addEventListener('click', () => {
      this.vehicleIdx = (this.vehicleIdx + 1) % VEHICLES.length;
      this.engine.setVehicle(VEHICLES[this.vehicleIdx].id);
      this.renderLobbyUnit();
    });
    this.root.querySelector('#btn-start')?.addEventListener('click', () => {
      const input = this.root.querySelector('#nick-input') as HTMLInputElement;
      const name = input.value.trim() || 'Pilot Nusantara';
      this.nickname = name;
      localStorage.setItem('lepas_landas_nick', name);
      this.closeModal();
      void this.engine.startRun(name, VEHICLES[this.vehicleIdx].id);
    });
    this.root.querySelector('#led-ticker-btn')?.addEventListener('click', () => this.openUmkmModal());
    this.root.querySelector('#btn-leaderboard')?.addEventListener('click', () => void this.openLeaderboardModal());
    this.root.querySelector('#btn-guide')?.addEventListener('click', () => this.openGuideModal());
    this.root.querySelector('#btn-umkm')?.addEventListener('click', () => this.openUmkmModal());
    this.root.querySelector('#btn-sound-lobby')?.addEventListener('click', () => {
      this.engine.applySettings({ sound: !this.settings.sound });
    });
    this.root.querySelector('#btn-mode-day')?.addEventListener('click', () => {
      this.engine.applySettings({ timeOfDay: 'day' });
    });
    this.root.querySelector('#btn-mode-night')?.addEventListener('click', () => {
      this.engine.applySettings({ timeOfDay: 'night' });
    });

    // HUD listeners
    this.root.querySelector('#btn-cam-hud')?.addEventListener('click', () => {
      this.engine.applySettings({ camera: this.settings.camera === 'third' ? 'first' : 'third' });
    });
    this.elMuteBtn.addEventListener('click', () => {
      this.engine.applySettings({ sound: !this.settings.sound });
    });
    this.root.querySelector('#btn-pause-hud')?.addEventListener('click', () => {
      this.engine.togglePause();
    });
    this.elBoostTouch.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.triggerBoostFromUI();
    });

    this.setMetaCounts(this.umkmCount, this.onlineCount);
  }

  private renderLobbyUnit() {
    const v = VEHICLES[this.vehicleIdx];
    const info = this.root.querySelector('#unit-info')!;
    info.innerHTML = `
      <div class="unit-name-row">
        <h2 class="unit-name">${esc(v.name)}</h2>
        ${v.isSpecial ? '<span class="special-badge">SPESIAL UMKM</span>' : ''}
      </div>
      <p class="unit-tagline">${esc(v.tagline)}</p>
    `;

    const stats = this.root.querySelector('#unit-stats')!;
    const rows = [
      ['Ngebut', v.stats.speed],
      ['Tarikan', v.stats.accel],
      ['Lincah', v.stats.agility],
      ['Tahan', v.stats.durability],
    ] as const;
    stats.innerHTML = rows
      .map(
        ([label, val]) => `
        <div class="stat-row">
          <span class="stat-label">${label}</span>
          <div class="stat-bar"><div class="stat-fill" style="width:${val * 10}%"></div></div>
        </div>`,
      )
      .join('');

    const skill = this.root.querySelector('#unit-skill')!;
    skill.textContent = `Aksi (SPASI): ${v.skillName} — ${v.skillDesc}`;
  }

  private renderQuickOptions() {
    const wrap = this.root.querySelector('#lobby-quick-opts')!;
    const camLabel = this.settings.camera === 'third' ? '3rd Person' : 'Visor Helm';
    const touchLabel = this.settings.touchMode === 'drag' ? 'Geser Layar' : 'Joystick';
    const qMap = { auto: 'Otomatis', low: 'Hemat', high: 'Maksimal' } as const;
    wrap.innerHTML = `
      <button type="button" class="opt-chip" id="opt-cam">Kamera: <strong>${camLabel}</strong></button>
      <button type="button" class="opt-chip" id="opt-touch">HP: <strong>${touchLabel}</strong></button>
      <button type="button" class="opt-chip" id="opt-qual">Grafis: <strong>${qMap[this.settings.quality]}</strong></button>
    `;

    wrap.querySelector('#opt-cam')?.addEventListener('click', () => {
      this.engine.applySettings({ camera: this.settings.camera === 'third' ? 'first' : 'third' });
    });
    wrap.querySelector('#opt-touch')?.addEventListener('click', () => {
      this.engine.applySettings({ touchMode: this.settings.touchMode === 'drag' ? 'joystick' : 'drag' });
    });
    wrap.querySelector('#opt-qual')?.addEventListener('click', () => {
      const order = ['auto', 'low', 'high'] as const;
      const next = order[(order.indexOf(this.settings.quality) + 1) % order.length];
      this.engine.applySettings({ quality: next });
    });

    const soundBtn = this.root.querySelector('#btn-sound-lobby');
    if (soundBtn) soundBtn.textContent = `Suara: ${this.settings.sound ? 'ON' : 'OFF'}`;
    this.root.querySelector('#btn-mode-day')?.classList.toggle('active', this.settings.timeOfDay === 'day');
    this.root.querySelector('#btn-mode-night')?.classList.toggle('active', this.settings.timeOfDay === 'night');
    this.elMuteBtn.textContent = this.settings.sound ? '🔊' : '🔇';
    this.elJoyZone.classList.toggle('hidden', this.settings.touchMode !== 'joystick');
    this.elDragHint.classList.toggle('hidden', this.settings.touchMode !== 'drag');
    this.elVisor.classList.toggle('hidden', this.settings.camera !== 'first');
  }

  private bindJoystick() {
    let activeId: number | null = null;
    const maxDist = 34;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = this.elJoyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }
      this.elJoyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.engine.setJoystick(dx / maxDist, -dy / maxDist);
    };

    this.elJoyZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      activeId = e.pointerId;
      this.elJoyZone.setPointerCapture(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    this.elJoyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateStick(e.clientX, e.clientY);
    });
    const reset = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      this.elJoyKnob.style.transform = 'translate(-50%, -50%)';
      this.engine.setJoystick(0, 0);
    };
    this.elJoyZone.addEventListener('pointerup', reset);
    this.elJoyZone.addEventListener('pointercancel', reset);
  }

  public onSettingsChange(next: GameSettings) {
    this.settings = { ...next };
    this.renderQuickOptions();
  }

  public onPauseChange(paused: boolean) {
    if (paused) {
      this.openPauseModal();
    } else if (this.activeModal === 'pause') {
      this.closeModal();
    }
  }

  public onFinish(result: RunResult) {
    this.openFinishModal(result);
  }

  public updateHud(s: HudSnapshot) {
    const isPlaying = s.phase === 'playing' || s.phase === 'paused';
    this.lobbyEl.classList.toggle('hidden', s.phase !== 'lobby');
    this.hudEl.classList.toggle('hidden', !isPlaying);
    if (!isPlaying) return;

    this.elTimer.textContent = fmtTime(s.elapsedMs);
    this.elScore.textContent = `${fmtNum(s.score)} poin`;
    this.elCapsules.textContent = `Kapsul ${s.capsules}/${s.totalCapsules}`;

    const pct = Math.max(0, Math.min(100, (s.altitude / s.targetAltitude) * 100));
    this.elPlayerDot.style.left = `${pct.toFixed(1)}%`;
    this.elZonePill.textContent = s.zone.name.toUpperCase();
    this.elZonePill.style.borderColor = s.zone.color;
    this.elZonePill.style.color = s.zone.color;

    for (let i = 0; i < this.pilotDots.length; i++) {
      const p = s.pilots[i];
      if (!p) {
        this.pilotDots[i].classList.add('hidden');
      } else {
        const ppct = Math.max(0, Math.min(100, (p.altitude / s.targetAltitude) * 100));
        this.pilotDots[i].style.left = `${ppct.toFixed(1)}%`;
        this.pilotDots[i].title = `${p.name} (${p.altitude} m)`;
        this.pilotDots[i].classList.remove('hidden');
      }
    }

    if (s.combo > 1) {
      this.elComboPill.classList.remove('hidden');
      this.elComboText.textContent = `x${s.combo} KOMBO`;
      this.elComboFill.style.width = `${(s.comboTimerRatio * 100).toFixed(0)}%`;
    } else {
      this.elComboPill.classList.add('hidden');
    }

    if (s.callout) {
      if (s.callout.id !== this.lastCalloutId) {
        this.lastCalloutId = s.callout.id;
        this.elCallout.textContent = s.callout.text;
        this.elCallout.className = `callout-banner ${s.callout.tone}`;
        // Restart animation
        void this.elCallout.offsetWidth;
      }
    } else {
      this.elCallout.classList.add('hidden');
    }

    if (s.proximity) {
      this.elProximity.textContent = `• ${s.proximity.text}`;
      this.elProximity.classList.remove('hidden');
    } else {
      this.elProximity.classList.add('hidden');
    }

    this.elAltValue.textContent = `${fmtNum(s.altitude)} m`;
    this.elSpdValue.textContent = `${s.speed} m/d`;
    this.elBoostFill.style.width = `${s.boostEnergy}%`;
    const ready = s.boostEnergy >= 35;
    this.elBoostLabel.textContent = s.isBoosting
      ? 'TURBO AKTIF!'
      : ready
        ? 'SPASI / BOOST SIAP!'
        : `ISI ENERGI ${s.boostEnergy}%`;
    this.elBoostLabel.classList.toggle('ready', ready || s.isBoosting);
    this.elBoostTouch.classList.toggle('charging', !ready && !s.isBoosting);
    this.elStormVig.classList.toggle('active', s.inStorm);
    this.elCloudMist.classList.toggle('night', s.timeOfDay === 'night');
    this.elCloudMist.style.opacity = `${(s.cloudMist * 0.55).toFixed(3)}`;
  }

  private closeModal() {
    this.activeModal = 'none';
    this.modalHost.innerHTML = '';
  }

  private openPauseModal() {
    this.activeModal = 'pause';
    const sensLabel = { smooth: 'Halus', normal: 'Normal', agile: 'Gesit' } as const;
    const qualLabel = { auto: 'Otomatis', low: 'Hemat', high: 'Maksimal' } as const;

    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h3 class="modal-title">Tahan Orbit (Jeda)</h3>
            <button type="button" class="modal-close" id="m-close">×</button>
          </div>
          <div class="settings-grid">
            <div class="settings-row">
              <span>Suasana Langit</span>
              <button type="button" class="btn-ghost" id="s-time">${this.settings.timeOfDay === 'day' ? '☀️ Mode Siang' : '🌙 Mode Malam'}</button>
            </div>
            <div class="settings-row">
              <span>Kamera</span>
              <button type="button" class="btn-ghost" id="s-cam">${this.settings.camera === 'third' ? '3rd Person' : 'Visor Helm'}</button>
            </div>
            <div class="settings-row">
              <span>Kontrol Mobile</span>
              <button type="button" class="btn-ghost" id="s-touch">${this.settings.touchMode === 'drag' ? 'Geser Layar' : 'Joystick'}</button>
            </div>
            <div class="settings-row">
              <span>Sensitivitas Belok</span>
              <button type="button" class="btn-ghost" id="s-sens">${sensLabel[this.settings.sensitivity]}</button>
            </div>
            <div class="settings-row">
              <span>Kualitas Grafis</span>
              <button type="button" class="btn-ghost" id="s-qual">${qualLabel[this.settings.quality]}</button>
            </div>
            <div class="settings-row">
              <span>Pilot Lain (Live)</span>
              <button type="button" class="btn-ghost" id="s-live">${this.settings.showLivePlayers ? 'Tampil' : 'Sembunyi'}</button>
            </div>
            <div class="settings-row">
              <span>Suara & Musik</span>
              <button type="button" class="btn-ghost" id="s-sound">${this.settings.sound ? 'ON' : 'OFF'}</button>
            </div>
          </div>
          <div class="modal-btn-row">
            <button type="button" class="btn-primary" id="m-resume">Lanjut Terbang</button>
            <button type="button" class="btn-ghost" id="m-restart">Ulangi</button>
            <button type="button" class="btn-ghost" id="m-lobby">Lobi</button>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#m-close')?.addEventListener('click', () => this.engine.togglePause());
    this.modalHost.querySelector('#m-resume')?.addEventListener('click', () => this.engine.togglePause());
    this.modalHost.querySelector('#m-restart')?.addEventListener('click', () => {
      this.closeModal();
      void this.engine.startRun(this.nickname || 'Pilot Nusantara', VEHICLES[this.vehicleIdx].id);
    });
    this.modalHost.querySelector('#m-lobby')?.addEventListener('click', () => {
      this.closeModal();
      this.engine.returnToLobby();
    });
    this.modalHost.querySelector('#s-time')?.addEventListener('click', () => {
      this.engine.applySettings({
        timeOfDay: this.settings.timeOfDay === 'day' ? 'night' : 'day',
      });
      this.openPauseModal();
    });
    this.modalHost.querySelector('#s-cam')?.addEventListener('click', () => {
      this.engine.applySettings({ camera: this.settings.camera === 'third' ? 'first' : 'third' });
      this.openPauseModal();
    });
    this.modalHost.querySelector('#s-touch')?.addEventListener('click', () => {
      this.engine.applySettings({ touchMode: this.settings.touchMode === 'drag' ? 'joystick' : 'drag' });
      this.openPauseModal();
    });
    this.modalHost.querySelector('#s-sens')?.addEventListener('click', () => {
      const order = ['smooth', 'normal', 'agile'] as const;
      this.engine.applySettings({
        sensitivity: order[(order.indexOf(this.settings.sensitivity) + 1) % order.length],
      });
      this.openPauseModal();
    });
    this.modalHost.querySelector('#s-qual')?.addEventListener('click', () => {
      const order = ['auto', 'low', 'high'] as const;
      this.engine.applySettings({
        quality: order[(order.indexOf(this.settings.quality) + 1) % order.length],
      });
      this.openPauseModal();
    });
    this.modalHost.querySelector('#s-live')?.addEventListener('click', () => {
      this.engine.applySettings({ showLivePlayers: !this.settings.showLivePlayers });
      this.openPauseModal();
    });
    this.modalHost.querySelector('#s-sound')?.addEventListener('click', () => {
      this.engine.applySettings({ sound: !this.settings.sound });
      this.openPauseModal();
    });
  }

  private openFinishModal(r: RunResult) {
    this.activeModal = 'finish';
    const unitName = VEHICLE_MAP[r.vehicleId]?.name ?? r.vehicleId;
    const cardsHtml =
      r.encounteredUmkm.length > 0
        ? r.encounteredUmkm
            .slice(0, 6)
            .map(
              (ad) => `
              <a class="pasar-card" href="${esc(safeHref(ad.linkUrl))}" target="_blank" rel="noopener noreferrer">
                <div class="pasar-swatch" style="background:linear-gradient(${esc(ad.accentColor)},${esc(ad.primaryColor)})"></div>
                <div class="pasar-body">
                  <strong>${esc(ad.name)}</strong>
                  <small>${esc(ad.headline)} · ${esc(ad.category)}</small>
                </div>
                <span class="pasar-cta">Kunjungi →</span>
              </a>`,
            )
            .join('')
        : `<p style="font-size:0.78rem;color:#94a3b8">Belum ada satelit UMKM yang tercatat di penerbangan ini.</p>`;

    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h3 class="modal-title">🛰️ Berhasil Docking di Orbit!</h3>
            <button type="button" class="modal-close" id="m-close">×</button>
          </div>

          <div class="finish-score-hero">
            <div style="font-size:0.76rem;color:#cbd5e1">${esc(r.nickname)} · ${esc(unitName)}</div>
            <div class="finish-score-num">${fmtNum(r.score)}</div>
            <div style="font-family:var(--font-mono);font-size:0.74rem;color:#2dd4bf">
              ${r.rank ? `Peringkat #${r.rank} di Papan Skor` : 'Skor tersimpan'}
              ${r.isSpecialCapped ? ' · (Bonus unit spesial dibatasi 2.000)' : ''}
            </div>
          </div>

          <div class="finish-grid">
            <div class="finish-stat"><span>Waktu Tempuh</span><strong>${fmtTime(r.elapsedMs)}</strong></div>
            <div class="finish-stat"><span>Kombo Maks / Serempet</span><strong>x${r.maxCombo} (${r.grazeCount}x)</strong></div>
            <div class="finish-stat"><span>Kapsul Data</span><strong>${r.capsules}/${r.totalCapsules} (+${fmtNum(r.capsuleBonus)})</strong></div>
            <div class="finish-stat"><span>Suplai UMKM / Penalti</span><strong>+${fmtNum(r.umkmSupplyBonus)} / -${fmtNum(r.penalties)}</strong></div>
          </div>

          <h4 style="margin:6px 0 4px;font-size:0.86rem;color:#fbbf24">Pasar Orbit — UMKM yang Kamu Lewati</h4>
          <div class="pasar-umkm-list">${cardsHtml}</div>

          <div class="modal-btn-row">
            <button type="button" class="btn-primary" id="f-retry">Terbang Lagi</button>
            <button type="button" class="btn-ghost" id="f-umkm">Daftarkan UMKM</button>
            <button type="button" class="btn-ghost" id="f-lobby">Lobi</button>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#m-close')?.addEventListener('click', () => {
      this.closeModal();
      this.engine.returnToLobby();
    });
    this.modalHost.querySelector('#f-retry')?.addEventListener('click', () => {
      this.closeModal();
      void this.engine.startRun(this.nickname || 'Pilot Nusantara', r.vehicleId);
    });
    this.modalHost.querySelector('#f-umkm')?.addEventListener('click', () => this.openUmkmModal());
    this.modalHost.querySelector('#f-lobby')?.addEventListener('click', () => {
      this.closeModal();
      this.engine.returnToLobby();
    });
  }

  private async openLeaderboardModal() {
    this.activeModal = 'leaderboard';
    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h3 class="modal-title">🏆 Papan Skor Orbit</h3>
            <button type="button" class="modal-close" id="m-close">×</button>
          </div>
          <div class="tab-row">
            <button type="button" class="tab-btn ${this.leaderboardPeriod === 'hari-ini' ? 'active' : ''}" id="tab-today">HARI INI</button>
            <button type="button" class="tab-btn ${this.leaderboardPeriod === 'sepanjang-masa' ? 'active' : ''}" id="tab-all">SEPANJANG MASA</button>
          </div>
          <div id="lb-body" style="font-size:0.8rem;color:#94a3b8;text-align:center;padding:14px">Memuat skor...</div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#m-close')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('#tab-today')?.addEventListener('click', () => {
      this.leaderboardPeriod = 'hari-ini';
      void this.openLeaderboardModal();
    });
    this.modalHost.querySelector('#tab-all')?.addEventListener('click', () => {
      this.leaderboardPeriod = 'sepanjang-masa';
      void this.openLeaderboardModal();
    });

    const data = await this.net.fetchLeaderboard(this.leaderboardPeriod);
    this.setMetaCounts(this.umkmCount, this.onlineCount, data.totalRuns);

    const body = this.modalHost.querySelector('#lb-body');
    if (!body) return;
    if (data.entries.length === 0) {
      body.textContent = 'Belum ada skor tercatat untuk periode ini. Jadilah yang pertama sampai Orbit!';
      return;
    }

    const rowsHtml = data.entries
      .map(
        (e) => `
        <tr>
          <td class="num">${e.rank ?? '-'}</td>
          <td><strong>${esc(e.nickname)}</strong><br><small style="color:#94a3b8">${esc(VEHICLE_MAP[e.vehicleId as VehicleId]?.shortName ?? e.vehicleId)}${e.isSpecial ? ' ★' : ''}</small></td>
          <td class="num" style="color:#fbbf24;font-weight:700">${fmtNum(e.score)}</td>
          <td class="num">${fmtTime(e.elapsedMs)}</td>
        </tr>`,
      )
      .join('');

    body.innerHTML = `
      <div style="font-family:var(--font-mono);font-size:0.68rem;color:#94a3b8;margin-bottom:8px;text-align:left">
        ${fmtNum(data.totalPlayers)} pilot · ${fmtNum(data.totalRuns)} total penerbangan
      </div>
      <table class="score-table">
        <thead><tr><th class="num">#</th><th>Pilot</th><th class="num">Skor</th><th class="num">Waktu</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  private openGuideModal() {
    this.activeModal = 'guide';
    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h3 class="modal-title">📖 Cara Main LEPAS LANDAS!</h3>
            <button type="button" class="modal-close" id="m-close">×</button>
          </div>
          <ul class="guide-list">
            <li><strong>Tujuan:</strong> Meluncur dari Bumi (0 m) menembus Troposfer, Stratosfer, dan Karman Line menuju <strong>Stasiun Orbit Nusantara (10.000 m)</strong> secepat mungkin.</li>
            <li><strong>Kontrol Desktop:</strong> <code>WASD</code> / <code>Arrow Keys</code> untuk manuver, <code>Spasi</code> untuk Boost/Skill, <code>V</code> ganti kamera, <code>P</code>/<code>Esc</code> jeda, <code>M</code> suara.</li>
            <li><strong>Kontrol Mobile:</strong> Pilih <strong>Geser Layar</strong> (geser satu jari langsung di layar) atau <strong>Joystick</strong> di kiri bawah, lalu ketuk tombol <strong>BOOST</strong> di kanan bawah.</li>
            <li><strong>Skor & Kombo:</strong> Mulai dari <strong>12.000 poin</strong> (berkurang 28 poin/detik). Serempet tipis drone/asteroid/ranjau untuk memicu <strong>KOMBO hingga x8</strong> dan mengisi energi Boost.</li>
            <li><strong>Cincin Hijau & Kapsul:</strong> Lewati cincin Slipstream hijau untuk turbo & <em>barrel roll</em> otomatis. Kumpulkan 10 kapsul emas (+150 poin/kapsul).</li>
            <li><strong>Bahaya:</strong> Tabrakan mengurangi poin & mereset kombo. Hindari awan badai radiasi merah (-45 poin/detik).</li>
            <li><strong>UMKM Go To Space:</strong> Satelit, balon udara, dan gerbang atmosfer menayangkan iklan UMKM secara bergiliran tiap 5 menit. Tautan UMKM aman diklik di layar finis (<em>Pasar Orbit</em>).</li>
          </ul>
          <div style="margin-top:14px">
            <button type="button" class="btn-primary" style="width:100%" id="m-ok">Siap Meluncur!</button>
          </div>
        </div>
      </div>
    `;
    this.modalHost.querySelector('#m-close')?.addEventListener('click', () => this.closeModal());
    this.modalHost.querySelector('#m-ok')?.addEventListener('click', () => this.closeModal());
  }

  private openUmkmModal() {
    this.activeModal = 'umkm';
    let uploadedDataUrl: string | null = null;

    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <h3 class="modal-title">🛰️ Daftarkan UMKM ke Orbit (Gratis)</h3>
            <button type="button" class="modal-close" id="m-close">×</button>
          </div>

          <div class="umkm-preview" id="up-preview">
            <div class="umkm-preview-tag" id="up-cat">KULINER · IKLAN UMKM</div>
            <div class="umkm-preview-name" id="up-name">Nama Usaha Kamu</div>
            <div class="umkm-preview-head" id="up-head">Slogan Maks 5 Kata!</div>
          </div>

          <form class="form-grid" id="umkm-form">
            <div>
              <label class="form-label" for="uf-name">Nama Usaha</label>
              <input class="form-input" id="uf-name" maxlength="32" required placeholder="Contoh: Kopi Susu Senja" />
            </div>
            <div>
              <label class="form-label" for="uf-head">Slogan Banner (Maksimal 5 kata)</label>
              <input class="form-input" id="uf-head" maxlength="42" required placeholder="Contoh: Manis Gurih Siap Orbit" />
            </div>
            <div>
              <label class="form-label" for="uf-tag">Tagline Singkat (Opsional)</label>
              <input class="form-input" id="uf-tag" maxlength="50" placeholder="Buka tiap hari 08.00 - 22.00" />
            </div>
            <div class="form-row-2">
              <div>
                <label class="form-label" for="uf-cat">Kategori</label>
                <select class="form-input" id="uf-cat">
                  <option value="Kuliner">Kuliner</option>
                  <option value="Minuman">Minuman</option>
                  <option value="Camilan">Camilan</option>
                  <option value="Fashion">Fashion</option>
                  <option value="Jasa">Jasa</option>
                  <option value="UMKM Lokal">UMKM Lokal</option>
                </select>
              </div>
              <div>
                <label class="form-label" for="uf-link">Link IG / WA / Web</label>
                <input class="form-input" id="uf-link" placeholder="@tokokamu atau https://..." />
              </div>
            </div>
            <div class="form-row-2">
              <div>
                <label class="form-label" for="uf-c1">Warna Utama</label>
                <input class="form-input" type="color" id="uf-c1" value="#1e3a8a" style="height:38px;padding:3px" />
              </div>
              <div>
                <label class="form-label" for="uf-c2">Warna Aksen</label>
                <input class="form-input" type="color" id="uf-c2" value="#38bdf8" style="height:38px;padding:3px" />
              </div>
            </div>
            <div>
              <label class="form-label" for="uf-logo">Logo Usaha (Opsional, PNG/JPG/WebP maks 300KB)</label>
              <input class="form-input" type="file" id="uf-logo" accept="image/png,image/jpeg,image/webp" />
            </div>
            <div id="uf-msg"></div>
            <button type="submit" class="btn-primary">Kirim ke Antrean Satelit Orbit</button>
          </form>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#m-close')?.addEventListener('click', () => this.closeModal());

    const fName = this.modalHost.querySelector('#uf-name') as HTMLInputElement;
    const fHead = this.modalHost.querySelector('#uf-head') as HTMLInputElement;
    const fCat = this.modalHost.querySelector('#uf-cat') as HTMLSelectElement;
    const fC1 = this.modalHost.querySelector('#uf-c1') as HTMLInputElement;
    const fC2 = this.modalHost.querySelector('#uf-c2') as HTMLInputElement;
    const fLogo = this.modalHost.querySelector('#uf-logo') as HTMLInputElement;
    const msgEl = this.modalHost.querySelector('#uf-msg')!;

    const syncPreview = () => {
      const p = this.modalHost.querySelector('#up-preview') as HTMLElement;
      p.style.background = `linear-gradient(135deg, #070e22, ${fC1.value})`;
      p.style.borderColor = fC2.value;
      this.modalHost.querySelector('#up-cat')!.textContent = `${fCat.value.toUpperCase()} · IKLAN UMKM`;
      this.modalHost.querySelector('#up-name')!.textContent = fName.value.trim() || 'Nama Usaha Kamu';
      const headEl = this.modalHost.querySelector('#up-head') as HTMLElement;
      headEl.textContent = fHead.value.trim() || 'Slogan Maks 5 Kata!';
      headEl.style.color = fC2.value;
    };

    [fName, fHead, fCat, fC1, fC2].forEach((el) => el.addEventListener('input', syncPreview));

    fLogo.addEventListener('change', () => {
      const file = fLogo.files?.[0];
      if (!file) {
        uploadedDataUrl = null;
        return;
      }
      if (file.size > 300_000) {
        msgEl.innerHTML = `<div class="form-msg err">Ukuran logo terlalu besar (maks 300 KB).</div>`;
        fLogo.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        uploadedDataUrl = typeof reader.result === 'string' ? reader.result : null;
      };
      reader.readAsDataURL(file);
    });

    this.modalHost.querySelector('#umkm-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload: UmkmRegisterPayload = {
        name: fName.value.trim(),
        headline: fHead.value.trim(),
        tagline: (this.modalHost.querySelector('#uf-tag') as HTMLInputElement).value.trim(),
        category: fCat.value,
        primaryColor: fC1.value,
        accentColor: fC2.value,
        linkUrl: (this.modalHost.querySelector('#uf-link') as HTMLInputElement).value.trim(),
        imageData: uploadedDataUrl,
      };
      msgEl.innerHTML = `<div class="form-msg ok">Mengirim banner ke orbit...</div>`;
      const res = await this.net.registerUmkm(payload);
      if (!res.ok) {
        msgEl.innerHTML = `<div class="form-msg err">${esc(res.error ?? 'Gagal mendaftarkan UMKM.')}</div>`;
        return;
      }
      if (res.pendingModeration) {
        msgEl.innerHTML = `<div class="form-msg ok">Berhasil dikirim! <strong>${esc(res.ad?.name ?? payload.name)}</strong> masuk antrean moderasi Admin sebelum tayang di orbit.</div>`;
        return;
      }
      msgEl.innerHTML = `<div class="form-msg ok">Berhasil! <strong>${esc(res.ad?.name ?? payload.name)}</strong> sudah masuk rotasi satelit orbit.</div>`;
      const rot = await this.net.fetchUmkmRotation();
      const newList = res.ad ? [res.ad, ...rot.aktif.filter((a) => a.id !== res.ad!.id)] : rot.aktif;
      this.engine.setUmkmAds(newList);
      this.setMetaCounts(rot.ikut, this.onlineCount);
    });
  }

  public dispose() {
    window.clearInterval(this.ledTimer);
  }
}
