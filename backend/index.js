require('dotenv').config()
const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const bcrypt = require('bcryptjs')
const userModel = require('./models/user')
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const app = express();
const server = require('http').createServer(app);
const io = require('socket.io')(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Attach io to app for use in routes
app.io = io;

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join user's room for private messages
  socket.on('authenticate', (userId) => {
    socket.join(userId);
    // Update user status to online
    userModel.findByIdAndUpdate(userId, { 
      status: 'online',
      lastSeen: new Date()
    }).exec();
  });

  socket.on('disconnect', async () => {
    try {
      const userId = Array.from(socket.rooms)[1]; // First room is socket ID, second is user ID
      if (userId) {
        await userModel.findByIdAndUpdate(userId, {
          status: 'offline',
          lastSeen: new Date()
        });
        
        // Broadcast to friends that user is offline
        const user = await userModel.findById(userId).populate('friends');
        if (user && user.friends.length > 0) {
          user.friends.forEach(friend => {
            io.to(friend._id.toString()).emit('friendStatusChanged', {
              userId: user._id,
              status: 'offline',
              lastSeen: new Date()
            });
          });
        }
      }
    } catch (err) {
      console.error('Error updating user status:', err);
    }
  });
});

// Error Handler Middleware
const errorHandler = (err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
};

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true
}))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Ensure uploads folder exists and serve static files
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Multer setup for profile picture uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const safe = Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.\-]/g, '_');
    cb(null, safe);
  }
});

// Allow any image file type. Keep size limit to avoid huge uploads.
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});


// Import routes
const friendRoutes = require('./routes/friends');

// Connect to MongoDB
mongoose.connect(process.env.MongoDB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err))

// Use routes
app.use('/api/friends', friendRoutes);

app.post('/register', async (req, res) => {
    try {
      console.log('Register payload:', req.body);
      const { password, confirmPassword, ...rest } = req.body;
      if (!password) return res.status(400).json({ error: 'Password is required' });
      if (password !== confirmPassword && confirmPassword !== undefined) {
        return res.status(400).json({ error: 'Passwords do not match' });
      }

      // Check for existing username or email
      const existing = await userModel.findOne({ $or: [{ username: rest.username }, { email: rest.email }] }).lean();
      if (existing) {
        return res.status(400).json({ error: 'This name or email already exist' });
      }

      const salt = bcrypt.genSaltSync(10);
      const hashed = bcrypt.hashSync(password, salt);

      // Ensure gender is provided
      if (!rest.gender) {
        return res.status(400).json({ error: 'Gender is required' });
      }

        // Create the user (avatar will be set by the schema default)
      const payload = {
        ...rest,
          password: hashed
      };

      const user = await userModel.create(payload);
      const userObj = user.toObject();
      delete userObj.password;
      console.log('Created user:', userObj);
      return res.status(201).json({ message: 'User registered successfully', user: userObj });
    } catch (err) {
      console.error('Register error:', err);
      // handle mongo duplicate key more gracefully
      if (err && err.code === 11000) {
        return res.status(400).json({ error: 'This name or email already exist' });
      }
      return res.status(400).json({ error: err.message || 'Registration failed' });
    }
})

// Login route
app.post('/login', (req, res) => {
  const { email, password, username } = req.body;
  if (!password || (!email && !username)) return res.status(400).json({ error: 'Missing credentials' });

  const query = email ? { email } : { username };
  userModel.findOne(query).lean()
    .then(user => {
      if (!user) return res.status(401).json({ error: 'Invalid credentials' });
      const isMatch = bcrypt.compareSync(password, user.password);
      if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });
      delete user.password;
      console.log('User logged in:', user);
      res.json({ message: 'Login successful', user });
    })
    .catch(err => {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Server error' });
    });
});

// Upload/Update profile picture for a user
app.post('/users/:id/profile-picture', upload.single('profilePicture'), async (req, res) => {
  try {
    const userId = req.params.id;
    if (!req.file) return res.status(400).json({ error: 'No file uploaded or file type not supported. Please upload JPG/PNG/WebP/GIF/SVG.' });

    const user = await userModel.findById(userId);
    if (!user) {
      // delete uploaded file if user not found
      fs.unlink(path.join(uploadsDir, req.file.filename), () => {});
      return res.status(404).json({ error: 'User not found' });
    }

    // If user had previous profilePicture stored on disk, remove it (but don't remove default/null)
    if (user.profilePicture) {
      const prevPath = path.join(uploadsDir, user.profilePicture);
      if (fs.existsSync(prevPath)) {
        fs.unlink(prevPath, () => {});
      }
    }

    user.profilePicture = req.file.filename;
    await user.save();
    const userObj = user.toObject();
    delete userObj.password;
    return res.json({ message: 'Profile picture updated', user: userObj });
  } catch (err) {
    console.error('Upload error:', err);
    return res.status(500).json({ error: 'Upload failed' });
  }
});

// Multer / upload-specific error handler
app.use((err, req, res, next) => {
  if (!err) return next();
  if (err.message === 'UNSUPPORTED_FILE_TYPE') {
    return res.status(err.status || 400).json({ error: 'File type not supported. Please upload JPG/PNG/WebP/GIF/SVG.' });
  }
  next(err);
});

// Generic error handler middleware
app.use(errorHandler);

const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
});
