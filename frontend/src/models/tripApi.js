import { api } from './apiClient.js';

export const tripApi = {
  list: () => api('/trips'),
  get: (id) => api(`/trips/${id}`),
  create: (name, destination) => api('/trips', { method: 'POST', body: { name, destination } }),
  join: (code) => api('/trips/join', { method: 'POST', body: { code } }),
  setStatus: (id, status) => api(`/trips/${id}/status`, { method: 'PATCH', body: { status } }),
  setDestination: (id, lat, lng, name) => api(`/trips/${id}/destination`, { method: 'PUT', body: { lat, lng, name } }),
  addStop: (id, stop) => api(`/trips/${id}/stops`, { method: 'POST', body: stop }),
  preview: (body) => api('/route/preview', { method: 'POST', body }), // route before any trip exists
  reorderStops: (id, ids) => api(`/trips/${id}/stops/order`, { method: 'PUT', body: { ids } }),
  messages: (id) => api(`/trips/${id}/messages`),
  sendMessage: (id, message) => api(`/trips/${id}/messages`, { method: 'POST', body: message }),
  deleteStop: (id, stopId) => api(`/trips/${id}/stops/${stopId}`, { method: 'DELETE' }),
};