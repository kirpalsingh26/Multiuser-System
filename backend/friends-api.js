require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');

// Use the same MongoDB URI from .env that the main API uses
const MONGO_URL = process.env.MongoDB_URI || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/project-iot';

// Import the shared User model from main API
const User = require('./models/user');

// Friend Request schema (only needed for this API)
const friendRequestSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending','accepted','rejected'], default: 'pending' },
}, { timestamps: true });

const FriendRequest = mongoose.models.FriendRequest || mongoose.model('FriendRequest', friendRequestSchema);

async function start() {
  let dbConnected = false;
  try {
    await mongoose.connect(MONGO_URL, { serverSelectionTimeoutMS: 2000 });
    dbConnected = true;
    console.log('[API] Connected to MongoDB', MONGO_URL);
  } catch (err) {
    console.warn('[API] MongoDB connection failed:', err?.message || err);
    console.warn('[API] Friends API will start, but endpoints will return 503 until MongoDB is available.');
  }

  const app = express();
  app.use(cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true
  }));
  app.use(bodyParser.json());

  // Helper: get current user from Authorization header "Bearer <userId>"
  async function getCurrentUser(req) {
    // Prefer explicit x-user-id header (this is the user's _id from MongoDB)
    const headerUserId = req.headers['x-user-id'];
    if (headerUserId) {
      const u = await User.findById(headerUserId);
      if (u) return u;
    }
    const auth = req.headers.authorization || '';
    const parts = auth.split(' ');
    if (parts.length === 2 && parts[0] === 'Bearer') {
      const token = parts[1];
      // Try to find by _id first, then by username if needed
      let u = await User.findById(token);
      if (u) return u;
      u = await User.findOne({ username: token });
      if (u) return u;
    }
    return null;
  }

  // Create a test user (useful to seed users during development)
  app.post('/api/users', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const { username, email, password } = req.body;
      if (!username || !email) return res.status(400).json({ error: 'username and email required' });
      const exists = await User.findOne({ $or: [{ username }, { email }] });
      if (exists) return res.status(200).json({ user: exists });
      const u = new User({ username, email, password: password || 'password', gender: 'male' });
      await u.save();
      res.json({ user: u });
    } catch (err) {
      console.error('[API] create user error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Search users by name (primary) or by username
  app.get('/api/users/search', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const q = (req.query.q || req.query.name || req.query.username || '').trim();
      if (!q) return res.json({ users: [] });

      // Search by username or email (partial, case-insensitive)
      let users = await User.find({ 
        $or: [
          { username: { $regex: q, $options: 'i' } },
          { email: { $regex: q, $options: 'i' } }
        ]
      }).select('-password').limit(20);

      res.json({ users });
    } catch (err) {
      console.error('[API] search error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Get incoming friend requests for current user
  app.get('/api/friends/requests', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const me = await getCurrentUser(req);
      if (!me) return res.status(401).json({ error: 'Unauthorized (provide Bearer <yourUserId> token)' });
      const requests = await FriendRequest.find({ receiver: me._id, status: 'pending' }).populate('sender');
      res.json(requests);
    } catch (err) {
      console.error('[API] friend requests error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Get friends list for current user
  app.get('/api/friends/friends', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const me = await getCurrentUser(req);
      if (!me) return res.status(401).json({ error: 'Unauthorized (provide Bearer <yourUserId> token)' });
      const populated = await User.findById(me._id).populate('friends', '-password');
      const friendsList = (populated.friends || []).map(f => ({
        userId: f._id.toString(),
        _id: f._id,
        username: f.username,
        email: f.email,
        name: f.username, // Use username as name for chat display
        profilePicture: f.profilePicture,
        gender: f.gender,
        status: f.status,
        lastSeen: f.lastSeen
      }));
      res.json(friendsList);
    } catch (err) {
      console.error('[API] friends list error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Remove friend relationship (both ways) by _id of friend
  app.delete('/api/friends/:friendId', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const me = await getCurrentUser(req);
      if (!me) return res.status(401).json({ error: 'Unauthorized' });
      const friendId = req.params.friendId;
      const friend = await User.findById(friendId);
      if (!friend) return res.status(404).json({ error: 'Friend not found' });
      me.friends = (me.friends || []).filter(f => f.toString() !== friend._id.toString());
      friend.friends = (friend.friends || []).filter(f => f.toString() !== me._id.toString());
      await me.save();
      await friend.save();
      res.json({ message: 'Friend removed' });
    } catch (err) {
      console.error('[API] delete friend error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Send friend request to :targetId (target is MongoDB _id)
  app.post('/api/friends/request', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const me = await getCurrentUser(req);
      if (!me) return res.status(401).json({ error: 'Unauthorized (provide Bearer <yourUserId> token)' });
      const targetId = req.body.targetId || req.body.receiverId;
      if (!targetId) return res.status(400).json({ error: 'targetId required' });
      const target = await User.findById(targetId);
      if (!target) return res.status(404).json({ error: 'User not found' });
      // Prevent duplicate
      const exists = await FriendRequest.findOne({ sender: me._id, receiver: target._id, status: 'pending' });
      if (exists) return res.status(200).json({ message: 'Request already sent' });
      // If already friends
      if (me.friends && me.friends.some(f => f.toString() === target._id.toString())) {
        return res.status(200).json({ message: 'Already friends' });
      }
      const fr = new FriendRequest({ sender: me._id, receiver: target._id });
      await fr.save();
      res.json({ message: 'Friend request sent' });
    } catch (err) {
      console.error('[API] send request error', err);
      res.status(500).json({ error: err.message });
    }
  });

  // Respond to a friend request from :senderId (MongoDB _id)
  app.post('/api/friends/respond/:senderId', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const me = await getCurrentUser(req);
      if (!me) return res.status(401).json({ error: 'Unauthorized (provide Bearer <yourUserId> token)' });
      const action = req.body.action;
      const senderId = req.params.senderId;
      const sender = await User.findById(senderId);
      if (!sender) return res.status(404).json({ error: 'Sender not found' });
      const reqDoc = await FriendRequest.findOne({ sender: sender._id, receiver: me._id, status: 'pending' });
      if (!reqDoc) return res.status(404).json({ error: 'Friend request not found' });
      if (action === 'accept') {
        reqDoc.status = 'accepted';
        await reqDoc.save();
        // add to each other's friends list
        if (!me.friends) me.friends = [];
        if (!sender.friends) sender.friends = [];
        if (!me.friends.some(f => f.toString() === sender._id.toString())) me.friends.push(sender._id);
        if (!sender.friends.some(f => f.toString() === me._id.toString())) sender.friends.push(me._id);
        await me.save();
        await sender.save();
        return res.json({ message: 'Friend request accepted', user: sender });
      } else {
        reqDoc.status = 'rejected';
        await reqDoc.save();
        return res.json({ message: 'Friend request rejected' });
      }
    } catch (err) {
      console.error('[API] respond request error', err);
      res.status(500).json({ error: err.message });
    }
  });
  
  // Update user status (online, away, offline)
  app.patch('/api/users/status', async (req, res) => {
    try {
      if (!dbConnected) return res.status(503).json({ error: 'Database not connected' });
      const me = await getCurrentUser(req);
      if (!me) return res.status(401).json({ error: 'Unauthorized' });
      
      const { status } = req.body;
      if (!['online', 'away', 'offline'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status. Must be: online, away, or offline' });
      }

      me.status = status;
      me.lastSeen = new Date();
      await me.save();

      return res.json({
        message: 'Status updated',
        userId: me._id,
        status: me.status,
        lastSeen: me.lastSeen
      });
    } catch (err) {
      console.error('[API] update status error', err);
      res.status(500).json({ error: err.message });
    }
  });

  const PORT = process.env.PORT || 3002;
  app.listen(PORT, () => console.log('[API] Friends API running on', PORT));
}

start().catch(err => {
  console.error('[API] Failed to start', err);
  process.exit(1);
});

module.exports = { User, FriendRequest };
