import type { GameSettings, UmkmAd } from '../types.ts';

export const DEFAULT_SETTINGS: GameSettings = {
  camera: 'third',
  touchMode: 'drag',
  quality: 'auto',
  sound: true,
  music: true,
  showLivePlayers: true,
  sensitivity: 'normal',
  timeOfDay: 'day',
};

export const LED_MESSAGES = [
  'RUNNING TEXT INI BISA DISEWA UMKM · KLIK BUAT DAFTAR!',
  'BUMI LAGI MACET & PANAS · WAKTUNYA KABUR KE ORBIT!',
  'UMKM INDONESIA GO TO SPACE · SLOT ROTASI GRATIS 24 JAM!',
  'SEREMPET SATELIT DAPAT KOMBO · JANGAN SAMPAI NABRAK YA!',
  'CINCIN HIJAU = ARUS SLIPSTREAM · AUTO NGEGAS KE 10 KM!',
];

export const FALLBACK_UMKM_ADS: UmkmAd[] = [
  {
    id: 'umkm-kopi-bumi',
    name: 'Kopi Susu Bumi',
    headline: 'Kopi Aren Siap Orbit',
    tagline: 'Bekal wajib sebelum tembus atmosfer',
    category: 'Kuliner & Kopi',
    primaryColor: '#7c2d12',
    accentColor: '#fbbf24',
    linkUrl: 'https://instagram.com',
  },
  {
    id: 'umkm-seblak-meteor',
    name: 'Seblak Meteor Teh Ani',
    headline: 'Pedasnya Tembus Atmosfer',
    tagline: 'Level 1 sampai level Karman Line',
    category: 'Kuliner',
    primaryColor: '#991b1b',
    accentColor: '#fb923c',
    linkUrl: 'https://instagram.com',
  },
  {
    id: 'umkm-bakso-gravitasi',
    name: 'Bakso Gravitasi Mas Eko',
    headline: 'Urat Padat Tanpa Melayang',
    tagline: 'Kuah kaldu panas 24 jam',
    category: 'Kuliner',
    primaryColor: '#065f46',
    accentColor: '#34d399',
    linkUrl: 'https://instagram.com',
  },
  {
    id: 'umkm-batik-nebula',
    name: 'Batik Nebula Solo',
    headline: 'Elegan Sampai Luar Angkasa',
    tagline: 'Batik tulis modern buatan lokal',
    category: 'Fashion',
    primaryColor: '#312e81',
    accentColor: '#c084fc',
    linkUrl: 'https://instagram.com',
  },
  {
    id: 'umkm-dimsum-stratosfer',
    name: 'Dimsum Stratosfer',
    headline: 'Hangat di Ketinggian 10KM',
    tagline: 'Mentai lumer & chili oil mantap',
    category: 'Kuliner',
    primaryColor: '#0f766e',
    accentColor: '#fde047',
    linkUrl: 'https://instagram.com',
  },
  {
    id: 'umkm-martabak-komet',
    name: 'Martabak Komet 88',
    headline: 'Tebal Lumer Anti Galau',
    tagline: 'Topping melimpah sepanjang malam',
    category: 'Kuliner',
    primaryColor: '#581c87',
    accentColor: '#facc15',
    linkUrl: 'https://instagram.com',
  },
];

export const BOT_PILOTS_TEMPLATE = [
  { id: 'bot-raka', name: 'Raka', unit: 'hoverboard-ion' as const, speedBase: 162, offset: 480 },
  { id: 'bot-salsa', name: 'Salsa', unit: 'jetpack-rakitan' as const, speedBase: 138, offset: 140 },
  { id: 'bot-dika', name: 'Dika', unit: 'kapsul-elpiji' as const, speedBase: 149, offset: 1120 },
  { id: 'bot-nadia', name: 'Nadia', unit: 'kargo-umkm' as const, speedBase: 171, offset: 2450 },
  { id: 'bot-bima', name: 'Bima', unit: 'jetpack-rakitan' as const, speedBase: 126, offset: 3700 },
  { id: 'bot-tari', name: 'Tari', unit: 'hoverboard-ion' as const, speedBase: 155, offset: 5300 },
  { id: 'bot-fajar', name: 'Fajar', unit: 'kapsul-elpiji' as const, speedBase: 141, offset: 7200 },
];
