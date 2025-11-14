// Collaborative Drawing Socket.io server
require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// userId -> socket.id
const userSocketMap = {};
// socket.id -> { roomId, userId }
const socketRoomMap = {};
// roomId -> { users: Set<userId> }
const rooms = {};

io.on('connection', (socket) => {
  console.log('[DRAW] New socket connection:', socket.id);

  socket.on('authenticate', ({ userId }, cb) => {
    if (!userId) {
      cb && cb({ error: 'Invalid userId' });
      return;
    }
    socket.userId = userId;
    userSocketMap[userId] = socket.id;
    cb && cb({ success: true });
  });

  socket.on('joinDrawRoom', ({ roomId, user }, cb) => {
    if (!roomId || !user || !user.id) {
      cb && cb({ error: 'Invalid room or user' });
      return;
    }
    socket.join(roomId);
    socketRoomMap[socket.id] = { roomId, userId: user.id };
    rooms[roomId] = rooms[roomId] || { users: new Set() };
    rooms[roomId].users.add(user.id);

    // notify presence
    io.to(roomId).emit('drawRoomUsers', Array.from(rooms[roomId].users));
    cb && cb({ success: true });
  });

  socket.on('drawEvent', (payload) => {
    const { roomId } = payload || {};
    if (!roomId) return;
    // broadcast to others in the room
    socket.to(roomId).emit('drawEvent', payload);
  });

  // Invite a friend to a draw room
  socket.on('inviteToDrawRoom', ({ roomId, targetId, from }) => {
    const targetSocketId = userSocketMap[targetId];
    if (!targetSocketId) return;
    const target = io.sockets.sockets.get(targetSocketId);
    if (!target) return;
    target.emit('drawRoomInvite', { roomId, from });
  });

  socket.on('disconnect', () => {
    const info = socketRoomMap[socket.id];
    if (info) {
      const { roomId, userId } = info;
      if (rooms[roomId]) {
        rooms[roomId].users.delete(userId);
        if (rooms[roomId].users.size === 0) delete rooms[roomId];
        else io.to(roomId).emit('drawRoomUsers', Array.from(rooms[roomId].users));
      }
      delete socketRoomMap[socket.id];
    }
    if (socket.userId) delete userSocketMap[socket.userId];
  });
});

app.get('/health', (_req, res) => res.json({ ok: true }));

const PORT = process.env.DRAW_PORT || 4100;
server.listen(PORT, () => {
  console.log(`[DRAW] server running on port ${PORT}`);
});
