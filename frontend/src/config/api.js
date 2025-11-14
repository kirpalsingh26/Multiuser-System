/**
 * Centralized API Configuration
 * 
 * This file constructs all backend URLs used across the application.
 * URLs are built from environment variables defined in .env and .env.production.
 * 
 * IMPORTANT: All URLs now use VITE_BACKEND_BASE_URL as the base.
 * Set VITE_BACKEND_BASE_URL in your .env files:
 * - Development (.env): http://localhost:3001
 * - Production (.env.production): https://your-backend-url.vercel.app
 * 
 * This single variable controls all backend endpoints, making deployment easier.
 */

// Get the backend base URL from environment
const BACKEND_BASE = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:3001';
const FRIENDS_API_BASE = import.meta.env.VITE_FRIENDS_API_BASE_URL || 'http://localhost:3002';

// API endpoints (relative paths that will be appended to BACKEND_BASE)
const API_PATH = import.meta.env.VITE_API_URL || '/api';
const SOCKET_PATH = import.meta.env.VITE_TTT_SOCKET_URL || '/socket.io';

// Construct full URLs by combining base with paths
export const API_BASE = BACKEND_BASE + API_PATH;
export const FRIENDS_API = FRIENDS_API_BASE + API_PATH;
export const SOCKET_URL = BACKEND_BASE + SOCKET_PATH;

// Auth endpoints (directly on backend base, not under /api)
export const AUTH_BASE = BACKEND_BASE;

// Backend base for static files (uploads, etc.)
export const BACKEND_BASE_URL = BACKEND_BASE;

// External APIs
export const DICEBEAR_API = import.meta.env.VITE_DICEBEAR_API || 'https://api.dicebear.com/7.x/avataaars/svg';

// Log configuration in development
if (import.meta.env.DEV) {
  console.log('API Configuration:', {
    BACKEND_BASE,
    API_BASE,
    FRIENDS_API,
    SOCKET_URL,
    DICEBEAR_API
  });
}
