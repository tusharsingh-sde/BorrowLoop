import axios from 'axios';

const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').trim();
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '') || 'http://127.0.0.1:8000';
export const TOKEN_STORAGE_KEY = 'borrowloop_token';

const rawDemoFlag = import.meta.env.VITE_ENABLE_DEMO;
export const DEMO_MODE_ENABLED =
  rawDemoFlag != null && String(rawDemoFlag).trim() !== ''
    ? String(rawDemoFlag).trim().toLowerCase() === 'true'
    : import.meta.env.DEV;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData && config.headers) {
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Content-Type');
      }
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export function resolveImageUrl(path) {
  if (!path || typeof path !== 'string') return null;
  const trimmed = path.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return `${API_BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Extracts a human-readable error message from Axios/FastAPI errors.
 * Handles string `detail`, Pydantic validation arrays, and generic network errors.
 */
export function extractErrorMessage(error, fallback = 'Something went wrong') {
  if (!error) return fallback;

  const detail = error.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim().length > 0) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) => item?.msg || (typeof item === 'string' ? item : ''))
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join('; ');
    }
  }
  if (typeof error.response?.data?.message === 'string') {
    return error.response.data.message;
  }
  if (typeof error.message === 'string' && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function fetchUsers() {
  const { data } = await api.get('/api/users');
  return data;
}

export async function demoLogin(userId) {
  const { data } = await api.post(`/api/auth/demo-login/${userId}`);
  return data;
}

export async function loginUser(credentials) {
  const { data } = await api.post('/api/auth/login', credentials);
  return data;
}

export async function registerUser(payload) {
  const { data } = await api.post('/api/auth/register', payload);
  return data;
}

export async function fetchItems({ search = '', category = '', status = '' } = {}) {
  const params = {};
  if (search && search.trim()) params.search = search.trim();
  if (category && category !== 'All') params.category = category;
  if (status && status !== 'All') params.status = status;
  const { data } = await api.get('/api/items', { params });
  return data;
}

export async function uploadItemImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post('/api/uploads/image', formData);
  return data;
}

export async function createItem(payload) {
  const { data } = await api.post('/api/items', payload);
  return data;
}

export async function deleteItem(itemId) {
  const { data } = await api.delete(`/api/items/${itemId}`);
  return data;
}

export async function markItemAvailable(itemId) {
  const { data } = await api.patch(`/api/items/${itemId}/mark-available`);
  return data;
}

export async function requestBorrow(itemId, payload) {
  const { data } = await api.post(`/api/items/${itemId}/request`, payload);
  return data;
}

export async function approveRequest(reqId) {
  const { data } = await api.patch(`/api/requests/${reqId}/approve`);
  return data;
}

export async function rejectRequest(reqId) {
  const { data } = await api.patch(`/api/requests/${reqId}/reject`);
  return data;
}

export async function cancelRequest(reqId) {
  const { data } = await api.post(`/api/requests/${reqId}/cancel`);
  return data;
}

export async function confirmHandover(reqId, otp) {
  const { data } = await api.post(`/api/requests/${reqId}/confirm-handover`, { otp });
  return data;
}

export async function confirmReturn(reqId, payload = { return_condition: 'GOOD', damage_note: null }) {
  const { data } = await api.post(`/api/requests/${reqId}/confirm-return`, payload);
  return data;
}

export async function disputeRequest(reqId, reason) {
  const { data } = await api.post(`/api/requests/${reqId}/dispute`, { reason });
  return data;
}

export async function fetchDashboard() {
  const { data } = await api.get('/api/dashboard');
  return data;
}

export const getMyProfile = () => api.get('/api/profile/me').then((r) => r.data);
export const updateMyProfile = (payload) => api.patch('/api/profile/me', payload).then((r) => r.data);
export const getPublicProfile = (userId) => api.get(`/api/users/public/${userId}`).then((r) => r.data);
export const createComplaint = (payload) => api.post('/api/complaints', payload).then((r) => r.data);
export const getComplaints = () => api.get('/api/complaints').then((r) => r.data);

export default api;
