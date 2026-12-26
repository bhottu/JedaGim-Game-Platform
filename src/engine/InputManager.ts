import type { SensitivityMode, TouchMode } from '../types.ts';

export class InputManager {
  public steerX = 0;
  public steerY = 0;

  private keys = new Set<string>();
  private dragPointerId: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragSteerX = 0;
  private dragSteerY = 0;

  private joySteerX = 0;
  private joySteerY = 0;

  private boostQueued = false;
  private cameraQueued = false;
  private pauseQueued = false;
  private muteQueued = false;

  private touchMode: TouchMode = 'drag';
  private sensitivity: SensitivityMode = 'normal';
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  public setConfig(touchMode: TouchMode, sensitivity: SensitivityMode) {
    this.touchMode = touchMode;
    this.sensitivity = sensitivity;
    if (touchMode !== 'drag') {
      this.dragPointerId = null;
      this.dragSteerX = 0;
      this.dragSteerY = 0;
    }
  }

  public setJoystick(x: number, y: number) {
    this.joySteerX = Math.max(-1, Math.min(1, x));
    this.joySteerY = Math.max(-1, Math.min(1, y));
  }

  public triggerBoost() {
    this.boostQueued = true;
  }

  public consumeBoost(): boolean {
    const v = this.boostQueued;
    this.boostQueued = false;
    return v;
  }

  public consumeCameraToggle(): boolean {
    const v = this.cameraQueued;
    this.cameraQueued = false;
    return v;
  }

  public consumePauseToggle(): boolean {
    const v = this.pauseQueued;
    this.pauseQueued = false;
    return v;
  }

  public consumeMuteToggle(): boolean {
    const v = this.muteQueued;
    this.muteQueued = false;
    return v;
  }

  private getSensitivityMul(): number {
    if (this.sensitivity === 'smooth') return 0.78;
    if (this.sensitivity === 'agile') return 1.24;
    return 1.0;
  }

  public update(dt: number) {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky -= 1;

    // Gentle auto-recenter when touch drag is released or idle
    if (this.dragPointerId === null) {
      const decay = Math.exp(-9.5 * dt);
      this.dragSteerX *= decay;
      this.dragSteerY *= decay;
    } else {
      const driftDecay = Math.exp(-4.2 * dt);
      this.dragSteerX *= driftDecay;
      this.dragSteerY *= driftDecay;
    }

    const mul = this.getSensitivityMul();
    let tx = kx;
    let ty = ky;
    if (Math.abs(this.joySteerX) > 0.04 || Math.abs(this.joySteerY) > 0.04) {
      tx = this.joySteerX;
      ty = this.joySteerY;
    } else if (Math.abs(this.dragSteerX) > 0.02 || Math.abs(this.dragSteerY) > 0.02) {
      tx = this.dragSteerX;
      ty = this.dragSteerY;
    }

    const mag = Math.hypot(tx, ty);
    if (mag > 1) {
      tx /= mag;
      ty /= mag;
    }

    const targetX = Math.max(-1, Math.min(1, tx * mul));
    const targetY = Math.max(-1, Math.min(1, ty * mul));
    const smooth = 1 - Math.exp(-15 * dt);
    this.steerX += (targetX - this.steerX) * smooth;
    this.steerY += (targetY - this.steerY) * smooth;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      return;
    }
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'Space') this.boostQueued = true;
      if (e.code === 'KeyV') this.cameraQueued = true;
      if (e.code === 'KeyP' || e.code === 'Escape') this.pauseQueued = true;
      if (e.code === 'KeyM') this.muteQueued = true;
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.touchMode !== 'drag') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.dragPointerId = e.pointerId;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.touchMode !== 'drag' || e.pointerId !== this.dragPointerId) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    const scale = 1 / Math.max(95, Math.min(window.innerWidth, window.innerHeight) * 0.14);
    this.dragSteerX = Math.max(-1.1, Math.min(1.1, this.dragSteerX + dx * scale));
    this.dragSteerY = Math.max(-1.1, Math.min(1.1, this.dragSteerY - dy * scale));
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.dragPointerId) {
      this.dragPointerId = null;
    }
  };

  public dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }
}
