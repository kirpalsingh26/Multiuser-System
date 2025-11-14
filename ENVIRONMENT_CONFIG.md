# Environment Configuration Guide

This document explains how all URLs are managed in the Project IOT application through centralized environment variables.

## 📋 Overview

All backend and frontend URLs are now configured in **one place** using environment variables. This makes deployment and switching between environments (development/production) much easier.

## 🎯 Frontend Configuration

### Location
- Development: `frontend/.env`
- Production: `frontend/.env.production`

### Key Variables

```bash
# Backend Base URL - The single source of truth for your backend
VITE_BACKEND_BASE_URL=http://localhost:3001  # Development
# VITE_BACKEND_BASE_URL=https://your-backend.vercel.app  # Production

# API Endpoints (relative paths appended to BACKEND_BASE_URL)
VITE_API_URL=/api
VITE_FRIENDS_API_URL=/friends-api
VITE_TTT_SOCKET_URL=/socket.io

# External Services
VITE_DICEBEAR_API=https://api.dicebear.com/7.x/avataaars/svg
```

### How It Works

The `frontend/src/config/api.js` file constructs all URLs automatically:

```javascript
const BACKEND_BASE = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:3001';

// These are built automatically:
export const API_BASE = BACKEND_BASE + '/api';
export const FRIENDS_API = BACKEND_BASE + '/friends-api';
export const SOCKET_URL = BACKEND_BASE + '/socket.io';
```

**Result:**
- `API_BASE` → `http://localhost:3001/api`
- `FRIENDS_API` → `http://localhost:3001/friends-api`
- `SOCKET_URL` → `http://localhost:3001/socket.io`

### Usage in Code

All frontend files import from the centralized config:

```javascript
import { API_BASE, FRIENDS_API, SOCKET_URL, DICEBEAR_API } from '../config/api';

// Then use these variables throughout your code
axios.post(`${API_BASE}/register`, data);
const socket = io(SOCKET_URL);
```

## 🔧 Backend Configuration

### Location
`backend/.env`

### Key Variables

```bash
# Database
MongoDB_URI=your-mongodb-connection-string

# Server Configuration
PORT=3001

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:5173  # Development
# FRONTEND_URL=https://your-frontend.vercel.app  # Production

# Additional Service Ports
FRIENDS_API_PORT=3002
SOCKET_PORT=4000
```

### Files Using These Variables

All backend server files now use `process.env.FRONTEND_URL`:

1. **index.js** - Main API server
2. **friends-api.js** - Friends management API
3. **tictactoe-server.js** - Socket.IO game server
4. **drawing-server.js** - Socket.IO drawing server

Example CORS configuration:
```javascript
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true
}));
```

## 🚀 Deployment Guide

### For Vercel (Frontend)

1. Go to your Vercel project settings
2. Navigate to **Environment Variables**
3. Add for **Production**:
   ```
   VITE_BACKEND_BASE_URL=https://your-backend-url.vercel.app
   VITE_API_URL=/api
   VITE_FRIENDS_API_URL=/friends-api
   VITE_TTT_SOCKET_URL=/socket.io
   VITE_DICEBEAR_API=https://api.dicebear.com/7.x/avataaars/svg
   ```

### For Vercel (Backend)

1. Deploy your backend separately
2. Add environment variables:
   ```
   MongoDB_URI=your-mongodb-atlas-connection-string
   PORT=3001
   FRONTEND_URL=https://your-frontend-url.vercel.app
   ```

### Local Development

1. **Frontend** (`frontend/.env`):
   ```bash
   VITE_BACKEND_BASE_URL=http://localhost:3001
   VITE_API_URL=/api
   VITE_FRIENDS_API_URL=/friends-api
   VITE_TTT_SOCKET_URL=/socket.io
   VITE_DICEBEAR_API=https://api.dicebear.com/7.x/avataaars/svg
   ```

2. **Backend** (`backend/.env`):
   ```bash
   MongoDB_URI=your-local-or-atlas-mongodb-uri
   PORT=3001
   FRONTEND_URL=http://localhost:5173
   ```

## ✅ Benefits

1. **Single Source of Truth**: Change `VITE_BACKEND_BASE_URL` once, all endpoints update
2. **Easy Environment Switching**: Just swap `.env` files or update one variable
3. **No Code Changes**: Switch between development and production without touching code
4. **Clear Documentation**: All URLs documented in one place
5. **Type Safety**: All imports come from `config/api.js`

## 📝 Adding New Endpoints

### Frontend

1. Add the path to `.env` and `.env.production`:
   ```bash
   VITE_NEW_API_URL=/new-endpoint
   ```

2. Add to `frontend/src/config/api.js`:
   ```javascript
   const NEW_PATH = import.meta.env.VITE_NEW_API_URL || '/new-endpoint';
   export const NEW_API = BACKEND_BASE + NEW_PATH;
   ```

3. Use in your code:
   ```javascript
   import { NEW_API } from '../config/api';
   axios.get(`${NEW_API}/data`);
   ```

### Backend

1. Add any new URLs to `backend/.env`:
   ```bash
   EXTERNAL_SERVICE_URL=https://api.example.com
   ```

2. Use in your code:
   ```javascript
   const serviceUrl = process.env.EXTERNAL_SERVICE_URL;
   ```

## 🔍 Verification

Run the frontend in development mode and check the console:
```bash
cd frontend
npm run dev
```

You should see:
```
API Configuration: {
  BACKEND_BASE: 'http://localhost:3001',
  API_BASE: 'http://localhost:3001/api',
  FRIENDS_API: 'http://localhost:3001/friends-api',
  SOCKET_URL: 'http://localhost:3001/socket.io',
  DICEBEAR_API: 'https://api.dicebear.com/7.x/avataaars/svg'
}
```

## 📂 File Structure

```
project-root/
├── frontend/
│   ├── .env                    # Development config
│   ├── .env.production         # Production config
│   └── src/
│       └── config/
│           └── api.js          # Centralized URL builder
│
└── backend/
    └── .env                    # Backend config (all environments)
```

## 🛠️ Troubleshooting

### Issue: Frontend can't reach backend
- Check `VITE_BACKEND_BASE_URL` in your `.env` file
- Verify backend is running on the specified URL
- Check browser console for actual URLs being called

### Issue: CORS errors
- Ensure `FRONTEND_URL` in backend `.env` matches your frontend URL exactly
- Include protocol (http:// or https://)
- Check that backend servers are using `process.env.FRONTEND_URL`

### Issue: Changes not reflecting
- Restart dev server after changing `.env` files
- Clear browser cache
- Check that you're editing the correct `.env` file (.env vs .env.production)

---

**Last Updated:** November 2025
**Maintainer:** Project IOT Team
