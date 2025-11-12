/**
 * Centralized API Configuration
 * 
 * This file contains all backend URLs used across the application.
 * Change these values to switch between local development and production servers.
 * 
 * Environment variables (defined in .env file) will override these defaults.
 */

// Main API server (authentication, user profiles)
export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// Friends API server (friends management, social features)
export const FRIENDS_API = import.meta.env.VITE_FRIENDS_API_URL || 'http://localhost:3002';

// Socket.IO server (real-time features: chat, games, drawing, video calls)
export const SOCKET_URL = import.meta.env.VITE_TTT_SOCKET_URL || 'http://localhost:4000';

// External APIs
export const DICEBEAR_API = 'https://api.dicebear.com/7.x/avataaars/svg';

/**
 * Usage Examples:
 * 
 * For production, update your .env file:
 * VITE_API_URL=https://your-api.example.com
 * VITE_FRIENDS_API_URL=https://your-friends-api.example.com
 * VITE_TTT_SOCKET_URL=https://your-socket.example.com
 * 
 * Or update the defaults above directly:
 * export const API_BASE = 'https://your-api.example.com';
 * export const FRIENDS_API = 'https://your-friends-api.example.com';
 * export const SOCKET_URL = 'https://your-socket.example.com';
 */
