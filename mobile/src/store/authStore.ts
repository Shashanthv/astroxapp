import { create } from 'zustand';
import { Platform } from 'react-native';
import { authApi } from '../api/authApi';
import { registerUnauthorizedHandler } from '../api/client';
import { secureStorage } from '../storage/secureStorage';
import { AuthTokenResponse, AuthUserDto, PERMISSIONS } from '../types/api';

interface AuthState {
  user: AuthUserDto | null;
  isHydrated: boolean;
  isAuthenticated: boolean;
  bootstrapSession: () => Promise<void>;
  setSession: (response: AuthTokenResponse) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: (revokeAllSessions?: boolean) => Promise<void>;
  hasPermission: (permissionCode: string) => boolean;
  isAdmin: () => boolean;
}

const getDeviceId = () => `android-${Platform.OS}-${Platform.Version}`;

export const useAuthStore = create<AuthState>((set, get) => {
  registerUnauthorizedHandler(() => {
    set({ user: null, isAuthenticated: false });
  });

  return {
    user: null,
    isHydrated: false,
    isAuthenticated: false,

    bootstrapSession: async () => {
      try {
        const [accessToken, cachedUser] = await Promise.all([
          secureStorage.getAccessToken(),
          secureStorage.getCachedUser(),
        ]);

        if (!accessToken || !cachedUser) {
          set({ user: null, isAuthenticated: false, isHydrated: true });
          return;
        }

        // Optimistically hydrate from SecureStore for instant startup & offline tolerance,
        // then revalidate live role/permissions against the backend.
        set({ user: cachedUser, isAuthenticated: true, isHydrated: true });

        try {
          const liveUser = await authApi.getCurrentUser();
          await secureStorage.saveCachedUser(liveUser);
          set({ user: liveUser, isAuthenticated: true });
        } catch (err: unknown) {
          // If offline (status 0), keep cached authenticated session until connectivity returns;
          // if 401/403, the interceptor already clears tokens.
          const status = (err as { status?: number })?.status;
          if (status === 401 || status === 403) {
            await secureStorage.clearSession();
            set({ user: null, isAuthenticated: false });
          }
        }
      } catch {
        set({ user: null, isAuthenticated: false, isHydrated: true });
      }
    },

    setSession: async (response: AuthTokenResponse) => {
      await secureStorage.saveSession(
        response.accessToken,
        response.refreshToken,
        response.user
      );
      set({ user: response.user, isAuthenticated: true, isHydrated: true });
    },

    refreshProfile: async () => {
      const liveUser = await authApi.getCurrentUser();
      await secureStorage.saveCachedUser(liveUser);
      set({ user: liveUser, isAuthenticated: true });
    },

    logout: async (revokeAllSessions = false) => {
      const refreshToken = await secureStorage.getRefreshToken();
      try {
        await authApi.logout(refreshToken, revokeAllSessions);
      } catch {
        // Always clear local credentials even if network fails during logout
      } finally {
        await secureStorage.clearSession();
        set({ user: null, isAuthenticated: false });
      }
    },

    hasPermission: (permissionCode: string) => {
      const user = get().user;
      if (!user) return false;
      return user.permissions.includes(permissionCode);
    },

    isAdmin: () => {
      const user = get().user;
      if (!user) return false;
      return (
        user.roles.includes('Admin') ||
        user.permissions.includes(PERMISSIONS.DASHBOARD_ADMIN)
      );
    },
  };
});

export { getDeviceId };
