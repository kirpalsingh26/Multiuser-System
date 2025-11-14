// Production-ready combined server
// This merges index.js and friends-api.js into a single server for easier deployment

require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http');
const socketIo = require('socket.io');

// Import models
const User = require('./models/user');

// MongoDB connection
const MONGO_URL = process.env.MongoDB_URI || 'mongodb://127.0.0.1:27017/project-iot';
const PORT = process.env.PORT || 3001;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Create Express app
const app = express();
const server = http.createServer(app);

// Socket.IO setup
const io = socketIo(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Middleware
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true
}));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Uploads directory
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ 
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (mimetype && extname) return cb(null, true);
    cb(new Error('Only image files are allowed'));
  }
});

// Friend Request schema
const friendRequestSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending','accepted','rejected'], default: 'pending' },
}, { timestamps: true });
const FriendRequest = mongoose.models.FriendRequest || mongoose.model('FriendRequest', friendRequestSchema);

// Helper function for friends API
async function getCurrentUser(req) {
  const headerUserId = req.headers['x-user-id'];
  if (headerUserId) {
    const u = await User.findById(headerUserId);
    if (u) return u;
  }
  const auth = req.headers.authorization || '';
  const parts = auth.split(' ');
  if (parts.length === 2 && parts[0] === 'Bearer') {
    const token = parts[1];
    let u = await User.findById(token);
    if (u) return u;
    u = await User.findOne({ username: token });
    if (u) return u;
  }
  return null;
}

// Connect to MongoDB
mongoose.connect(MONGO_URL)
  .then(() => console.log('[Server] Connected to MongoDB'))
  .catch(err => console.error('[Server] MongoDB connection error:', err));

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// AUTH ROUTES (from index.js)
// ==========================================

// Register
app.post('/register', async (req, res) => {
  try {
    const { username, email, password, gender } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'All fields required' });
    }
    
    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      username,
      email,
      password: hashedPassword,
      gender: gender || 'male',
      friends: []
    });

    await newUser.save();
    res.status(201).json({ 
      message: 'User registered successfully',
      user: {
        userId: newUser._id,
        username: newUser.username,
        email: newUser.email,
        gender: newUser.gender
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
app.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    res.json({
      message: 'Login successful',
      user: {
        userId: user._id,
        username: user.username,
        email: user.email,
        gender: user.gender,
        profilePicture: user.profilePicture
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Profile picture upload
app.post('/users/:id/profile-picture', upload.single('profilePicture'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Delete old profile picture
    if (user.profilePicture) {
      const oldPath = path.join(uploadsDir, user.profilePicture);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    user.profilePicture = req.file.filename;
    await user.save();

    res.json({
      message: 'Profile picture updated',
      user: {
        userId: user._id,
        username: user.username,
        email: user.email,
        gender: user.gender,
        profilePicture: user.profilePicture
      }
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ==========================================
// FRIENDS API ROUTES (from friends-api.js)
// ==========================================

// Create/upsert user
app.post('/api/users', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email) {
      return res.status(400).json({ error: 'username and email required' });
    }
    
    const exists = await User.findOne({ $or: [{ username }, { email }] });
    if (exists) return res.status(200).json({ user: exists });
    
    const u = new User({ 
      username, 
      email, 
      password: password || 'password', 
      gender: 'male' 
    });
    await u.save();
    res.json({ user: u });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Search users
app.get('/api/users/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json([]);

    const users = await User.find({ 
      $or: [
        { username: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } }
      ]
    }).select('-password').limit(20);

    res.json(users);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get friend requests
app.get('/api/friends/requests', async (req, res) => {
  try {
    const me = await getCurrentUser(req);
    if (!me) return res.status(401).json({ error: 'Unauthorized' });
    
    const requests = await FriendRequest.find({ 
      receiver: me._id, 
      status: 'pending' 
    }).populate('sender', '-password');
    
    res.json(requests);
  } catch (err) {
    console.error('Get requests error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get friends list
app.get('/api/friends/friends', async (req, res) => {
  try {
    const me = await getCurrentUser(req);
    if (!me) return res.status(401).json({ error: 'Unauthorized' });
    
    const populated = await User.findById(me._id).populate('friends', '-password');
    const friendsList = (populated.friends || []).map(f => ({
      userId: f._id.toString(),
      _id: f._id,
      username: f.username,
      email: f.email,
      name: f.username,
      profilePicture: f.profilePicture,
      gender: f.gender,
      status: f.status,
      lastSeen: f.lastSeen
    }));
    
    res.json(friendsList);
  } catch (err) {
    console.error('Get friends error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Send friend request
app.post('/api/friends/send-request/:targetUserId', async (req, res) => {
  try {
    const me = await getCurrentUser(req);
    if (!me) return res.status(401).json({ error: 'Unauthorized' });
    
    const targetUserId = req.params.targetUserId;
    const existing = await FriendRequest.findOne({
      sender: me._id,
      receiver: targetUserId,
      status: 'pending'
    });
    
    if (existing) {
      return res.status(400).json({ error: 'Friend request already sent' });
    }

    const friendRequest = new FriendRequest({
      sender: me._id,
      receiver: targetUserId,
      status: 'pending'
    });
    await friendRequest.save();
    
    res.json({ message: 'Friend request sent', friendRequest });
  } catch (err) {
    console.error('Send request error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Respond to friend request
app.post('/api/friends/respond-request/:senderUserId', async (req, res) => {
  try {
    const me = await getCurrentUser(req);
    if (!me) return res.status(401).json({ error: 'Unauthorized' });
    
    const { action } = req.body;
    const senderUserId = req.params.senderUserId;
    
    const friendRequest = await FriendRequest.findOne({
      sender: senderUserId,
      receiver: me._id,
      status: 'pending'
    });
    
    if (!friendRequest) {
      return res.status(404).json({ error: 'Friend request not found' });
    }

    if (action === 'accept') {
      friendRequest.status = 'accepted';
      await friendRequest.save();
      
      // Add to friends list (both ways)
      await User.findByIdAndUpdate(me._id, { $addToSet: { friends: senderUserId } });
      await User.findByIdAndUpdate(senderUserId, { $addToSet: { friends: me._id } });
      
      res.json({ message: 'Friend request accepted' });
    } else if (action === 'reject') {
      friendRequest.status = 'rejected';
      await friendRequest.save();
      res.json({ message: 'Friend request rejected' });
    } else {
      res.status(400).json({ error: 'Invalid action' });
    }
  } catch (err) {
    console.error('Respond request error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Remove friend
app.delete('/api/friends/:friendId', async (req, res) => {
  try {
    const me = await getCurrentUser(req);
    if (!me) return res.status(401).json({ error: 'Unauthorized' });
    
    const friendId = req.params.friendId;
    
    await User.findByIdAndUpdate(me._id, { $pull: { friends: friendId } });
    await User.findByIdAndUpdate(friendId, { $pull: { friends: me._id } });
    
    res.json({ message: 'Friend removed' });
  } catch (err) {
    console.error('Remove friend error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// SOCKET.IO EVENTS
// ==========================================

io.on('connection', (socket) => {
  console.log('[Socket] User connected:', socket.id);

  socket.on('disconnect', () => {
    console.log('[Socket] User disconnected:', socket.id);
  });

  // Add your Socket.IO event handlers here
  // (chat, drawing, video call, tic-tac-toe)
});

// ==========================================
// START SERVER
// ==========================================

server.listen(PORT, () => {
  console.log(`[Server] Running on port ${PORT}`);
  console.log(`[Server] Frontend URL: ${FRONTEND_URL}`);
  console.log(`[Server] MongoDB: ${MONGO_URL.includes('mongodb+srv') ? 'Atlas' : 'Local'}`);
});

module.exports = { app, server, io };
