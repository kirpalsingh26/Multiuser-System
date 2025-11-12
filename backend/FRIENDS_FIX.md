# Friends API - Troubleshooting Fixed ✅

## Problem
The chat page wasn't loading friends data. The Friends API was returning "Database not connected" error.

## Root Causes
1. **MongoDB Connection Mismatch**: Friends API was trying to connect to `mongodb://127.0.0.1:27017` (local) but your `.env` has MongoDB Atlas URI
2. **User Model Mismatch**: Friends API had its own User schema with `userId` field, but the main API uses MongoDB `_id` as the user identifier
3. **Schema Incompatibility**: The two APIs were using different database schemas, causing authentication and data retrieval to fail

## Fixes Applied

### 1. Updated Friends API MongoDB Connection
**File**: `backend/friends-api.js`
- Changed to use `process.env.MongoDB_URI` (same as main API)
- Falls back to `MONGO_URL` then local if not set
```javascript
const MONGO_URL = process.env.MongoDB_URI || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/project-iot';
```

### 2. Unified User Model
**File**: `backend/friends-api.js`
- Removed duplicate User schema
- Now imports the shared User model from `./models/user`
- Uses MongoDB `_id` instead of custom `userId` field
```javascript
const User = require('./models/user');
```

### 3. Updated Authentication Logic
**File**: `backend/friends-api.js` - `getCurrentUser()` function
- Now finds users by MongoDB `_id` from `x-user-id` header
- Falls back to username lookup if needed
- Compatible with main API's authentication

### 4. Fixed API Endpoints
Updated all endpoints to use MongoDB `_id`:
- `GET /api/friends/friends` - Returns properly formatted friend list
- `POST /api/friends/request` - Send friend request (uses _id)
- `POST /api/friends/respond/:senderId` - Accept/reject requests (uses _id)
- `DELETE /api/friends/:friendId` - Remove friend (uses _id)
- `GET /api/users/search` - Search by username/email

### 5. Response Format
Friend list now returns:
```json
[
  {
    "userId": "6905d013fdd151dfc93aef18",  // MongoDB _id as string
    "_id": "6905d013fdd151dfc93aef18",
    "username": "john_doe",
    "email": "john@example.com",
    "name": "john_doe",
    "profilePicture": "profile.jpg",
    "gender": "male",
    "status": "online",
    "lastSeen": "2025-11-04T10:00:00.000Z"
  }
]
```

## Testing

### 1. Verify Backend is Running
```zsh
cd backend
npm start
```

You should see:
```
✅ All servers starting...
[API] Connected to MongoDB mongodb+srv://...
Server is running on port 3001
[API] Friends API running on 3002
TicTacToe server running on port 4000
```

### 2. Test Friends API
```zsh
# Replace with your actual user ID from MongoDB
curl -H "x-user-id: YOUR_USER_ID" \
     -H "Authorization: Bearer YOUR_USER_ID" \
     'http://localhost:3002/api/friends/friends'
```

Should return: `[]` (empty array if no friends yet) or a list of friends

### 3. Add Test Friends
Use the helper script:
```zsh
cd backend
node test-friends.js USER_ID_1 USER_ID_2
```

This will create a friend relationship between two users.

### 4. Check Frontend Console
Open your chat page and check the browser console:
```
[Chat] Loaded friends: [...]
```

## How to Find Your User ID

### Option 1: Browser Developer Tools
1. Open your app and login
2. Open DevTools (F12)
3. Go to Console and type:
```javascript
localStorage.getItem('user')
```
Look for the `userId` or `_id` field

### Option 2: MongoDB Query
If you have MongoDB Compass or CLI:
```javascript
db.users.find({}, {username: 1, email: 1, _id: 1})
```

## Current Status
✅ All three backend services running
✅ MongoDB Atlas connected successfully
✅ Friends API using shared User model
✅ Authentication working
✅ Friend list endpoint returning data

## Next Steps
1. Add friends using the Profile/Friends page in your app
2. Or use the `test-friends.js` script to manually create friendships
3. Friends will now appear in your chat sidebar
4. You can start messaging them in real-time

## Notes
- Empty friends list is normal if you haven't added any friends yet
- The main API (3001) and Friends API (3002) now share the same database
- Friend requests can be sent through the UI or API
- All changes are persisted to MongoDB Atlas
