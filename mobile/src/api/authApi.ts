import { apiClient } from './client';
import { AuthTokenResponse, AuthUserDto } from '../types/api';

export const authApi = {
  async loginWithPassword(email: string, password: string, deviceId?: string): Promise<AuthTokenResponse> {
    const { data } = await apiClient.post<AuthTokenResponse>('/auth/login', {
      email,
      password,
      deviceId,
    });
    return data;
  },

  async loginWithGoogle(idToken: string, deviceId?: string): Promise<AuthTokenResponse> {
    const { data } = await apiClient.post<AuthTokenResponse>('/auth/google', {
      idToken,
      deviceId,
    });
    return data;
  },

  async logout(refreshToken: string | null, revokeAllSessions = false): Promise<void> {
    await apiClient.post('/auth/logout', {
      refreshToken,
      revokeAllSessions,
    });
  },

  async forgotPassword(email: string): Promise<void> {
    await apiClient.post('/auth/forgot-password', { email });
  },

  async resetPassword(email: string, token: string, newPassword: string): Promise<void> {
    await apiClient.post('/auth/reset-password', { email, token, newPassword });
  },

  async getCurrentUser(): Promise<AuthUserDto> {
    const { data } = await apiClient.get<AuthUserDto>('/auth/me');
    return data;
  },
};
