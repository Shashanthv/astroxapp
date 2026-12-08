import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { secureStorage } from '../storage/secureStorage';
import { AuthTokenResponse, ProblemDetailsError } from '../types/api';

const DEFAULT_API_URL = 'http://10.0.2.2:5150/api/v1';

function resolveApiBaseUrl(): string {
  const configured =
    process.env.EXPO_PUBLIC_API_URL ||
    (Constants.expoConfig?.extra?.apiUrl as string | undefined);

  const hostUri = Constants.expoConfig?.hostUri;
  const metroHost = hostUri ? hostUri.split(':')[0] : undefined;

  if (configured && !configured.includes('10.0.2.2') && !configured.includes('localhost')) {
    return configured;
  }

  if (
    metroHost &&
    metroHost !== 'localhost' &&
    metroHost !== '127.0.0.1' &&
    !metroHost.endsWith('.exp.direct')
  ) {
    return `http://${metroHost}:5150/api/v1`;
  }

  return configured || DEFAULT_API_URL;
}

export const API_BASE_URL: string = resolveApiBaseUrl();

export class ApiClientError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string[]>;

  constructor(message: string, status = 500, code = 'api.error', fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

let refreshPromise: Promise<AuthTokenResponse> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function registerUnauthorizedHandler(cb: () => void) {
  onUnauthorizedCallback = cb;
}

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await secureStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

async function performSingleFlightRefresh(): Promise<AuthTokenResponse> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = await secureStorage.getRefreshToken();
      if (!refreshToken) {
        throw new ApiClientError('Session expired. Please sign in again.', 401, 'auth.no_refresh_token');
      }

      const response = await axios.post<AuthTokenResponse>(
        `${API_BASE_URL}/auth/refresh`,
        { refreshToken },
        { timeout: 15000, headers: { 'Content-Type': 'application/json' } }
      );

      await secureStorage.saveSession(
        response.data.accessToken,
        response.data.refreshToken,
        response.data.user
      );

      return response.data;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ProblemDetailsError>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/google') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        const refreshed = await performSingleFlightRefresh();
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        await secureStorage.clearSession();
        onUnauthorizedCallback?.();
        return Promise.reject(normalizeApiError(refreshError));
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export function normalizeApiError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;

  if (axios.isAxiosError<ProblemDetailsError>(err)) {
    if (!err.response) {
      return new ApiClientError(
        'Network unreachable. Check your internet connection or server URL.',
        0,
        'network.offline'
      );
    }

    const data = err.response.data;
    const fieldErrorSummary = data?.errors
      ? Object.entries(data.errors)
          .flatMap(([field, msgs]) =>
            Array.isArray(msgs) ? msgs.map((m) => (field ? `${field}: ${m}` : m)) : []
          )
          .filter(Boolean)
          .slice(0, 3)
          .join('\n')
      : '';

    const message =
      fieldErrorSummary ||
      data?.detail ||
      data?.title ||
      (err.response.status === 429
        ? 'Too many requests. Please wait a moment and try again.'
        : 'Request failed.');

    return new ApiClientError(
      message,
      err.response.status,
      data?.code || data?.title || `http.${err.response.status}`,
      data?.errors
    );
  }

  if (err instanceof Error) {
    return new ApiClientError(err.message, 500, 'client.error');
  }

  return new ApiClientError('An unexpected error occurred.', 500, 'unknown.error');
}
