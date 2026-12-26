export type UserRole = 'admin' | 'user';
export type GameSourceType = 'internal' | 'embed';

export interface UserPreferences {
  timeOfDay?: 'day' | 'night';
  touchMode?: 'drag' | 'joystick';
  quality?: 'auto' | 'low' | 'high';
  sound?: boolean;
}

export interface UserPublic {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  avatarColor: string;
  bio: string;
  preferences: UserPreferences;
  createdAt: number;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  icon: string;
  sortOrder: number;
  gameCount: number;
}

export interface GameItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  categorySlug: string;
  categoryName?: string;
  categoryIcon?: string;
  sourceType: GameSourceType;
  gameUrl: string;
  thumbnailUrl: string;
  accentColor: string;
  badge: string;
  isVisible: boolean;
  isFeatured: boolean;
  playCount: number;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface AdminOverview {
  totalGames: number;
  visibleGames: number;
  hiddenGames: number;
  totalPlays: number;
  totalUsers: number;
  totalUmkm: number;
  activeUmkm: number;
  totalImpressions: number;
  totalScores: number;
}

export interface AdminUmkmItem {
  id: string;
  name: string;
  headline: string;
  tagline: string;
  category: string;
  primaryColor: string;
  accentColor: string;
  linkUrl: string;
  impressions: number;
  status: 'aktif' | 'nonaktif';
  createdAt: number;
}
