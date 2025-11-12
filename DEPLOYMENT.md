# Project IOT Deployment Guide

This guide shows how to deploy the frontend (Vite React app) and backend (multi-service Node servers: Main API, Friends API, Socket.IO) to your domain: `http://iotproject.kirpal.in/`.

## 1. Repository Structure
```
frontend/        # Vite React app (built to frontend/dist)
backend/         # Node services (server.js launches all child servers)
  server.js      # Orchestrator (starts: main api, friends api, socket server)
  models/        # Mongoose models (User, etc.)
  tictactoe-server.js # Socket.IO real-time server
  friends-api.js # Friend/user endpoints
DEPLOYMENT.md    # This file
```

## 2. Environment Variables
Create a `.env` file in `backend/` with:
```
MongoDB_URI=mongodb+srv://YOUR_USER:YOUR_PASS@cluster0.afmkeah.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=yourDatabaseName
PORT_MAIN=3001
PORT_FRIENDS=3002
PORT_SOCKET=4000
NODE_ENV=production
```
If using different names keep consistency: backend code reads `MongoDB_URI`.

## 3. Build Frontend
On the server (or locally then upload):
```bash
cd frontend
npm ci            # installs exact locked versions
npm run build     # creates dist/ folder
```
The production assets will be in `frontend/dist`.

## 4. Serving Frontend
Option A (Recommended): Use Nginx to serve static files and reverse proxy APIs.

Example Nginx config snippet (`/etc/nginx/sites-available/iotproject`):
```
server {
    server_name iotproject.kirpal.in;
    root /var/www/iotproject/frontend/dist;
    index index.html;

    # Serve static files
    location /assets/ { try_files $uri =404; }
    location / { try_files $uri /index.html; }

    # Proxy APIs
    location /api/ {
        proxy_pass http://127.0.0.1:3001; # main API
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
    location /friends-api/ {
        rewrite ^/friends-api/(.*)$ /$1 break;
        proxy_pass http://127.0.0.1:3002;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
    # Socket.IO (websocket + fallback)
    location /socket.io/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }
    # Optional: gzip
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
```
Enable site:
```bash
sudo ln -s /etc/nginx/sites-available/iotproject /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

Option B: Simple Node static server. Add file `frontend/serve.js`:
```js
import express from 'express';
import compression from 'compression';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(compression());
const dist = path.join(__dirname, 'dist');
app.use(express.static(dist));
app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html')));
const PORT = process.env.FRONTEND_PORT || 5173;
app.listen(PORT, () => console.log('Frontend served on', PORT));
```
Install deps:
```bash
npm i express compression
node serve.js
```
Use a reverse proxy (Nginx) in front for TLS & domain.

## 5. Start Backend Services
Backend already has `server.js` orchestrator. On server:
```bash
cd backend
npm ci
node server.js  # or: npm start if package.json configured
```
This will start: Main API (3001), Friends API (3002), Socket.IO (4000).

### Using PM2 (Recommended)
Install PM2 globally (once):
```bash
npm i -g pm2
```
Start processes:
```bash
cd backend
pm2 start server.js --name iot-backend
```
Persist:
```bash
pm2 save
pm2 startup # follow instructions
```
Check logs:
```bash
pm2 logs iot-backend
```

## 6. Socket Environment (Frontend)
In `frontend/.env.production` set endpoints if different:
```
VITE_API_URL=/api
VITE_FRIENDS_API_URL=/friends-api
VITE_TTT_SOCKET_URL=/socket.io
```
Because we reverse proxy to same origin; avoids CORS complexity.
Rebuild after editing environment file.

## 7. Security / Hardening Checklist
- Use HTTPS (Let’s Encrypt + certbot).
- Rate-limit sensitive endpoints (login) with Nginx `limit_req` or Express middleware.
- Ensure MongoDB credentials not committed; keep `.env` out of repo.
- Configure CORS to restrict origins if not using same-origin (currently `*`).
- Add fail2ban for SSH.

## 8. Zero-Downtime Updates
```bash
git pull
cd frontend && npm ci && npm run build
cd ../backend && npm ci
pm2 restart iot-backend
sudo systemctl reload nginx
```

## 9. Troubleshooting
| Symptom | Cause | Fix |
|---------|-------|-----|
| 404 on /api | Nginx proxy path mismatch | Confirm location /api block points to 3001 |
| WebSockets fail | Upgrade headers missing | Ensure /socket.io location config present |
| Static JS 404 | Dist not uploaded | Re-run build & rsync to server root dir |
| CORS errors | Mixed origins without proxy | Use relative paths & proxy all services |
| Presence dots not updating | Socket blocked by firewall | Open port 4000 or proxy via same domain |

## 10. Optional Docker Setup
Create `Dockerfile.frontend` and `Dockerfile.backend` if containerization desired. (Not included yet.)

## 11. Fast Deploy Summary
```bash
# Frontend
cd frontend
npm ci
npm run build
# Upload dist/ to /var/www/iotproject/frontend/dist

# Backend
cd backend
npm ci
pm2 start server.js --name iot-backend

# Nginx + TLS
sudo nginx -t && sudo systemctl reload nginx
certbot --nginx -d iotproject.kirpal.in
```

## 12. Next Improvements
- Add health check endpoint.
- Implement dynamic chunk splitting in Vite for smaller JS payload.
- Add monitoring (PM2 monit or integrate with a service).
- Dockerize for reproducible deploys.

---
Deployment complete guidance. Reach out if you want automated Docker + CI next.
