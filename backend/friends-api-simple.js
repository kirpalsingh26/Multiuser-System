const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// JSON file storage paths
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const FRIEND_REQUESTS_FILE = path.join(DATA_DIR, 'friend-requests.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initialize JSON files if they don't exist
if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify([]));
}
if (!fs.existsSync(FRIEND_REQUESTS_FILE)) {
  fs.writeFileSync(FRIEND_REQUESTS_FILE, JSON.stringify([]));
}

// Helper functions to read/write JSON
function readUsers() {
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('[API] Error reading users:', err);
    return [];
  }
}

function writeUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  } catch (err) {
    console.error('[API] Error writing users:', err);
  }
}

function readFriendRequests() {
  try {
    const data = fs.readFileSync(FRIEND_REQUESTS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('[API] Error reading friend requests:', err);
    return [];
  }
}

function writeFriendRequests(requests) {
  try {
    fs.writeFileSync(FRIEND_REQUESTS_FILE, JSON.stringify(requests, null, 2));
  } catch (err) {
    console.error('[API] Error writing friend requests:', err);
  }
}

// Get current user from request
function getCurrentUser(req) {
  const userIdFromHeader = req.headers['x-user-id'];
  if (userIdFromHeader) {
    return userIdFromHeader;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return null;
}

// ============ API Routes ============

// Create or update user
app.post('/api/users', (req, res) => {
  try {
    const { userId, username, name, email, profilePicture, gender, status } = req.body;
    
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const users = readUsers();
    const existingIndex = users.findIndex(u => u.userId === userId);

    if (existingIndex >= 0) {
      // Update existing user
      users[existingIndex] = {
        ...users[existingIndex],
        username: username || users[existingIndex].username,
        name: name || users[existingIndex].name,
        email: email || users[existingIndex].email,
        profilePicture: profilePicture || users[existingIndex].profilePicture,
        gender: gender || users[existingIndex].gender,
        status: status || users[existingIndex].status,
        lastSeen: new Date().toISOString()
      };
    } else {
      // Create new user
      users.push({
        userId,
        username: username || userId,
        name: name || username || userId,
        email: email || '',
        profilePicture: profilePicture || '',
        gender: gender || 'male',
        status: status || 'online',
        friends: [],
        lastSeen: new Date().toISOString(),
        createdAt: new Date().toISOString()
      });
    }

    writeUsers(users);
    const user = users.find(u => u.userId === userId);
    res.json(user);
  } catch (err) {
    console.error('[API] Error upserting user:', err);
    res.status(500).json({ error: err.message });
  }
});

// Search users by name, username, or userId
app.get('/api/users/search', (req, res) => {
  try {
    const query = req.query.q?.toLowerCase() || '';
    const currentUserId = getCurrentUser(req);

    if (!query) {
      return res.json([]);
    }

    const users = readUsers();
    
    // Search by name first (primary)
    let results = users.filter(u => 
      u.name?.toLowerCase().includes(query) && u.userId !== currentUserId
    );

    // If no results, fallback to username and userId
    if (results.length === 0) {
      results = users.filter(u => 
        (u.username?.toLowerCase().includes(query) || 
         u.userId?.toLowerCase().includes(query)) &&
        u.userId !== currentUserId
      );
    }

    // Return top 10 results
    res.json(results.slice(0, 10));
  } catch (err) {
    console.error('[API] Error searching users:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get pending friend requests for current user
app.get('/api/friends/requests', (req, res) => {
  try {
    const currentUserId = getCurrentUser(req);
    if (!currentUserId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const requests = readFriendRequests();
    const users = readUsers();
    
    // Get pending requests where current user is receiver
    const pendingRequests = requests
      .filter(r => r.receiver === currentUserId && r.status === 'pending')
      .map(r => {
        const sender = users.find(u => u.userId === r.sender);
        return {
          ...r,
          sender: sender || { userId: r.sender, username: r.sender, name: r.sender, status: 'offline' }
        };
      });

    res.json(pendingRequests);
  } catch (err) {
    console.error('[API] Error fetching friend requests:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get friends list for current user
app.get('/api/friends/friends', (req, res) => {
  try {
    const currentUserId = getCurrentUser(req);
    if (!currentUserId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const users = readUsers();
    const currentUser = users.find(u => u.userId === currentUserId);

    if (!currentUser) {
      return res.json([]);
    }

    // Get friend details
    const friends = (currentUser.friends || [])
      .map(friendId => users.find(u => u.userId === friendId))
      .filter(f => f != null);

    res.json(friends);
  } catch (err) {
    console.error('[API] Error fetching friends:', err);
    res.status(500).json({ error: err.message });
  }
});

// Send friend request
app.post('/api/friends/send-request/:userId', (req, res) => {
  try {
    const targetUserId = req.params.userId;
    const currentUserId = getCurrentUser(req);

    if (!currentUserId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (currentUserId === targetUserId) {
      return res.status(400).json({ error: 'Cannot send friend request to yourself' });
    }

    const users = readUsers();
    const targetUser = users.find(u => u.userId === targetUserId);

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const requests = readFriendRequests();
    
    // Check if request already exists
    const existingRequest = requests.find(r => 
      (r.sender === currentUserId && r.receiver === targetUserId) ||
      (r.sender === targetUserId && r.receiver === currentUserId)
    );

    if (existingRequest) {
      if (existingRequest.status === 'pending') {
        return res.status(400).json({ error: 'Friend request already sent' });
      }
      if (existingRequest.status === 'accepted') {
        return res.status(400).json({ error: 'Already friends' });
      }
    }

    // Create new friend request
    const newRequest = {
      _id: Date.now().toString(),
      sender: currentUserId,
      receiver: targetUserId,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    requests.push(newRequest);
    writeFriendRequests(requests);

    res.json({ message: 'Friend request sent', request: newRequest });
  } catch (err) {
    console.error('[API] Error sending friend request:', err);
    res.status(500).json({ error: err.message });
  }
});

// Accept or reject friend request
app.post('/api/friends/respond-request/:senderId', (req, res) => {
  try {
    const senderId = req.params.senderId;
    const currentUserId = getCurrentUser(req);
    const { action } = req.body; // 'accept' or 'reject'

    if (!currentUserId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!action || !['accept', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action. Use "accept" or "reject"' });
    }

    const requests = readFriendRequests();
    const requestIndex = requests.findIndex(r => 
      r.sender === senderId && r.receiver === currentUserId && r.status === 'pending'
    );

    if (requestIndex === -1) {
      return res.status(404).json({ error: 'Friend request not found' });
    }

    if (action === 'accept') {
      // Update request status
      requests[requestIndex].status = 'accepted';
      writeFriendRequests(requests);

      // Add to friends lists (bidirectional)
      const users = readUsers();
      const senderIndex = users.findIndex(u => u.userId === senderId);
      const receiverIndex = users.findIndex(u => u.userId === currentUserId);

      if (senderIndex >= 0 && receiverIndex >= 0) {
        if (!users[senderIndex].friends) users[senderIndex].friends = [];
        if (!users[receiverIndex].friends) users[receiverIndex].friends = [];

        if (!users[senderIndex].friends.includes(currentUserId)) {
          users[senderIndex].friends.push(currentUserId);
        }
        if (!users[receiverIndex].friends.includes(senderId)) {
          users[receiverIndex].friends.push(senderId);
        }

        writeUsers(users);
      }

      res.json({ message: 'Friend request accepted' });
    } else {
      // Reject - just update status
      requests[requestIndex].status = 'rejected';
      writeFriendRequests(requests);
      res.json({ message: 'Friend request rejected' });
    }
  } catch (err) {
    console.error('[API] Error responding to friend request:', err);
    res.status(500).json({ error: err.message });
  }
});

// Remove friend (bidirectional)
app.delete('/api/friends/:userId', (req, res) => {
  try {
    const friendUserId = req.params.userId;
    const currentUserId = getCurrentUser(req);

    if (!currentUserId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const users = readUsers();
    const currentUserIndex = users.findIndex(u => u.userId === currentUserId);
    const friendUserIndex = users.findIndex(u => u.userId === friendUserId);

    if (currentUserIndex >= 0) {
      users[currentUserIndex].friends = (users[currentUserIndex].friends || [])
        .filter(id => id !== friendUserId);
    }

    if (friendUserIndex >= 0) {
      users[friendUserIndex].friends = (users[friendUserIndex].friends || [])
        .filter(id => id !== currentUserId);
    }

    writeUsers(users);
    res.json({ message: 'Friend removed' });
  } catch (err) {
    console.error('[API] Error removing friend:', err);
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', storage: 'json-file' });
});

// Start server
app.listen(PORT, () => {
  console.log(`[API] Friends API (JSON storage) running on port ${PORT}`);
  console.log(`[API] Data stored in: ${DATA_DIR}`);
});
