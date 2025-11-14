import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import maleAvatar from '../assets/male_avatar.png';
import femaleAvatar from '../assets/female_avatar.png';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { io } from 'socket.io-client';
import debounce from 'lodash/debounce';
import { useStoredUser } from '../hooks/useStoredUser';
import { API_BASE, FRIENDS_API, BACKEND_BASE_URL } from '../config/api';

// Helper function to format date in 12-hour format
const formatDateTime12Hour = (dateString) => {
  const date = new Date(dateString);
  const options = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  };
  return date.toLocaleString('en-US', options);
};

// Create socket instance with auto-connect false to handle connection manually
// Note: Socket connection is optional - Profile will work even if socket server is unavailable
let socket;
try {
  socket = io(FRIENDS_API, {
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    reconnectionAttempts: 5
  });
} catch (e) {
  console.warn('Socket initialization failed:', e);
  socket = null;
}

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1
  }
};

const Profile = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  // Initialize all state variables
  const [user, setUser] = useStoredUser();
  
  // Early return if no user or userId (will be caught by ProtectedRoute)
  if (!user || !user.userId) {
    console.warn('Profile: No user or userId found');
    return (
      <div className="w-full pt-20 px-4 text-center">
        <p className="text-white">Loading profile...</p>
      </div>
    );
  }
  
  const [friendId, setFriendId] = useState("");
  const [showNotification, setShowNotification] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState("");
  const [showMenuId, setShowMenuId] = useState(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [displaySrc, setDisplaySrc] = useState(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  // Event handlers
  const handleSearchUser = debounce(async (query) => {
    if (!query.trim()) {
      setSearchResults([]);
      setSearchError("");
      return;
    }

    setIsSearching(true);
    setSearchError("");

    try {
      // Search by name, username, or userId
      const response = await axios.get(`${FRIENDS_API}/users/search?q=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` , 'x-user-id': user.userId }
      });
      
      // API returns array directly, not wrapped in { users: [] }
      const searchData = Array.isArray(response.data) ? response.data : [];
      
      // If user not found, show error
      if (searchData.length === 0) {
        setSearchError("No user found with this name or ID");
        setSearchResults([]);
        return;
      }

      // Filter out the current user and existing friends
      const filteredUsers = searchData.filter(searchedUser => {
        const searchedId = searchedUser.userId || searchedUser._id;
        const currentUserId = user.userId;
        const isSelf = searchedId === currentUserId || searchedUser._id === currentUserId;
        const alreadyFriend = friends.some(friend => (friend.userId || friend._id) === searchedId || (friend._id && friend._id.toString() === searchedUser._id?.toString()));
        const hasRequested = friendRequests.some(request => request.sender && ((request.sender.userId || request.sender._id) === searchedId || (request.sender._id && request.sender._id.toString() === searchedUser._id?.toString())));
        return !isSelf && !alreadyFriend && !hasRequested;
      });

      if (filteredUsers.length === 0) {
        setSearchError("User already in your friends list or request pending");
        setSearchResults([]);
        return;
      }

      setSearchResults(filteredUsers);
    } catch (error) {
      console.error("Search error:", error);
      setSearchError(error.response?.data?.message || "Error searching for user");
    } finally {
      setIsSearching(false);
    }
  }, 500);

  // Socket.io connection setup
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !user?.userId || !socket) return;

    const connectSocket = () => {
      try {
        // Connect socket if not already connected
        if (!socket.connected) {
          socket.connect();
        }
      } catch (e) {
        console.warn('Socket connection failed:', e);
        return;
      }

      // Setup authentication
      socket.emit('authenticate', { token, userId: user.userId }, (response) => {
        if (response?.error) {
          console.error('Socket authentication failed:', response.error);
          showNotificationMessage('Failed to establish real-time connection');
          socket.disconnect();
        } else {
          // After successful authentication, emit user online status
          socket.emit('userStatusChanged', { userId: user.userId, status: 'online' });
          // Request current status of all friends
          socket.emit('requestFriendsStatus', { userId: user.userId });
        }
      });

      // Listen for friend request events
      socket.on('newFriendRequest', (data) => {
        setFriendRequests(prev => {
          // Avoid duplicate requests
          if (prev.some(req => req._id === data._id)) return prev;
          return [...prev, data];
        });
        showNotificationMessage(`New friend request from ${data.sender.username}`);
      });

      socket.on('friendRequestAccepted', (data) => {
        setFriends(prev => {
          // Avoid duplicate friends
          if (prev.some(friend => friend._id === data.user._id)) return prev;
          return [...prev, data.user];
        });
        showNotificationMessage(`${data.user.username} accepted your friend request`);
      });

      socket.on('friendStatusChanged', (data) => {
        setFriends(prev => prev.map(friend => 
          friend.userId === data.userId || friend._id === data.userId
            ? { ...friend, status: data.status, lastSeen: data.lastSeen }
            : friend
        ));
        // Also update friend requests if sender status changed
        setFriendRequests(prev => prev.map(req =>
          req.sender?.userId === data.userId || req.sender?._id === data.userId
            ? { ...req, sender: { ...req.sender, status: data.status, lastSeen: data.lastSeen } }
            : req
        ));
      });

      // Listen for batch status updates (when requesting all friends' statuses)
      socket.on('friendsStatusBatch', (statusData) => {
        if (Array.isArray(statusData)) {
          setFriends(prev => prev.map(friend => {
            const statusInfo = statusData.find(s => s.userId === friend.userId || s.userId === friend._id);
            return statusInfo ? { ...friend, status: statusInfo.status, lastSeen: statusInfo.lastSeen } : friend;
          }));
        }
      });

      // Handle socket errors
      socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        showNotificationMessage('Connection error. Retrying...');
      });

      socket.on('disconnect', (reason) => {
        if (reason === 'io server disconnect') {
          // Reconnect if server disconnected
          socket.connect();
        }
      });
    };

    connectSocket();

    // Cleanup function
    return () => {
      if (!socket) return;
      // Emit offline status before disconnecting
      if (socket.connected && user?.userId) {
        socket.emit('userStatusChanged', { userId: user.userId, status: 'offline' });
      }
      socket.off('newFriendRequest');
      socket.off('friendRequestAccepted');
      socket.off('friendStatusChanged');
      socket.off('friendsStatusBatch');
      socket.off('connect_error');
      socket.off('disconnect');
      if (socket.connected) {
        socket.disconnect();
      }
    };
  }, [user?.userId]);

  // Ensure current user exists in Friends API (upsert) and fetch lists
  useEffect(() => {
    // Upsert current user for Friends API
    const upsert = async () => {
      try {
        if (!user?.userId) return;
        await axios.post(`${FRIENDS_API}/users`, {
          userId: user.userId,
          username: user.username || user.name,
          name: user.name,
          email: user.email,
          profilePicture: user.profilePicture,
          gender: user.gender
        }, { headers: { 'x-user-id': user.userId } });
      } catch (e) {
        console.warn('Upsert user warning:', e?.response?.data || e.message);
      }
    };
    const fetchFriendData = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!user?.userId) return;
        const [requestsRes, friendsRes] = await Promise.all([
          axios.get(`${FRIENDS_API}/friends/requests`, {
            headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
          }),
          axios.get(`${FRIENDS_API}/friends/friends`, {
            headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
          })
        ]);
        setFriendRequests(requestsRes.data || []);
        setFriends(friendsRes.data || []);
      } catch (err) {
        console.error('Error fetching friend data:', err);
        showNotificationMessage('Error loading friend data');
      }
    };
    upsert().then(fetchFriendData);
  }, [user?.userId]);

  // Click outside handler
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle token refresh and socket reconnection
  useEffect(() => {
    const handleTokenRefresh = () => {
      const token = localStorage.getItem('token');
      if (token && user?.userId && socket && socket.disconnected) {
        socket.connect();
        socket.emit('authenticate', { token, userId: user.userId });
      }
    };

    window.addEventListener('tokenRefreshed', handleTokenRefresh);
    return () => window.removeEventListener('tokenRefreshed', handleTokenRefresh);
  }, [user?.userId]);

  // Handle visibility change (tab switching) to update online status
  useEffect(() => {
    if (!socket || !user?.userId) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        // User switched away from tab - mark as away
        if (socket.connected) {
          socket.emit('userStatusChanged', { userId: user.userId, status: 'away' });
        }
      } else {
        // User returned to tab - mark as online
        if (socket.connected) {
          socket.emit('userStatusChanged', { userId: user.userId, status: 'online' });
          // Refresh friends status
          socket.emit('requestFriendsStatus', { userId: user.userId });
        } else {
          // Reconnect if disconnected
          socket.connect();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user?.userId]);

  // Handle page unload to emit offline status
  useEffect(() => {
    if (!socket || !user?.userId) return;

    const handleBeforeUnload = () => {
      if (socket.connected) {
        socket.emit('userStatusChanged', { userId: user.userId, status: 'offline' });
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [user?.userId]);

  // compute display src for profile picture
  useEffect(() => {
    if (user.profilePicture) {
      setDisplaySrc(`${BACKEND_BASE_URL}/uploads/${user.profilePicture}`);
    } else if (user.gender === 'female') {
      setDisplaySrc(femaleAvatar);
    } else {
      setDisplaySrc(maleAvatar);
    }
  }, [user.profilePicture, user.gender]);

  const handlePencilClick = () => {
    setShowProfileMenu(!showProfileMenu);
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
    setShowProfileMenu(false);
  };

  const handleDeletePhoto = async () => {
    try {
      setShowProfileMenu(false);
      setUser(prev => ({ ...prev, profilePicture: null }));
      showNotificationMessage('Profile picture removed');
    } catch (err) {
      console.error('Delete error:', err);
      showNotificationMessage(err.message || 'Failed to remove profile picture');
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!user.userId) {
      showNotificationMessage('User ID missing. Please login again.');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('profilePicture', file);
      const res = await fetch(`${API_BASE}/users/${user.userId}/profile-picture`, {
        method: 'POST',
        body: fd
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      const updated = data.user;
      try { localStorage.setItem('user', JSON.stringify(updated)); } catch (err) { }
      setUser(prev => ({ ...prev, profilePicture: updated.profilePicture }));
      // notify other components in same tab (Navbar listens for this)
      try { window.dispatchEvent(new Event('userUpdated')); } catch (e) { }
      showNotificationMessage('Profile picture updated');
    } catch (err) {
      console.error('Upload error:', err);
      showNotificationMessage(err.message || 'Upload failed');
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    handleSearchUser(friendId);
  };

  const handleAddFriend = async (userId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API_BASE}/api/friends/send-request/${userId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });

      showNotificationMessage("Friend request sent successfully!");
      setSearchResults(prev => prev.filter(user => user._id !== userId));
    } catch (err) {
      console.error('Error sending friend request:', err);
      showNotificationMessage(err.response?.data?.error || 'Failed to send friend request');
    }
  };

  const handleSendFriendRequest = async (targetUserId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${FRIENDS_API}/friends/send-request/${targetUserId}`, {}, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      showNotificationMessage("Friend request sent successfully!");
      setSearchResults(prev => prev.filter(u => (u.userId || u._id) !== targetUserId));
      setFriendId('');
    } catch (err) {
      console.error('Error sending friend request:', err);
      showNotificationMessage(err.response?.data?.error || 'Failed to send friend request');
    }
  };

  const handleDeleteFriend = async (friendUserId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${FRIENDS_API}/friends/${friendUserId}`, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      setFriends(prev => prev.filter(friend => (friend.userId || friend._id) !== friendUserId));
      showNotificationMessage("Friend removed successfully!");
      setShowMenuId(null);
    } catch (err) {
      console.error('Error removing friend:', err);
      showNotificationMessage('Failed to remove friend');
    }
  };

  const handleAcceptRequest = async (senderUserId) => {
    try {
      const token = localStorage.getItem('token');
      
      await axios.post(`${FRIENDS_API}/friends/respond-request/${senderUserId}`, {
        action: 'accept'
      }, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      // Refetch both friend requests and friends list to get updated data
      const [requestsRes, friendsRes] = await Promise.all([
        axios.get(`${FRIENDS_API}/friends/requests`, {
          headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
        }),
        axios.get(`${FRIENDS_API}/friends/friends`, {
          headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
        })
      ]);
      
      setFriendRequests(requestsRes.data || []);
      setFriends(friendsRes.data || []);

      showNotificationMessage('Friend request accepted');
    } catch (err) {
      console.error('[Accept Request] Error:', err);
      showNotificationMessage('Failed to accept friend request');
    }
  };

  const handleRejectRequest = async (senderUserId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${FRIENDS_API}/friends/respond-request/${senderUserId}`, {
        action: 'reject'
      }, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      // Refetch friend requests to get updated data
      const requestsRes = await axios.get(`${FRIENDS_API}/friends/requests`, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });
      setFriendRequests(requestsRes.data || []);

      showNotificationMessage('Friend request rejected');
    } catch (err) {
      console.error('Error rejecting friend request:', err);
      showNotificationMessage('Failed to reject friend request');
    }
  };

  const handleInvite = (friend) => {
    showNotificationMessage(`Invitation sent to ${friend.name}!`);
    setShowMenuId(null);
  };

  const showNotificationMessage = (message) => {
    setNotificationMessage(message);
    setShowNotification(true);
    setTimeout(() => setShowNotification(false), 3000);
  };

  const toggleMenu = (friendId, event) => {
    if (showMenuId === friendId) {
      setShowMenuId(null);
      return;
    }
    // Compute viewport-fixed coordinates for the dropdown
    const rect = event?.currentTarget?.getBoundingClientRect?.();
    if (rect) {
      const MENU_WIDTH = 192; // w-48
      const PADDING = 8;
      const left = Math.min(
        Math.max(PADDING, rect.right - MENU_WIDTH),
        window.innerWidth - MENU_WIDTH - PADDING
      );
      // Try to keep the menu fully visible vertically
      const estimatedMenuHeight = 56; // ~ one item
      let top = rect.bottom + PADDING;
      if (top + estimatedMenuHeight > window.innerHeight) {
        // Place above the button if not enough space below
        top = Math.max(PADDING, rect.top - estimatedMenuHeight - PADDING);
      }
      setMenuPos({ top, left });
    } else {
      // Fallback: place near bottom-right with padding
      const MENU_WIDTH = 192; // w-48
      const PADDING = 8;
      const left = Math.max(PADDING, window.innerWidth - MENU_WIDTH - PADDING);
      const top = Math.max(PADDING, window.innerHeight - 80);
      setMenuPos({ top, left });
    }
    setShowMenuId(friendId);
  };

  return (
    <motion.div
      className="w-full pt-20 px-4 max-w-7xl mx-auto relative"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1">
          {/* Profile Header */}
          <motion.div
            variants={itemVariants}
            className="bg-gray-900/60 backdrop-blur-xl rounded-2xl border border-gray-700/30 shadow-2xl p-8 mb-8 relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-rose-500/50 via-purple-500/50 to-blue-500/50" />
            <div className="flex flex-col md:flex-row items-center gap-8">
              <div className="relative w-32 h-32">
                <motion.img
                  whileHover={{ scale: 1.05 }}
                  src={displaySrc}
                  alt="Profile"
                  className="w-32 h-32 rounded-full border-4 border-rose-500/30 object-cover transition-all duration-300"
                />
                <motion.div
                  className="absolute inset-0 rounded-full bg-linear-to-r from-rose-500/20 to-purple-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                />

                {/* hidden file input */}
                <input ref={fileInputRef} onChange={handleFileChange} type="file" accept="image/*" className="hidden" />

                {/* pencil icon overlay */}
                <button
                  type="button"
                  onClick={handlePencilClick}
                  className="absolute -bottom-1 -right-1 w-9 h-9 bg-rose-500 text-white rounded-full flex items-center justify-center shadow-lg border-2 border-black/40 hover:bg-rose-600 transition-colors z-20"
                  title="Change profile picture"
                >
                  <i className="ri-pencil-line text-lg"></i>
                </button>

                {/* Profile Picture Menu */}
                <AnimatePresence>
                  {showProfileMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      ref={menuRef}
                      className="absolute -bottom-24 -right-1 bg-gray-900 rounded-xl shadow-xl border border-gray-700/50 p-1 w-40 z-10"
                    >
                      <motion.button
                        onClick={handleUploadClick}
                        className="w-full flex items-center gap-2 px-3 py-2 text-gray-300 hover:bg-gray-800 rounded-lg transition-colors"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        <i className="ri-upload-line text-lg"></i>
                        Upload Photo
                      </motion.button>
                      <motion.button
                        onClick={handleDeletePhoto}
                        className="w-full flex items-center gap-2 px-3 py-2 text-rose-400 hover:bg-gray-800 rounded-lg transition-colors"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        <i className="ri-delete-bin-6-line text-lg"></i>
                        Delete
                      </motion.button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="flex-1 text-center md:text-left">
                <motion.h1
                  variants={itemVariants}
                  className="text-4xl font-bold mb-2 bg-clip-text text-transparent bg-linear-to-r from-white to-gray-300"
                >
                  {user.name}
                </motion.h1>
                <motion.p
                  variants={itemVariants}
                  className="text-gray-300 mb-2 flex items-center justify-center md:justify-start gap-2"
                >
                  <i className="ri-mail-line"></i>
                  {user.email}
                </motion.p>
                <motion.p
                  variants={itemVariants}
                  className="text-gray-400 text-sm flex items-center justify-center md:justify-start gap-2"
                >
                  <i className="ri-fingerprint-line"></i>
                  User ID: {user.userId}
                </motion.p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 mt-4">
                  <motion.div variants={itemVariants} className="flex items-center gap-2 text-gray-300">
                    <i className="ri-code-s-slash-line"></i>
                    {user.role}
                  </motion.div>
                  <motion.div variants={itemVariants} className="flex items-center gap-2 text-gray-300">
                    <i className="ri-map-pin-line"></i>
                    {user.location}
                  </motion.div>
                  <motion.div variants={itemVariants} className="flex items-center gap-2 text-gray-300">
                    <i className="ri-calendar-line"></i>
                    Joined {user.joinDate}
                  </motion.div>
                  <motion.div variants={itemVariants} className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        // Clear auth and redirect to login
                        try { localStorage.removeItem('user'); } catch (e) { }
                        navigate('/login');
                      }}
                      className="ml-2 px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-sm"
                    >
                      Logout
                    </button>
                  </motion.div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Add Friend Section */}
          <motion.div
            id="add-friend-section"
            variants={itemVariants}
            className="relative bg-gray-900/60 backdrop-blur-xl border border-gray-700/30 rounded-2xl p-8 mb-8 overflow-hidden"
          >
            {/* Decorative background elements */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-rose-500/5 rounded-full blur-3xl"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-purple-500/5 rounded-full blur-3xl"></div>
            
            <form onSubmit={handleSearch} className="relative z-10">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-linear-to-br from-rose-500 to-pink-600 rounded-xl flex items-center justify-center shadow-lg shadow-rose-500/30">
                  <i className="ri-user-add-line text-white text-xl"></i>
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-white">Add New Friend</h2>
                  <p className="text-gray-400 text-sm">Search by name, username, or user ID</p>
                </div>
              </div>
              
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1 relative group">
                  <div className="absolute inset-0 bg-linear-to-r from-rose-500/20 to-purple-500/20 rounded-xl blur opacity-0 group-focus-within:opacity-100 transition-opacity"></div>
                  <div className="relative">
                    <i className="ri-search-line absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-lg"></i>
                    <input
                      type="text"
                      value={friendId}
                      onChange={(e) => {
                        setFriendId(e.target.value);
                        handleSearchUser(e.target.value);
                      }}
                      placeholder="Search for users..."
                      className="w-full bg-black/30 text-white rounded-xl pl-12 pr-12 py-4 outline-none border border-white/10 focus:border-rose-500/50 focus:bg-black/40 transition-all duration-300 placeholder:text-gray-500"
                    />
                    {isSearching && (
                      <div className="absolute right-4 top-1/2 -translate-y-1/2">
                        <motion.i 
                          animate={{ rotate: 360 }}
                          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                          className="ri-loader-4-line text-rose-400 text-xl"
                        ></motion.i>
                      </div>
                    )}
                  </div>
                </div>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="submit"
                  disabled={!friendId.trim()}
                  className="bg-linear-to-r from-rose-500 to-pink-600 text-white px-10 py-4 rounded-xl font-bold hover:from-rose-600 hover:to-pink-700 transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-rose-500/30 hover:shadow-rose-500/50 flex items-center justify-center gap-2"
                >
                  <i className="ri-search-2-line text-lg"></i>
                  Search
                </motion.button>
              </div>
              {searchError && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 flex items-center gap-3"
                >
                  <i className="ri-error-warning-line text-rose-400 text-xl"></i>
                  <p className="text-rose-400 text-sm font-medium">{searchError}</p>
                </motion.div>
              )}
              {searchResults.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="mt-8 relative"
                >
                  {/* Decorative glow effect */}
                  <div className="absolute -inset-0.5 bg-linear-to-r from-rose-500 to-purple-600 rounded-2xl blur opacity-20"></div>
                  
                  <div className="relative bg-black/40 backdrop-blur-xl rounded-2xl p-6 border border-white/10 shadow-2xl">
                    <div className="flex items-center justify-between mb-6">
                      <h4 className="text-white text-xl font-bold flex items-center gap-3">
                        <div className="w-10 h-10 bg-linear-to-br from-rose-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg">
                          <i className="ri-search-2-line text-white text-lg"></i>
                        </div>
                        Search Results
                        <span className="text-sm font-normal text-gray-400">
                          ({searchResults.length} found)
                        </span>
                      </h4>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          setSearchResults([]);
                          setFriendId('');
                        }}
                        className="text-gray-400 hover:text-white transition-colors"
                      >
                        <i className="ri-close-line text-xl"></i>
                      </motion.button>
                    </div>
                    
                    <div className="grid gap-4">
                      {searchResults.map((u, index) => (
                        <motion.div 
                          key={u.userId || u._id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.1 }}
                          whileHover={{ scale: 1.02, y: -2 }}
                          className="group relative bg-linear-to-br from-gray-900/90 to-gray-800/90 backdrop-blur-sm rounded-2xl border border-white/5 hover:border-rose-500/50 transition-all duration-300 overflow-hidden"
                        >
                          {/* Animated gradient border on hover */}
                          <div className="absolute inset-0 bg-linear-to-r from-rose-500/0 via-rose-500/10 to-purple-500/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                          
                          <div className="relative p-6 flex items-start gap-5">
                            {/* Profile Picture with animated ring */}
                            <div className="relative shrink-0">
                              <motion.div 
                                className="absolute inset-0 bg-linear-to-br from-rose-500 to-purple-600 rounded-2xl blur-md opacity-0 group-hover:opacity-60 transition-opacity duration-300"
                                animate={{ rotate: 360 }}
                                transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                              ></motion.div>
                              <div className="relative w-20 h-20 bg-linear-to-br from-rose-500/30 to-purple-500/30 rounded-2xl overflow-hidden border-3 border-white/10 group-hover:border-rose-500/50 transition-all duration-300 shadow-xl">
                                <img
                                  src={u.profilePicture ? `${BACKEND_BASE_URL}/uploads/${u.profilePicture}` : (u.gender === 'female' ? femaleAvatar : maleAvatar)}
                                  alt={u.username || u.name || u.userId}
                                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                                />
                              </div>
                              {u.status && (
                                <motion.span 
                                  initial={{ scale: 0 }}
                                  animate={{ scale: 1 }}
                                  className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-3 border-gray-900 shadow-lg
                                    ${u.status === 'online' ? 'bg-green-500' : 
                                      u.status === 'away' ? 'bg-yellow-500' : 'bg-gray-500'}`}
                                >
                                  {u.status === 'online' && (
                                    <span className="absolute inset-0 rounded-full bg-green-500 animate-ping opacity-75"></span>
                                  )}
                                </motion.span>
                              )}
                            </div>
                            
                            {/* User Info */}
                            <div className="flex-1 min-w-0 space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-2">
                                    <h3 className="text-white font-bold text-xl truncate group-hover:text-rose-400 transition-colors">
                                      {u.name || u.username || 'Unknown User'}
                                    </h3>
                                    {u.gender && (
                                      <motion.span 
                                        whileHover={{ scale: 1.1, rotate: 5 }}
                                        className={`px-2.5 py-1 rounded-full text-xs font-semibold shadow-lg
                                          ${u.gender === 'female' 
                                            ? 'bg-linear-to-r from-pink-500 to-pink-600 text-white' 
                                            : 'bg-linear-to-r from-blue-500 to-blue-600 text-white'}`}
                                      >
                                        <i className={`ri-${u.gender === 'female' ? 'women' : 'men'}-line`}></i>
                                      </motion.span>
                                    )}
                                  </div>
                                  
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
                                    {u.username && (
                                      <div className="flex items-center gap-2 bg-black/20 rounded-lg px-3 py-2">
                                        <i className="ri-at-line text-rose-400"></i>
                                        <span className="text-gray-300 text-sm truncate">{u.username}</span>
                                      </div>
                                    )}
                                    <div className="flex items-center gap-2 bg-black/20 rounded-lg px-3 py-2">
                                      <i className="ri-fingerprint-line text-purple-400"></i>
                                      <span className="text-gray-400 text-xs font-mono truncate">{u.userId || u._id}</span>
                                    </div>
                                    {u.lastSeen && (
                                      <div className="flex items-center gap-2 bg-black/20 rounded-lg px-3 py-2 md:col-span-2">
                                        <i className="ri-time-line text-green-400"></i>
                                        <span className="text-gray-500 text-xs">
                                          Last seen: {formatDateTime12Hour(u.lastSeen)}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                              
                              {/* Action Buttons */}
                              <div className="flex items-center gap-3">
                                <motion.button
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  onClick={() => handleSendFriendRequest(u.userId || u._id)}
                                  className="flex-1 bg-linear-to-r from-rose-500 to-pink-600 text-white px-6 py-3 rounded-xl text-sm font-bold hover:from-rose-600 hover:to-pink-700 transition-all duration-300 shadow-lg shadow-rose-500/40 flex items-center justify-center gap-2 group/btn"
                                >
                                  <i className="ri-user-add-line text-lg group-hover/btn:rotate-12 transition-transform"></i>
                                  Add Friend
                                </motion.button>
                                <motion.button
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white p-3 rounded-xl transition-all duration-300 border border-white/10 hover:border-white/20"
                                  title="View Profile"
                                >
                                  <i className="ri-eye-line text-lg"></i>
                                </motion.button>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </form>

            {/* Friend Requests */}
            {friendRequests.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-8 relative"
              >
                {/* Decorative glow effect */}
                <div className="absolute -inset-0.5 bg-linear-to-r from-green-500 to-emerald-600 rounded-2xl blur opacity-20"></div>
                
                <div className="relative bg-black/40 backdrop-blur-xl rounded-2xl p-6 border border-white/10 shadow-2xl">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold text-white flex items-center gap-3">
                      <div className="w-10 h-10 bg-linear-to-br from-green-500 to-emerald-600 rounded-lg flex items-center justify-center shadow-lg">
                        <i className="ri-user-follow-line text-white text-lg"></i>
                      </div>
                      Friend Requests
                      <span className="px-3 py-1 bg-green-500/20 text-green-400 text-sm font-bold rounded-full border border-green-500/30">
                        {friendRequests.length}
                      </span>
                    </h3>
                  </div>
                  
                  <div className="space-y-4">
                    {friendRequests.map((request, index) => (
                      <motion.div
                        key={request.sender._id || request.sender.userId}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                        whileHover={{ scale: 1.02, y: -2 }}
                        className="group relative bg-linear-to-br from-gray-900/90 to-gray-800/90 rounded-2xl border border-white/5 hover:border-green-500/50 transition-all duration-300 overflow-hidden"
                      >
                        {/* Animated gradient border on hover */}
                        <div className="absolute inset-0 bg-linear-to-r from-green-500/0 via-green-500/10 to-emerald-500/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                        
                        <div className="relative p-5 flex items-start gap-4">
                          {/* Profile Picture with animated ring */}
                          <div className="relative shrink-0">
                            <motion.div 
                              className="absolute inset-0 bg-linear-to-br from-green-500 to-emerald-600 rounded-2xl blur-md opacity-0 group-hover:opacity-60 transition-opacity duration-300"
                              animate={{ rotate: 360 }}
                              transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                            ></motion.div>
                            <div className="relative w-20 h-20 bg-linear-to-br from-green-500/30 to-emerald-500/30 rounded-2xl overflow-hidden border-3 border-white/10 group-hover:border-green-500/50 transition-all duration-300 shadow-xl">
                              <img
                                src={request.sender.profilePicture ? 
                                     `${BACKEND_BASE_URL}/uploads/${request.sender.profilePicture}` : 
                                     request.sender.gender === 'female' ? femaleAvatar : maleAvatar}
                                alt={request.sender.username || request.sender.name}
                                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                              />
                            </div>
                            {/* Active Status Indicator */}
                            <motion.span 
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-3 border-gray-900 shadow-lg
                                ${request.sender.status === 'online' ? 'bg-green-500' : 
                                  request.sender.status === 'away' ? 'bg-yellow-500' : 'bg-gray-500'}`}
                            >
                              {request.sender.status === 'online' && (
                                <span className="absolute inset-0 rounded-full bg-green-500 animate-ping opacity-75"></span>
                              )}
                            </motion.span>
                          </div>
                          
                          {/* User Info */}
                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-2">
                                  <h4 className="text-white font-bold text-lg truncate group-hover:text-green-400 transition-colors">
                                    {request.sender.name || request.sender.username || 'Unknown User'}
                                  </h4>
                                  {request.sender.gender && (
                                    <motion.span 
                                      whileHover={{ scale: 1.1, rotate: 5 }}
                                      className={`px-2.5 py-1 rounded-full text-xs font-semibold shadow-lg
                                        ${request.sender.gender === 'female' 
                                          ? 'bg-linear-to-r from-pink-500 to-pink-600 text-white' 
                                          : 'bg-linear-to-r from-blue-500 to-blue-600 text-white'}`}
                                    >
                                      <i className={`ri-${request.sender.gender === 'female' ? 'women' : 'men'}-line`}></i>
                                    </motion.span>
                                  )}
                                  {/* Status Badge */}
                                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium
                                    ${request.sender.status === 'online' ? 'bg-green-500/20 text-green-400' : 
                                      request.sender.status === 'away' ? 'bg-yellow-500/20 text-yellow-400' : 
                                      'bg-gray-500/20 text-gray-400'}`}>
                                    <i className="ri-checkbox-blank-circle-fill text-[8px] mr-1"></i>
                                    {request.sender.status || 'offline'}
                                  </span>
                                </div>
                                
                                <div className="grid grid-cols-1 gap-2 mb-3">
                                  <div className="flex items-center gap-2 bg-black/20 rounded-lg px-3 py-2">
                                    <i className="ri-time-line text-orange-400"></i>
                                    <span className="text-gray-500 text-xs">
                                      Sent: {formatDateTime12Hour(request.createdAt)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            {/* Action Buttons */}
                            <div className="flex items-center gap-3">
                              <motion.button
                                onClick={() => handleAcceptRequest(request.sender.userId || request.sender._id)}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                className="flex-1 bg-linear-to-r from-green-500 to-emerald-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:from-green-600 hover:to-emerald-700 transition-all duration-300 shadow-lg shadow-green-500/40 flex items-center justify-center gap-2 group/btn"
                              >
                                <i className="ri-check-line text-lg group-hover/btn:scale-110 transition-transform"></i>
                                Accept
                              </motion.button>
                              <motion.button
                                onClick={() => handleRejectRequest(request.sender.userId || request.sender._id)}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                className="flex-1 bg-linear-to-r from-rose-500 to-red-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:from-rose-600 hover:to-red-700 transition-all duration-300 shadow-lg shadow-rose-500/40 flex items-center justify-center gap-2 group/btn"
                              >
                                <i className="ri-close-line text-lg group-hover/btn:rotate-90 transition-transform"></i>
                                Reject
                              </motion.button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </motion.div>
        </div>
        {/* Right Column - Friends List */}
        <div className="lg:w-96">
          <motion.div
            variants={itemVariants}
            className="bg-gray-900/60 backdrop-blur-xl rounded-2xl border border-gray-700/30 shadow-2xl sticky top-24"
          >
            {/* Friends Header */}
            <div className="p-6 border-b border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <i className="ri-group-line"></i>
                  Friends
                </h2>
                <span className="px-3 py-1 bg-white/5 rounded-full text-sm">
                  <span className="text-rose-500 font-bold">{friends.length}</span>
                  <span className="text-gray-400 ml-1">connections</span>
                </span>
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-3 gap-2 mb-2">
                <div className="bg-white/5 rounded-lg p-2 text-center">
                  <p className="text-green-500 text-sm font-medium">
                    {friends.filter(f => f.status === 'online').length} Online
                  </p>
                </div>
                <div className="bg-white/5 rounded-lg p-2 text-center">
                  <p className="text-yellow-500 text-sm font-medium">
                    {friends.filter(f => f.status === 'away').length} Away
                  </p>
                </div>
                <div className="bg-white/5 rounded-lg p-2 text-center">
                  <p className="text-gray-400 text-sm font-medium">
                    {friends.filter(f => f.status === 'offline').length} Offline
                  </p>
                </div>
              </div>
            </div>

            {/* Search Bar */}
            <div className="p-4 border-b border-white/10">
              <div className="relative">
                <i className="ri-search-line absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                <input
                  type="text"
                  placeholder="Search friends..."
                  className="w-full bg-white/5 text-white pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-rose-500/50 transition-all duration-300 placeholder-gray-500"
                />
              </div>
            </div>

            {/* Friends List */}
            <div className="p-4">
              {friends.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-20 h-20 mx-auto mb-4 bg-white/5 rounded-full flex items-center justify-center">
                    <i className="ri-user-add-line text-4xl text-gray-500"></i>
                  </div>
                  <p className="text-gray-400 text-sm mb-2">No friends yet</p>
                  <p className="text-gray-500 text-xs mb-4">Start by adding friends and play together!</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[calc(100vh-380px)] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent hover:scrollbar-thumb-white/20">
                  {friends
                    .sort((a, b) => {
                      // Sort online users first, then away, then offline
                      const statusOrder = { online: 0, away: 1, offline: 2 };
                      return (statusOrder[a.status] ?? 2) - (statusOrder[b.status] ?? 2);
                    })
                    .map((friend) => (
                        <motion.div
                          key={friend.userId || friend._id}
                          initial={{ opacity: 1, y: 0 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="group"
                        >
                      <div className="relative bg-white/5 hover:bg-white/10 rounded-xl p-4 backdrop-blur-sm transition-colors duration-300 border border-white/5 hover:border-rose-500/20">
                        <div className="flex items-center gap-4">
                          <div className="relative shrink-0">
                            <div className="w-14 h-14 rounded-full border-2 border-white/10 overflow-hidden">
                              <img
                                src={friend.profilePicture ? `${BACKEND_BASE_URL}/uploads/${friend.profilePicture}` : (friend.gender === 'female' ? femaleAvatar : maleAvatar)}
                                alt={friend.name || friend.username || friend.userId}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-black/50 shadow-lg
                            ${friend.status === 'online' ? 'bg-green-500' :
                                friend.status === 'away' ? 'bg-yellow-500' : 'bg-gray-500'}`}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0.5">
                              <h3 className="text-white font-medium text-base truncate">
                                {friend.name || friend.username || friend.userId}
                              </h3>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ring-2 ring-inset ${friend.status === 'online' ? 'ring-green-500/20 bg-green-500' :
                                friend.status === 'away' ? 'ring-yellow-500/20 bg-yellow-500' : 'ring-gray-500/20 bg-gray-500'}`}
                              />
                              <p className="text-gray-400 text-sm">
                                {friend.status === 'online' ? 'Active now' : friend.lastSeen}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleInvite({ id: friend.userId, name: friend.name || friend.username || friend.userId, avatar: friend.profilePicture })}
                              className={`p-2 rounded-full transition-colors duration-300 ${friend.status === 'online'
                                ? 'bg-green-500/10 text-green-500 hover:bg-green-500/20'
                                : friend.status === 'away'
                                  ? 'bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20'
                                  : 'bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'
                                }`}
                            >
                              <i className="ri-user-add-line"></i>
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              className="p-2 rounded-full bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-colors duration-300"
                            >
                              <i className="ri-message-3-line"></i>
                            </motion.button>
                            <div className="relative">
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={(e) => { e.stopPropagation(); toggleMenu(friend.userId || friend._id, e); }}
                                className="p-2 rounded-full bg-white/5 text-gray-400 hover:bg-white/10 transition-colors duration-300"
                              >
                                <i className="ri-more-fill"></i>
                              </motion.button>

                              <AnimatePresence>
                                {showMenuId === (friend.userId || friend._id) && (
                                  createPortal(
                                    <>
                                      {/* Backdrop for click-outside */}
                                      <motion.div
                                        key="menu-backdrop"
                                        className="fixed inset-0 z-40"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 0 }}
                                        exit={{ opacity: 0 }}
                                        onClick={() => setShowMenuId(null)}
                                        style={{ zIndex: 2147483646 }}
                                      />
                                      {/* Fixed-position dropdown to escape stacking/overflow clipping */}
                                      <motion.div
                                        key="menu-content"
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.95 }}
                                        className="fixed z-50 w-48 bg-black/90 backdrop-blur-md rounded-xl shadow-lg overflow-hidden"
                                        style={{ top: menuPos.top, left: menuPos.left, zIndex: 2147483647 }}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <motion.button
                                          onClick={() => handleDeleteFriend(friend.userId || friend._id)}
                                          className="w-full px-4 py-3 text-left text-sm hover:bg-white/10 text-red-500 flex items-center gap-2"
                                        >
                                          <i className="ri-delete-bin-line"></i>
                                          Remove Friend
                                        </motion.button>
                                      </motion.div>
                                    </>,
                                    document.body
                                  )
                                )}
                              </AnimatePresence>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                    ))}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Global Notification */}
      <AnimatePresence>
        {showNotification && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-4 right-4 bg-black/80 text-white px-4 py-2 rounded-lg shadow-lg backdrop-blur-sm z-50"
          >
            {notificationMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default Profile;