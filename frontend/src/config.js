// Backend API base URL.
// Production (Vercel): set VITE_API_BASE=https://<your-render-service>.onrender.com
// Local dev: falls back to the same host on port 8000.
export const API_BASE = (import.meta.env.VITE_API_BASE || `http://${window.location.hostname}:8000`).replace(/\/+$/, '');
