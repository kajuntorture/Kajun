import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:8001';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth API
export const authAPI = {
  register: (email: string, password: string, name: string) =>
    api.post('/auth/register', { email, password, name }),
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  getMe: () => api.get('/auth/me'),
};

// Personas API
export const personasAPI = {
  getAll: () => api.get('/personas'),
  create: (name: string, system_prompt: string, model_preference: string, avatar_color: string) =>
    api.post('/personas', { name, system_prompt, model_preference, avatar_color }),
  delete: (id: string) => api.delete(`/personas/${id}`),
};

// Conversations API
export const conversationsAPI = {
  getAll: () => api.get('/conversations'),
  create: (title: string, model: string, persona_id?: string) =>
    api.post('/conversations', { title, model, persona_id }),
  get: (id: string) => api.get(`/conversations/${id}`),
  delete: (id: string) => api.delete(`/conversations/${id}`),
  getMessages: (id: string) => api.get(`/conversations/${id}/messages`),
};

// Chat API
export const chatAPI = {
  send: (conversation_id: string, content: string, model: string, persona_id?: string) =>
    api.post('/chat', { conversation_id, content, model, persona_id }),
};

// Subscription API
export const subscriptionAPI = {
  getTiers: () => api.get('/subscription/tiers'),
  update: (tier: string) => api.post('/subscription/update', { tier }),
  getModels: () => api.get('/models'),
};

// Payments API
export const paymentsAPI = {
  createCheckout: (tier: string, origin_url: string) =>
    api.post('/payments/checkout', { tier, origin_url }),
  getStatus: (session_id: string) =>
    api.get(`/payments/status/${session_id}`),
};

// AI Features API
export const aiAPI = {
  getModes: () => api.get('/ai/modes'),
  generateCode: (prompt: string, language: string, model: string) =>
    api.post('/ai/code-generate', { prompt, language, model }),
  analyzeImage: (image_base64: string, question: string, model: string) =>
    api.post('/ai/analyze-image', { image_base64, question, model }),
  summarize: (text: string) =>
    api.post('/ai/summarize', { text }),
  translate: (text: string, target_language: string) =>
    api.post('/ai/translate', { text, target_language }),
};

export default api;
