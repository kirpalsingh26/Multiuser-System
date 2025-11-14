// Simple Socket.io backend for multiplayer Tic Tac Toe
require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
let mongoose = null;
try { mongoose = require('mongoose'); } catch { /* optional */ }
const cors = require('cors');

const app = express();
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));
const server = http.createServer(app);
const io = new Server(server, {
  // Allow larger payloads for image attachments
  maxHttpBufferSize: 5 * 1024 * 1024, // 5 MB
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

const rooms = {};
// map userId -> socket.id
const userSocketMap = {};
// map socket.id -> { roomId, userId }
const socketRoomMap = {};
// Presence tracking: userId -> { socketIds: Set, lastSeen: timestamp }
const onlineUsers = new Map();

// WebRTC call rooms: roomId -> { members: Map<userId, socketId> }
const callRooms = {};

// Drawing rooms storage (separate from game rooms)
const drawingRooms = {};

// ========== CHAT (DM) STORAGE ==========
// In-memory fallback: convId -> { messages: [...], participants: Set<userId> }
const chatConversations = {};

// Optional Mongo persistence
let ChatMessage = null;
if (mongoose) {
  const uri = process.env.MONGODB_URI || null;
  if (uri) {
    mongoose
      .connect(uri, { dbName: process.env.MONGODB_DB || undefined })
      .then(() => console.log('[Chat] Connected to MongoDB'))
      .catch((e) => console.warn('[Chat] MongoDB connection failed:', e.message));
    try {
      const schema = new mongoose.Schema({
        convId: { type: String, index: true },
        from: String,
        to: String,
        text: String,
        attachments: [
          new mongoose.Schema({ name: String, dataUrl: String }, { _id: false })
        ],
        time: { type: Number, index: true }
      }, { timestamps: false });
      schema.index({ convId: 1, time: 1 });
      ChatMessage = mongoose.models.ChatMessage || mongoose.model('ChatMessage', schema);
    } catch (e) {
      console.warn('[Chat] Mongoose model init failed:', e.message);
      ChatMessage = null;
    }
  }
}

function makeConvId(a, b) {
  if (!a || !b) return null;
  const [x, y] = [String(a), String(b)].sort();
  return `dm_${x}_${y}`;
}

// Presence helpers
function updateUserPresence(userId, online = true) {
  if (!userId) return;
  
  if (online) {
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, { socketIds: new Set(), lastSeen: Date.now() });
    }
    const userData = onlineUsers.get(userId);
    userData.lastSeen = Date.now();
    
    // Broadcast to all connected clients that this user is online
    io.emit('user:online', { userId, timestamp: Date.now() });
    console.log(`[Presence] User ${userId} is now ONLINE`);
  } else {
    const userData = onlineUsers.get(userId);
    if (userData) {
      userData.lastSeen = Date.now();
      // Only mark offline if no sockets remain
      if (userData.socketIds.size === 0) {
        onlineUsers.delete(userId);
        io.emit('user:offline', { userId, timestamp: Date.now() });
        console.log(`[Presence] User ${userId} is now OFFLINE`);
      }
    }
  }
}

function addSocketForUser(userId, socketId) {
  if (!userId || !socketId) return;
  
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, { socketIds: new Set(), lastSeen: Date.now() });
  }
  
  const userData = onlineUsers.get(userId);
  const wasOffline = userData.socketIds.size === 0;
  userData.socketIds.add(socketId);
  userData.lastSeen = Date.now();
  
  // Broadcast online status only if this is the first socket
  if (wasOffline) {
    io.emit('user:online', { userId, timestamp: Date.now() });
    console.log(`[Presence] User ${userId} is now ONLINE`);
  }
}

function removeSocketForUser(userId, socketId) {
  if (!userId || !socketId) return;
  
  const userData = onlineUsers.get(userId);
  if (!userData) return;
  
  userData.socketIds.delete(socketId);
  userData.lastSeen = Date.now();
  
  // Only mark offline if no more sockets remain for this user
  if (userData.socketIds.size === 0) {
    // Wait a moment before marking offline (handles reconnects)
    setTimeout(() => {
      const currentData = onlineUsers.get(userId);
      if (currentData && currentData.socketIds.size === 0) {
        onlineUsers.delete(userId);
        io.emit('user:offline', { userId, timestamp: Date.now() });
        console.log(`[Presence] User ${userId} is now OFFLINE`);
      }
    }, 2000); // 2 second grace period for reconnects
  }
}

io.on('connection', (socket) => {
  console.log('[TTT] New socket connection:', socket.id);

  // Handle authentication
  socket.on('authenticate', ({ token, userId }, callback) => {
    console.log('[TTT] authenticate received for userId:', userId);
    if (userId) {
      socket.userId = userId;
      userSocketMap[userId] = socket.id;
      
      // Track presence
      addSocketForUser(userId, socket.id);
      
      // Send current online users to this socket
      const onlineUserIds = Array.from(onlineUsers.keys());
      socket.emit('presence:sync', { onlineUsers: onlineUserIds });
      
      if (callback) callback({ success: true });
    } else {
      if (callback) callback({ error: 'Invalid userId' });
    }
  });

  socket.on('joinRoom', ({ roomId, user }, callback) => {
    console.log('[TTT] joinRoom received from socket', socket.id, 'roomId=', roomId, 'user=', user && user.id);
    
    // Validate inputs
    if (!roomId || !user || !user.id) {
      if (callback) callback({ error: 'Invalid room ID or user' });
      return;
    }

    // Store mapping
    socket.userId = user.id;
    userSocketMap[user.id] = socket.id;
    socketRoomMap[socket.id] = { roomId, userId: user.id };

    socket.join(roomId);
    
    // Initialize room if it doesn't exist
    if (!rooms[roomId]) {
      rooms[roomId] = {
        players: [],
        board: Array(9).fill(null),
        turn: 'X',
        scores: { X: 0, O: 0 },
        finished: false
      };
    }

    const room = rooms[roomId];
    
    // Add player if not already in room (max 2 players)
    if (!room.players.some(p => p.id === user.id)) {
      if (room.players.length >= 2) {
        if (callback) callback({ error: 'Room is full' });
        return;
      }
      const symbol = room.players.length === 0 ? 'X' : 'O';
      room.players.push({ 
        id: user.id, 
        name: user.name, 
        symbol,
        avatar: user.avatar || user.profilePicture,
        gender: user.gender
      });
    }

    console.log('[TTT] emitting roomUpdate for', roomId, 'players=', room.players.map(p => p.id));
    io.to(roomId).emit('roomUpdate', room);
    
    if (callback) callback({ success: true, room });
  });

  socket.on('makeMove', ({ roomId, index, symbol }, callback) => {
    console.log('[TTT] makeMove received:', { roomId, index, symbol, socketId: socket.id });
    
    const room = rooms[roomId];
    if (!room) {
      if (callback) callback({ error: 'Room not found' });
      return;
    }
    
    if (room.finished) {
      if (callback) callback({ error: 'Game is finished' });
      return;
    }
    
    if (room.board[index]) {
      if (callback) callback({ error: 'Cell already occupied' });
      return;
    }

    // Verify it's the player's turn
    if (symbol !== room.turn) {
      if (callback) callback({ error: 'Not your turn' });
      return;
    }

    // Make the move
    room.board[index] = symbol;
    room.turn = room.turn === 'X' ? 'O' : 'X';
    
    // Check for winner
    const winner = checkWinner(room.board);
    if (winner) {
      room.scores[winner]++;
      room.finished = true;
      io.to(roomId).emit('gameEnd', { winner, board: room.board, scores: room.scores });
      if (callback) callback({ success: true, winner });
    } else if (room.board.every(cell => cell)) {
      // Draw
      room.finished = true;
      io.to(roomId).emit('gameEnd', { winner: null, board: room.board, scores: room.scores });
      if (callback) callback({ success: true, draw: true });
    } else {
      io.to(roomId).emit('roomUpdate', room);
      if (callback) callback({ success: true });
    }
  });

  // Handle cursor position sharing
  socket.on('cursorMove', ({ roomId, x, y, userId, name }) => {
    // Broadcast to all other players in the room
    socket.to(roomId).emit('opponentCursor', { x, y, userId, name });
  });

  socket.on('restartGame', ({ roomId }, callback) => {
    const room = rooms[roomId];
    if (!room) {
      if (callback) callback({ error: 'Room not found' });
      return;
    }
    
    room.board = Array(9).fill(null);
    room.turn = 'X';
    room.finished = false;
    io.to(roomId).emit('roomUpdate', room);
    if (callback) callback({ success: true });
  });

  // exitGame can be used to leave or to kick a target player when room finished
  socket.on('exitGame', ({ roomId, userId, targetId }) => {
    if (!rooms[roomId]) {
      socket.leave(roomId);
      return;
    }

    // If targetId provided and room is finished, remove the target (kick)
    if (targetId && rooms[roomId].finished) {
      rooms[roomId].players = rooms[roomId].players.filter(p => p.id !== targetId);
      // notify kicked socket if connected
      const targetSocketId = userSocketMap[targetId];
      if (targetSocketId) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket) {
          targetSocket.leave(roomId);
          targetSocket.emit('kicked', { roomId, reason: 'You were removed from the room.' });
        }
      }
      // if no players left remove room
      if (rooms[roomId].players.length === 0) {
        delete rooms[roomId];
      } else {
        rooms[roomId].board = Array(9).fill(null);
        rooms[roomId].turn = 'X';
        rooms[roomId].finished = false;
        io.to(roomId).emit('roomUpdate', rooms[roomId]);
      }
      return;
    }

    // default: player leaving voluntarily
    if (userId) {
      rooms[roomId].players = rooms[roomId].players.filter(p => p.id !== userId);
      if (rooms[roomId].players.length === 0) {
        delete rooms[roomId];
      } else {
        rooms[roomId].board = Array(9).fill(null);
        rooms[roomId].turn = 'X';
        rooms[roomId].finished = false;
        io.to(roomId).emit('roomUpdate', rooms[roomId]);
      }
    }
    socket.leave(roomId);
  });

  // allow sending a room invite to another user
  socket.on('inviteToRoom', ({ roomId, targetId, from }) => {
    console.log('[TTT] inviteToRoom:', { roomId, targetId, from: from.name });
    const targetSocketId = userSocketMap[targetId];
    if (targetSocketId) {
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        console.log('[TTT] Sending invite to socket:', targetSocketId);
        targetSocket.emit('roomInvite', { roomId, from });
      } else {
        console.log('[TTT] Target socket not found:', targetSocketId);
      }
    } else {
      console.log('[TTT] Target user not connected:', targetId);
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('[TTT] Socket disconnected:', socket.id);
    
    // Remove from presence tracking
    if (socket.userId) {
      removeSocketForUser(socket.userId, socket.id);
    }
    
    const socketInfo = socketRoomMap[socket.id];
    if (socketInfo) {
      const { roomId, userId } = socketInfo;
      const room = rooms[roomId];
      
      if (room) {
        // Remove player from room
        room.players = room.players.filter(p => p.id !== userId);
        
        if (room.players.length === 0) {
          // Delete empty room
          delete rooms[roomId];
          console.log('[TTT] Room deleted:', roomId);
        } else {
          // Reset game if one player left
          room.board = Array(9).fill(null);
          room.turn = 'X';
          room.finished = false;
          io.to(roomId).emit('roomUpdate', room);
          io.to(roomId).emit('playerDisconnected', { userId, message: 'Opponent disconnected' });
        }
      }
      
      delete socketRoomMap[socket.id];
    }
    
    if (socket.userId) {
      delete userSocketMap[socket.userId];
    }
  });

  // ========== DRAWING ROOM HANDLERS ==========
  
  socket.on('joinDrawingRoom', ({ roomId, user }, callback) => {
    console.log('[Drawing] joinDrawingRoom:', roomId, 'user:', user?.id);
    
    if (!roomId || !user || !user.id) {
      if (callback) callback({ error: 'Invalid room ID or user' });
      return;
    }

    socket.userId = user.id;
    socket.join(roomId);
    
    // Initialize drawing room if it doesn't exist
    if (!drawingRooms[roomId]) {
      drawingRooms[roomId] = {
        players: [],
        createdAt: Date.now()
      };
    }

    const room = drawingRooms[roomId];
    
    // Add player if not already in room (unlimited players)
    if (!room.players.some(p => p.id === user.id)) {
      room.players.push({
        id: user.id,
        name: user.name,
        avatar: user.avatar || user.profilePicture,
        gender: user.gender,
        socketId: socket.id
      });
    }

    console.log('[Drawing] Room', roomId, 'now has', room.players.length, 'players');
    io.to(roomId).emit('drawingRoomUpdate', room);
    
    if (callback) callback({ success: true, room });
  });

  socket.on('drawing', (data) => {
    // Broadcast drawing data to all other players in the room
    socket.to(data.roomId).emit('drawing', data);
  });

  // Send a realtime invite for drawing rooms (parallel to inviteToRoom)
  socket.on('inviteToDrawingRoom', ({ roomId, targetId, from }) => {
    try {
      console.log('[Drawing] inviteToDrawingRoom:', { roomId, targetId, from: from && from.name });
      if (!targetId || !roomId || !from) return;
      const targetSocketId = userSocketMap[targetId];
      if (targetSocketId) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket) {
          targetSocket.emit('drawingRoomInvite', { roomId, from });
        } else {
          console.log('[Drawing] Target socket not found for user:', targetId);
        }
      } else {
        console.log('[Drawing] Target user not connected:', targetId);
      }
    } catch (e) {
      console.warn('[Drawing] inviteToDrawingRoom error:', e.message);
    }
  });

  socket.on('cursorMove', (data) => {
    // Broadcast cursor position to all other players in the room
    socket.to(data.roomId).emit('cursorMove', data);
  });

  socket.on('clearCanvas', (data) => {
    // Broadcast canvas clear to all other players in the room
    socket.to(data.roomId).emit('canvasClear', data);
  });

  // ========== CHAT (DM) HANDLERS ==========
  // Join a DM conversation room by convId or by target user
  socket.on('joinChat', ({ convId, targetId }, callback) => {
    try {
      const userId = socket.userId;
      if (!userId) return callback && callback({ error: 'Unauthenticated' });
      const id = convId || makeConvId(userId, targetId);
      if (!id) return callback && callback({ error: 'Invalid conversation' });
      socket.join(id);
      if (!chatConversations[id]) {
        chatConversations[id] = { messages: [], participants: new Set([userId]) };
      } else {
        chatConversations[id].participants.add(userId);
      }
      callback && callback({ success: true, convId: id });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // Send a chat message to a DM conversation
  socket.on('sendChatMessage', ({ convId, to, text, attachments }, callback) => {
    try {
      const from = socket.userId;
      if (!from) return callback && callback({ error: 'Unauthenticated' });
      const id = convId || makeConvId(from, to);
      if (!id) return callback && callback({ error: 'Invalid conversation' });
      const time = Date.now();
      const message = { id: `${id}_${time}`, from, to, text: String(text || ''), attachments: attachments || [], time };
      if (!chatConversations[id]) chatConversations[id] = { messages: [], participants: new Set([from]) };
      chatConversations[id].messages.push(message);
      // Persist to Mongo if available
      if (ChatMessage) {
        ChatMessage.create({ convId: id, from, to, text: message.text, attachments: message.attachments, time }).catch(() => {});
      }
      io.to(id).emit('chatMessage', { convId: id, message });
      callback && callback({ success: true, convId: id, message });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // Fetch chat history
  socket.on('fetchChatHistory', ({ convId, targetId, limit = 50 }, callback) => {
    try {
      const userId = socket.userId;
      if (!userId) return callback && callback({ error: 'Unauthenticated' });
      const id = convId || makeConvId(userId, targetId);
      if (!id) return callback && callback({ error: 'Invalid conversation' });
      const fetchLimit = Math.max(1, Math.min(500, limit));
      const finish = (msgs) => callback && callback({ success: true, convId: id, messages: msgs });
      if (ChatMessage) {
        ChatMessage
          .find({ convId: id })
          .sort({ time: 1 })
          .limit(fetchLimit)
          .lean()
          .then((rows) => finish(rows.map(r => ({
            id: `${r.convId}_${r.time}`,
            from: r.from,
            to: r.to,
            text: r.text,
            attachments: r.attachments || [],
            time: r.time
          }))))
          .catch(() => {
            const all = chatConversations[id]?.messages || [];
            finish(all.slice(-fetchLimit));
          });
      } else {
        const all = chatConversations[id]?.messages || [];
        finish(all.slice(-fetchLimit));
      }
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // Typing indicator
  socket.on('typing', ({ convId, targetId, isTyping }) => {
    const userId = socket.userId;
    const id = convId || makeConvId(userId, targetId);
    if (!id) return;
    socket.to(id).emit('typing', { convId: id, from: userId, isTyping: !!isTyping });
  });

  socket.on('leaveDrawingRoom', ({ roomId, userId }) => {
    console.log('[Drawing] leaveDrawingRoom:', roomId, 'user:', userId);
    
    if (!roomId || !drawingRooms[roomId]) return;
    
    const room = drawingRooms[roomId];
    room.players = room.players.filter(p => p.id !== userId);
    
    socket.leave(roomId);
    
    // Notify others
    socket.to(roomId).emit('playerLeft', {
      userId,
      message: `${room.players.find(p => p.id === userId)?.name || 'A player'} left the room`
    });
    
    io.to(roomId).emit('drawingRoomUpdate', room);
    
    // Clean up empty rooms
    if (room.players.length === 0) {
      console.log('[Drawing] Deleting empty room:', roomId);
      delete drawingRooms[roomId];
    }
  });

  // ========== WEBRTC SIGNALING FOR VIDEO CALLS ==========
  // Join a call room
  socket.on('call:join', ({ roomId }, callback) => {
    try {
      if (!socket.userId) {
        callback && callback({ error: 'Not authenticated' });
        return;
      }
      if (!roomId) {
        callback && callback({ error: 'roomId required' });
        return;
      }
      const rid = String(roomId);
      if (!callRooms[rid]) callRooms[rid] = { members: new Map() };
      const room = callRooms[rid];
      // Join socket.io room for easier broadcasting
      socket.join(`call:${rid}`);
      room.members.set(String(socket.userId), socket.id);

      // Notify existing participants that a new user joined
      socket.to(`call:${rid}`).emit('call:user-joined', { userId: String(socket.userId) });

      // Send the list of other participants to the new user
      const others = Array.from(room.members.keys()).filter((id) => id !== String(socket.userId));
      callback && callback({ success: true, participants: others });
    } catch (e) {
      console.warn('[Call] join error', e);
      callback && callback({ error: e.message });
    }
  });

  // Leave a call room
  socket.on('call:leave', ({ roomId }, callback) => {
    try {
      const rid = String(roomId);
      if (callRooms[rid]) {
        callRooms[rid].members.delete(String(socket.userId));
        socket.leave(`call:${rid}`);
        socket.to(`call:${rid}`).emit('call:user-left', { userId: String(socket.userId) });
        if (callRooms[rid].members.size === 0) delete callRooms[rid];
      }
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // Signaling: forward WebRTC SDP offer to a target in the same room
  socket.on('rtc:offer', ({ roomId, targetUserId, sdp }, callback) => {
    try {
      const rid = String(roomId);
      const room = callRooms[rid];
      if (!room) return callback && callback({ error: 'Room not found' });
      const targetSocketId = room.members.get(String(targetUserId));
      if (!targetSocketId) return callback && callback({ error: 'Target not in room' });
      io.to(targetSocketId).emit('rtc:offer', { fromUserId: String(socket.userId), sdp });
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // Signaling: forward WebRTC SDP answer
  socket.on('rtc:answer', ({ roomId, targetUserId, sdp }, callback) => {
    try {
      const rid = String(roomId);
      const room = callRooms[rid];
      if (!room) return callback && callback({ error: 'Room not found' });
      const targetSocketId = room.members.get(String(targetUserId));
      if (!targetSocketId) return callback && callback({ error: 'Target not in room' });
      io.to(targetSocketId).emit('rtc:answer', { fromUserId: String(socket.userId), sdp });
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // Signaling: forward ICE candidate
  socket.on('rtc:ice', ({ roomId, targetUserId, candidate }, callback) => {
    try {
      const rid = String(roomId);
      const room = callRooms[rid];
      if (!room) return callback && callback({ error: 'Room not found' });
      const targetSocketId = room.members.get(String(targetUserId));
      if (!targetSocketId) return callback && callback({ error: 'Target not in room' });
      io.to(targetSocketId).emit('rtc:ice', { fromUserId: String(socket.userId), candidate });
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // ---- Video Call: User meta (name) broadcast ----
  socket.on('call:user-meta', ({ roomId, userId, name }, callback) => {
    try {
      const rid = String(roomId);
      if (!callRooms[rid]) return callback && callback({ error: 'Room not found' });
      const uid = String(userId || socket.userId);
      // Broadcast to everyone else in the room
      socket.to(`call:${rid}`).emit('call:user-meta', { userId: uid, name: String(name || '') });
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // ---- Video Call: Media state (mic/video) broadcast ----
  socket.on('call:media-state', ({ roomId, userId, micOn, videoOn }, callback) => {
    try {
      const rid = String(roomId);
      if (!callRooms[rid]) return callback && callback({ error: 'Room not found' });
      const uid = String(userId || socket.userId);
      socket.to(`call:${rid}`).emit('call:media-state', { userId: uid, micOn: !!micOn, videoOn: !!videoOn });
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });

  // ---- Video Call: Emoji reaction broadcast ----
  socket.on('call:reaction', ({ roomId, userId, emoji }, callback) => {
    try {
      const rid = String(roomId);
      if (!callRooms[rid]) return callback && callback({ error: 'Room not found' });
      if (!emoji || typeof emoji !== 'string') return callback && callback({ error: 'Invalid emoji' });
      const uid = String(userId || socket.userId);
      socket.to(`call:${rid}`).emit('call:reaction', { userId: uid, emoji });
      callback && callback({ success: true });
    } catch (e) {
      callback && callback({ error: e.message });
    }
  });
});

function checkWinner(board) {
  const lines = [
    [0,1,2],[3,4,5],[6,7,8],
    [0,3,6],[1,4,7],[2,5,8],
    [0,4,8],[2,4,6]
  ];
  for (const [a,b,c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log('TicTacToe server running on port', PORT));
