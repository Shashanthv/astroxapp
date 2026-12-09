import * as SecureStore from 'expo-secure-store';
import { AuthUserDto } from '../types/api';

const ACCESS_TOKEN_KEY = 'astrox.auth.access_token';
const REFRESH_TOKEN_KEY = 'astrox.auth.refresh_token';
const USER_PROFILE_KEY = 'astrox.auth.user_profile';
const THEME_PREF_KEY = 'astrox.ui.theme_preference';

export const secureStorage = {
  async saveSession(accessToken: string, refreshToken: string, user: AuthUserDto): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
      SecureStore.setItemAsync(USER_PROFILE_KEY, JSON.stringify(user)),
    ]);
  },

  async getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async getCachedUser(): Promise<AuthUserDto | null> {
    const raw = await SecureStore.getItemAsync(USER_PROFILE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUserDto;
    } catch {
      return null;
    }
  },

  async saveCachedUser(user: AuthUserDto): Promise<void> {
    await SecureStore.setItemAsync(USER_PROFILE_KEY, JSON.stringify(user));
  },

  async clearSession(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_PROFILE_KEY),
    ]);
  },

  async getThemePreference(): Promise<string | null> {
    return SecureStore.getItemAsync(THEME_PREF_KEY);
  },

  async saveThemePreference(pref: string): Promise<void> {
    await SecureStore.setItemAsync(THEME_PREF_KEY, pref);
  },

  async getPanoRate(): Promise<number> {
    const raw = await SecureStore.getItemAsync('astrox_streetview_pano_rate');
    const parsed = raw ? Number(raw) : NaN;
    return !Number.isNaN(parsed) && parsed > 0 ? parsed : 500;
  },

  async savePanoRate(rate: number): Promise<void> {
    if (rate > 0) {
      await SecureStore.setItemAsync('astrox_streetview_pano_rate', String(rate));
    }
  },
};
