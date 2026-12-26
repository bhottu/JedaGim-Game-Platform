import * as THREE from 'three';
import type { UmkmAd } from '../types.ts';

const textureCache = new Map<string, THREE.CanvasTexture>();
const loadedImages = new Map<string, HTMLImageElement>();

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBannerCanvas(canvas: HTMLCanvasElement, ad: UmkmAd, img?: HTMLImageElement) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Futuristic dark metallic gradient tinted with UMKM primary color
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#070e22');
  bg.addColorStop(0.55, ad.primaryColor);
  bg.addColorStop(1, '#09132c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle holographic grid/scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  // Soft diagonal gloss sweep
  const gloss = ctx.createLinearGradient(0, 0, w * 0.7, h);
  gloss.addColorStop(0, 'rgba(255,255,255,0.14)');
  gloss.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h);

  // Glowing frame border + corner brackets
  ctx.strokeStyle = ad.accentColor;
  ctx.lineWidth = 6;
  roundRect(ctx, 8, 8, w - 16, h - 16, 18);
  ctx.stroke();

  // Top-left category pill
  ctx.fillStyle = 'rgba(5, 10, 24, 0.78)';
  roundRect(ctx, 24, 22, 162, 34, 17);
  ctx.fill();
  ctx.strokeStyle = ad.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ad.accentColor;
  ctx.font = '700 17px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ad.category.toUpperCase().slice(0, 14), 105, 40);

  // Top-right IKLAN UMKM badge
  ctx.fillStyle = ad.accentColor;
  roundRect(ctx, w - 150, 22, 126, 32, 8);
  ctx.fill();
  ctx.fillStyle = '#050a18';
  ctx.font = '800 15px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('IKLAN UMKM', w - 87, 39);

  // Optional left logo emblem (uploaded image or stylized initial badge)
  const emblemX = 28;
  const emblemY = 82;
  const emblemSize = 114;
  ctx.save();
  roundRect(ctx, emblemX, emblemY, emblemSize, emblemSize, 18);
  ctx.clip();
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, emblemX, emblemY, emblemSize, emblemSize);
  } else {
    ctx.fillStyle = 'rgba(5, 12, 28, 0.72)';
    ctx.fillRect(emblemX, emblemY, emblemSize, emblemSize);
    const initials = ad.name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');
    ctx.fillStyle = ad.accentColor;
    ctx.font = '800 48px Space Grotesk, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials || '★', emblemX + emblemSize / 2, emblemY + emblemSize / 2 + 2);
  }
  ctx.restore();

  ctx.strokeStyle = ad.accentColor;
  ctx.lineWidth = 3;
  roundRect(ctx, emblemX, emblemY, emblemSize, emblemSize, 18);
  ctx.stroke();

  // Text block (large, legible in <1 second while flying fast!)
  const tx = emblemX + emblemSize + 22;
  const maxW = w - tx - 26;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.font = '700 22px Space Grotesk, sans-serif';
  ctx.fillText(ad.name.slice(0, 24), tx, 84, maxW);

  // Auto-size headline (max 2 lines)
  const words = ad.headline.split(/\s+/).filter(Boolean);
  let line1 = '';
  let line2 = '';
  if (words.length <= 2) {
    line1 = words.join(' ');
  } else {
    const mid = Math.ceil(words.length / 2);
    line1 = words.slice(0, mid).join(' ');
    line2 = words.slice(mid).join(' ');
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 36px Space Grotesk, sans-serif';
  if (line2) {
    ctx.fillText(line1, tx, 118, maxW);
    ctx.fillStyle = ad.accentColor;
    ctx.fillText(line2, tx, 158, maxW);
  } else {
    ctx.fillText(line1, tx, 128, maxW);
  }

  // Bottom bar tagline
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = '500 17px Space Grotesk, sans-serif';
  const bottomText = ad.tagline ? ad.tagline.slice(0, 46) : 'UMKM Indonesia Go To Space';
  ctx.fillText(bottomText, 28, h - 38, w - 56);
}

export function getUmkmBannerTexture(ad: UmkmAd): THREE.CanvasTexture {
  const key = `${ad.id}:${ad.headline}:${ad.primaryColor}:${ad.accentColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;

  drawBannerCanvas(canvas, ad);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);

  if (ad.imageData && !loadedImages.has(ad.id)) {
    const img = new Image();
    img.onload = () => {
      loadedImages.set(ad.id, img);
      drawBannerCanvas(canvas, ad, img);
      tex.needsUpdate = true;
    };
    img.src = ad.imageData;
  } else if (loadedImages.has(ad.id)) {
    drawBannerCanvas(canvas, ad, loadedImages.get(ad.id));
    tex.needsUpdate = true;
  }

  return tex;
}

export function createGateHeaderTexture(zoneTitle: string, colorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#071127';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = colorHex;
  ctx.font = '800 32px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(zoneTitle.toUpperCase(), 256, 49);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function disposeUmkmTextures() {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
  loadedImages.clear();
}
