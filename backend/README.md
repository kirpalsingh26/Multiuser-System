# Backend Services

This backend runs **three services in one command**:

1. **Main API** (port 3001) - User authentication, registration, profile management, file uploads
2. **Friends API** (port 3002) - Friend requests, friend list management, user search
3. **Socket.IO Server** (port 4000) - Real-time TicTacToe, Drawing rooms, and Direct Message chat

## Quick Start

```zsh
cd backend
npm start
```

This starts all three services at once using `server.js`.

## Development Mode (with auto-reload)

```zsh
npm run dev
```

## Individual Services (optional)

If you need to run services separately:

```zsh
npm run start:main      # Main API only (port 3001)
npm run start:friends   # Friends API only (port 3002)
npm run start:socket    # Socket.IO only (port 4000)
```

## Environment Variables

Create a `.env` file in the `backend` folder:

```env
# Main MongoDB for user auth and profiles
MongoDB_URI=mongodb://localhost:27017/project-iot

# Optional: MongoDB for chat persistence (Socket.IO server)
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=chat

# Frontend URL for CORS
FRONTEND_URL=http://localhost:5173

# Ports (optional, defaults shown)
PORT=3001
```

### MongoDB Setup

- The Main API and Friends API need MongoDB running.
- If you don't have MongoDB installed locally:
  - **macOS (Homebrew)**: `brew install mongodb-community && brew services start mongodb-community`
  - **Docker**: `docker run -d -p 27017:27017 --name mongo mongo:latest`
- Chat persistence is optional; without `MONGODB_URI`, messages are stored in memory.

## API Endpoints

### Main API (3001)
- `POST /register` - Create new user
- `POST /login` - User login
- `POST /users/:id/profile-picture` - Upload profile picture
- `POST /api/friends/*` - Friend management routes

### Friends API (3002)
- `POST /api/users` - Create test user
- `GET /api/users/search?q=name` - Search users
- `GET /api/friends/friends` - Get current user's friends
- `GET /api/friends/requests` - Get pending friend requests
- `POST /api/friends/request` - Send friend request
- `POST /api/friends/respond/:senderId` - Accept/reject friend request

### Socket.IO (4000)
Real-time events:
- TicTacToe: `joinRoom`, `makeMove`, `restartGame`, `inviteToRoom`
- Drawing: `joinDrawingRoom`, `drawing`, `cursorMove`, `clearCanvas`, `inviteToDrawingRoom`
- Chat: `joinChat`, `sendChatMessage`, `fetchChatHistory`, `typing`

## Stopping All Services

Press `Ctrl+C` in the terminal where you ran `npm start`.

## Health Check

Once started, verify all services:

```zsh
# Main API
curl http://localhost:3001

# Friends API
curl http://localhost:3002/api/users/search?q=test

# Socket.IO (should respond with WebSocket upgrade)
curl http://localhost:4000
```

## Notes

- The Socket.IO server allows up to 5MB payloads for image attachments.
- Frontend compresses images before sending to stay under this limit.
- If MongoDB is not running, the Friends API will return 503 errors but won't crash.
- Main API and Socket.IO will start successfully even without the optional chat MongoDB.

