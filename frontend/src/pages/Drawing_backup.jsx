import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import maleAvatar from '../assets/male_avatar.png';
import femaleAvatar from '../assets/female_avatar.png';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { io } from 'socket.io-client';
import debounce from 'lodash/debounce';
import { useStoredUser } from '../hooks/useStoredUser';
import { FaRedo, FaSignOutAlt, FaUserPlus, FaPlay, FaRandom, FaCopy } from 'react-icons/fa';

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';
// Friends service base (separate microservice)
const FRIENDS_API = import.meta.env.VITE_FRIENDS_API_URL || 'http://localhost:3002';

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

// Socket URL for TicTacToe server (separate from API if needed)
const SOCKET_URL = import.meta.env.VITE_TTT_SOCKET_URL || 'http://localhost:4000';

// Create socket instance with auto-connect false to handle connection manually
const socket = io(SOCKET_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  reconnectionAttempts: 5
});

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

const Drawing = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  // Initialize all state variables
  const [user, setUser] = useStoredUser();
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
  const [isJoiningRoom, setIsJoiningRoom] = useState(false);
  const [gameInvite, setGameInvite] = useState(null);

  // Drawing canvas state
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState('brush'); // 'brush' | 'eraser'
  const [color, setColor] = useState('#22d3ee'); // cyan-400
  const [lineWidth, setLineWidth] = useState(6);
  const [history, setHistory] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  // Multiplayer room state
  const [drawingRoomId, setDrawingRoomId] = useState('');
  const [playersInRoom, setPlayersInRoom] = useState([]);
  const [otherCursors, setOtherCursors] = useState({}); // { userId: { x, y, name, timestamp } }
  const lastDrawDataRef = useRef(null);

  // Drawing canvas functions
  const getPos = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: x * scaleX, y: y * scaleY };
  };

  const pushHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistory((h) => [...h, snapshot]);
    setRedoStack([]);
  };

  const startDrawing = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    pushHistory();
    setIsDrawing(true);
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    lastDrawDataRef.current = { x: pos.x, y: pos.y, type: 'start' };
  };

  const draw = (e) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidth;
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = color;
    }
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();

    // Broadcast drawing to other players in room
    if (drawingRoomId && socket.connected) {
      const drawData = {
        roomId: drawingRoomId,
        x: pos.x,
        y: pos.y,
        prevX: lastDrawDataRef.current.x,
        prevY: lastDrawDataRef.current.y,
        color: tool === 'eraser' ? 'eraser' : color,
        lineWidth,
        tool,
        userId: user?.userId
      };
      socket.emit('drawing', drawData);
      lastDrawDataRef.current = { x: pos.x, y: pos.y };
    }
  };

  const stopDrawing = (e) => {
    if (!isDrawing) return;
    if (e) e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.closePath();
    setIsDrawing(false);
    lastDrawDataRef.current = null;
  };

  const undo = () => {
    if (history.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setRedoStack((r) => [...r, current]);
    ctx.putImageData(prev, 0, 0);
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h, ctx.getImageData(0, 0, canvas.width, canvas.height)]);
    ctx.putImageData(next, 0, 0);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    pushHistory();
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const downloadImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `drawing-${Date.now()}.png`;
    a.click();
  };

  // Initialize canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = 1400;
    canvas.height = 800;
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Check authentication on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !user?.userId) {
      console.warn('[Auth] No authentication found, user must login');
      // Allow viewing but show warning for multiplayer
    }
  }, [user]);

  // Socket listeners for multiplayer drawing
  useEffect(() => {
    // Handle incoming drawing from other players
    const onDrawing = (data) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      // Don't draw our own strokes again
      if (data.userId === user?.userId) return;
      
      const ctx = canvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = data.lineWidth;
      
      if (data.tool === 'eraser' || data.color === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = data.color;
      }
      
      ctx.beginPath();
      ctx.moveTo(data.prevX, data.prevY);
      ctx.lineTo(data.x, data.y);
      ctx.stroke();
      ctx.closePath();
    };

    // Handle cursor movement from other players
    const onCursorMove = (data) => {
      if (data.userId === user?.userId) return;
      setOtherCursors((cursors) => ({
        ...cursors,
        [data.userId]: {
          x: data.x,
          y: data.y,
          name: data.name,
          timestamp: Date.now()
        }
      }));
    };

    // Handle room updates (players joining/leaving)
    const onDrawingRoomUpdate = (room) => {
      console.log('[Drawing] Room update:', room);
      setPlayersInRoom(room.players || []);
    };

    // Handle player disconnection
    const onPlayerLeft = (data) => {
      console.log('[Drawing] Player left:', data);
      setOtherCursors((cursors) => {
        const updated = { ...cursors };
        delete updated[data.userId];
        return updated;
      });
      showNotificationMessage(data.message || 'A player left the room');
    };

    // Handle canvas clear from other players
    const onCanvasClear = (data) => {
      if (data.userId === user?.userId) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      showNotificationMessage(`${data.userName || 'Someone'} cleared the canvas`);
    };

    socket.on('drawing', onDrawing);
    socket.on('cursorMove', onCursorMove);
    socket.on('drawingRoomUpdate', onDrawingRoomUpdate);
    socket.on('playerLeft', onPlayerLeft);
    socket.on('canvasClear', onCanvasClear);

    return () => {
      socket.off('drawing', onDrawing);
      socket.off('cursorMove', onCursorMove);
      socket.off('drawingRoomUpdate', onDrawingRoomUpdate);
      socket.off('playerLeft', onPlayerLeft);
      socket.off('canvasClear', onCanvasClear);
    };
  }, [user?.userId]);

  // Clean up stale cursors (remove cursors that haven't moved in 5 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setOtherCursors((cursors) => {
        const updated = { ...cursors };
        Object.keys(updated).forEach((userId) => {
          if (now - updated[userId].timestamp > 5000) {
            delete updated[userId];
          }
        });
        return updated;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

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
      const response = await axios.get(`${FRIENDS_API}/api/users/search?q=${encodeURIComponent(query)}`, {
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
    // Check if user is logged in (has userId)
    if (!user?.userId) {
      console.warn('[Socket] No userId found - user not logged in');
      return;
    }

    const connectSocket = () => {
      // Connect socket if not already connected
      if (!socket.connected) {
        console.log('[Socket] Connecting to TicTacToe server...');
        socket.connect();
      }

      // Setup authentication using userId (no JWT token in this app)
      socket.emit('authenticate', { token: user.userId, userId: user.userId }, (response) => {
        if (response?.error) {
          console.error('Socket authentication failed:', response.error);
          showNotificationMessage('Failed to establish real-time connection');
          // Don't disconnect - just log the error and let reconnection handle it
        } else {
          console.log('[Socket] Authenticated successfully for userId:', user.userId);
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
          friend._id === data.userId 
            ? { ...friend, status: data.status, lastSeen: data.lastSeen }
            : friend
        ));
      });

      // Room invite from other player
      socket.on('roomInvite', ({ roomId, from }) => {
        console.log('[Invite Received] From:', from.name, 'Room:', roomId);
        const inviterName = from.name || from.username || 'A friend';
        
        // Store the invite and show a modal-style notification
        setGameInvite({ roomId, from, inviterName });
        
        // Show an additional toast notification
        showNotificationMessage(`🎮 ${inviterName} wants to play with you!`);
        
        // Auto-dismiss after 30 seconds
        setTimeout(() => {
          setGameInvite(null);
        }, 30000);
      });

      // If kicked from a room
      socket.on('kicked', ({ roomId, reason }) => {
        if (tttRoomId === roomId) {
          showNotificationMessage(reason || 'You were removed from the room');
          // Reset local state
          setTttRoomId('');
          setPlayersInRoom([]);
          setPlayerSymbol(null);
          setGameMode('single');
          setBoard(Array(9).fill(null));
          setTurn('X');
          setFinishedGame(false);
          setShowExitGame(false);
        }
      });

      // Handle socket errors
      socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        showNotificationMessage('Connection error. Retrying...');
      });

      socket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason);
        if (reason === 'io server disconnect') {
          // Reconnect if server disconnected
          socket.connect();
        }
      });
    };

    connectSocket();

    // Cleanup function - Remove event listeners but keep socket connected
    return () => {
      socket.off('newFriendRequest');
      socket.off('friendRequestAccepted');
      socket.off('friendStatusChanged');
      socket.off('roomInvite');
      socket.off('kicked');
      socket.off('connect_error');
      socket.off('disconnect');
      // DO NOT disconnect socket - keep it alive so user can receive invites
      // Socket will persist across page navigation within the app
    };
  }, [user?.userId]);

  // Ensure current user exists in Friends API (upsert) and fetch lists
  useEffect(() => {
    // Upsert current user for Friends API
    const upsert = async () => {
      try {
        if (!user?.userId) return;
        await axios.post(`${FRIENDS_API}/api/users`, {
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
          axios.get(`${FRIENDS_API}/api/friends/requests`, {
            headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
          }),
          axios.get(`${FRIENDS_API}/api/friends/friends`, {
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

  // Fetch friend requests and friends on mount
  useEffect(() => {
    const fetchFriendData = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const [requestsRes, friendsRes] = await Promise.all([
          axios.get(`${API_BASE}/api/friends/requests`, {
            headers: { Authorization: `Bearer ${token}` }
          }),
          axios.get(`${API_BASE}/api/friends/friends`, {
            headers: { Authorization: `Bearer ${token}` }
          })
        ]);
        setFriendRequests(requestsRes.data);
        setFriends(friendsRes.data);
      } catch (err) {
        console.error('Error fetching friend data:', err);
        showNotificationMessage('Error loading friend data');
      }
    };

    fetchFriendData();
  }, []);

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
      if (token && user?.userId && socket.disconnected) {
        socket.connect();
        socket.emit('authenticate', { token, userId: user.userId });
      }
    };

    window.addEventListener('tokenRefreshed', handleTokenRefresh);
    return () => window.removeEventListener('tokenRefreshed', handleTokenRefresh);
  }, [user?.userId]);

  // compute display src for profile picture
  useEffect(() => {
    if (user.profilePicture) {
      setDisplaySrc(`${API_BASE}/uploads/${user.profilePicture}`);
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

  const handleSendFriendRequest = async (userId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${FRIENDS_API}/api/friends/send-request/${userId}`, {}, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      showNotificationMessage("Friend request sent successfully!");
      setSearchResults(prev => prev.filter(u => (u.userId || u._id) !== userId));
      setFriendId('');
    } catch (err) {
      console.error('Error sending friend request:', err);
      showNotificationMessage(err.response?.data?.error || 'Failed to send friend request');
    }
  };

  const handleDeleteFriend = async (friendUserId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${FRIENDS_API}/api/friends/${friendUserId}`, {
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
      console.log('[Accept Request] Accepting request from:', senderUserId);
      
      await axios.post(`${FRIENDS_API}/api/friends/respond-request/${senderUserId}`, {
        action: 'accept'
      }, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      console.log('[Accept Request] Request accepted, refreshing data...');

      // Refetch both friend requests and friends list to get updated data
      const [requestsRes, friendsRes] = await Promise.all([
        axios.get(`${FRIENDS_API}/api/friends/requests`, {
          headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
        }),
        axios.get(`${FRIENDS_API}/api/friends/friends`, {
          headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
        })
      ]);
      
      console.log('[Accept Request] New friend requests:', requestsRes.data?.length || 0);
      console.log('[Accept Request] New friends count:', friendsRes.data?.length || 0);
      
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
      await axios.post(`${FRIENDS_API}/api/friends/respond-request/${senderUserId}`, {
        action: 'reject'
      }, {
        headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
      });

      // Refetch friend requests to get updated data
      const requestsRes = await axios.get(`${FRIENDS_API}/api/friends/requests`, {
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
    // Check if user is logged in
    if (!user || !user.userId) {
      showNotificationMessage('Please login to invite friends');
      setTimeout(() => {
        navigate('/login');
      }, 2000);
      return;
    }

    // Helper to proceed with invite after connection/auth
    const proceed = () => {
      // Create a unique room id for this game session
      const fid = friend.userId || friend._id;
      const timestamp = Date.now();
      const roomId = `game_${user.userId}_${fid}_${timestamp}`.substring(0, 50);

      console.log('[Invite] Creating room:', roomId, 'for friend:', fid);

      // Join/create room locally
      createOrJoinRoom(roomId);

      // Send invite to friend via socket so they can auto-join
      socket.emit('inviteToRoom', {
        roomId,
        targetId: fid,
        from: {
          id: user.userId,
          name: user.name,
          avatar: user.profilePicture,
          gender: user.gender
        }
      });

      console.log('[Invite] Sent invitation to:', fid);
      showNotificationMessage(`Game invitation sent to ${friend.name || friend.username}!`);
      setShowMenuId(null);
    };

    // Ensure socket is connected and authenticated
    if (!socket.connected) {
      console.log('[Invite] Socket not connected, connecting...');
      socket.connect();
      const connectTimeout = setTimeout(() => {
        showNotificationMessage('Unable to reach game server. Please try again.');
      }, 5000);
      socket.once('connect', () => {
        clearTimeout(connectTimeout);
        console.log('[Invite] Connected. Authenticating...');
        socket.emit('authenticate', { token: user.userId, userId: user.userId }, (res) => {
          if (res?.error) {
            console.error('[Invite] Auth failed:', res.error);
            showNotificationMessage('Authentication failed. Please login again.');
            return;
          }
          console.log('[Invite] Authenticated. Proceeding.');
          proceed();
        });
      });
      return;
    }

    // Already connected: ensure auth mapping exists then proceed
    socket.emit('authenticate', { token: user.userId, userId: user.userId }, (res) => {
      if (res?.error) {
        console.error('[Invite] Auth failed:', res.error);
        showNotificationMessage('Authentication failed. Please login again.');
        return;
      }
      proceed();
    });
  };

  const showNotificationMessage = (message) => {
    console.log('[Notification]', message);
    setNotificationMessage(message);
    setShowNotification(true);
    setTimeout(() => setShowNotification(false), 4000);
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

  // --- Drawing Room Functions ---
  const generateDrawingRoomId = () => {
    if (!user || !user.userId) {
      showNotificationMessage('Please login to create a room');
      setTimeout(() => navigate('/login'), 2000);
      return;
    }

    let id = '';
    try {
      if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        id = crypto.randomUUID();
      } else {
        id = 'draw_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
      }
    } catch (e) {
      id = 'draw_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
    }

    setDrawingRoomId(id);
    showNotificationMessage('Room ID generated. Creating room...');
    joinDrawingRoom(id);
  };

  const joinDrawingRoom = (roomIdInput) => {
    if (!roomIdInput || !roomIdInput.trim()) {
      showNotificationMessage('Please enter a valid room ID');
      return;
    }

    if (!user || !user.userId) {
      showNotificationMessage('Please login to join a room');
      setTimeout(() => navigate('/login'), 2000);
      return;
    }

    const roomId = roomIdInput.trim();
    setDrawingRoomId(roomId);
    setIsJoiningRoom(true);

    const emitJoin = () => {
      socket.emit('joinDrawingRoom', {
        roomId,
        user: {
          id: user.userId,
          name: user.name,
          avatar: user.profilePicture,
          gender: user.gender
        }
      }, (response) => {
        setIsJoiningRoom(false);
        if (response?.error) {
          showNotificationMessage(response.error || 'Failed to join room');
          return;
        }
        showNotificationMessage(`Joined drawing room ${roomId}`);
      });
    };

    if (!socket.connected) {
      console.log('[Drawing] Socket not connected, waiting...');
      showNotificationMessage('Connecting to server...');
      
      const onConnect = () => {
        console.log('[Drawing] Socket connected, joining room');
        emitJoin();
        socket.off('connect', onConnect);
      };
      
      socket.once('connect', onConnect);
      
      setTimeout(() => {
        if (!socket.connected) {
          setIsJoiningRoom(false);
          showNotificationMessage('Unable to connect. Please refresh.');
          socket.off('connect', onConnect);
        }
      }, 5000);
    } else {
      emitJoin();
    }
  };

  const copyDrawingRoomId = async () => {
    if (!drawingRoomId) {
      showNotificationMessage('No Room ID to copy');
      return;
    }
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(drawingRoomId);
      } else {
        const ta = document.createElement('textarea');
        ta.value = drawingRoomId;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showNotificationMessage('Room ID copied to clipboard');
    } catch (err) {
      console.error('Copy failed', err);
      showNotificationMessage('Failed to copy Room ID');
    }
  };

  const leaveDrawingRoom = () => {
    if (drawingRoomId && socket.connected) {
      socket.emit('leaveDrawingRoom', { 
        roomId: drawingRoomId, 
        userId: user?.userId 
      });
    }
    setDrawingRoomId('');
    setPlayersInRoom([]);
    setOtherCursors({});
    showNotificationMessage('Left the room');
  };

  const clearCanvasForAll = () => {
    clearCanvas();
    if (drawingRoomId && socket.connected) {
      socket.emit('clearCanvas', {
        roomId: drawingRoomId,
        userId: user?.userId,
        userName: user?.name
      });
    }
  };

  // Handle cursor movement on canvas
  const handleCanvasMouseMove = (e) => {
    if (!drawingRoomId || !socket.connected) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Convert to canvas coordinates
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const canvasX = x * scaleX;
    const canvasY = y * scaleY;
    
    socket.emit('cursorMove', {
      roomId: drawingRoomId,
      x: canvasX,
      y: canvasY,
      userId: user.userId,
      name: user.name
    });
  };

  return (
    <motion.div
      className="w-full pt-16 sm:pt-20 px-3 sm:px-4 md:px-6 min-h-screen max-w-7xl mx-auto relative pb-8"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 lg:gap-8">
        <div className="flex-1">
          {/* Drawing Canvas Section */}
          <motion.div
            variants={itemVariants}
            className="bg-gray-900/60 backdrop-blur-xl border border-gray-700/30 rounded-xl sm:rounded-2xl p-4 sm:p-6 md:p-8 mb-4 sm:mb-6 lg:mb-8"
          >
            <h2 className="text-xl sm:text-2xl font-bold text-white mb-3 sm:mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <span className="flex items-center gap-2 sm:gap-3">
                <div className="w-8 h-8 sm:w-10 sm:h-10 bg-linear-to-br from-cyan-500 to-blue-600 rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-cyan-500/30">
                  <i className="ri-brush-line text-white text-sm sm:text-lg"></i>
                </div>
                <span className="tracking-tight bg-clip-text text-transparent bg-linear-to-r from-cyan-400 to-blue-500">Drawing Canvas</span>
              </span>
            </h2>

            {/* Drawing Tools - Left Column */}
            <div className="flex flex-col sm:flex-row gap-4 mb-4">
              <div className="sm:w-48 space-y-3">
                {/* Tool Selection */}
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <h3 className="text-sm font-semibold text-gray-300 mb-2">Tools</h3>
                  <div className="space-y-2">
                    <button
                      onClick={() => setTool('brush')}
                      className={`w-full px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                        tool === 'brush' 
                          ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/30' 
                          : 'bg-gray-700/70 text-gray-300 hover:bg-gray-600/70'
                      }`}
                    >
                      <i className="ri-brush-line mr-2"></i>Brush
                    </button>
                    <button
                      onClick={() => setTool('eraser')}
                      className={`w-full px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                        tool === 'eraser' 
                          ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/30' 
                          : 'bg-gray-700/70 text-gray-300 hover:bg-gray-600/70'
                      }`}
                    >
                      <i className="ri-eraser-line mr-2"></i>Eraser
                    </button>
                  </div>
                </div>

                {/* Color Picker */}
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <h3 className="text-sm font-semibold text-gray-300 mb-2">Color</h3>
                  <div className="grid grid-cols-5 gap-2 mb-2">
                    {['#ffffff', '#22d3ee', '#60a5fa', '#a78bfa', '#f472b6', '#f87171', '#f59e0b', '#34d399', '#fbbf24', '#000000'].map((c) => (
                      <button
                        key={c}
                        onClick={() => setColor(c)}
                        className={`w-8 h-8 rounded-lg border-2 transition-all ${
                          c === color ? 'border-cyan-400 ring-2 ring-cyan-400/30' : 'border-gray-600'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full h-8 rounded-lg cursor-pointer bg-transparent border border-gray-700"
                  />
                </div>

                {/* Line Width */}
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <h3 className="text-sm font-semibold text-gray-300 mb-2">Width: {lineWidth}px</h3>
                  <input
                    type="range"
                    min="1"
                    max="50"
                    value={lineWidth}
                    onChange={(e) => setLineWidth(Number(e.target.value))}
                    className="w-full accent-cyan-500"
                  />
                </div>

                {/* Actions */}
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <h3 className="text-sm font-semibold text-gray-300 mb-2">Actions</h3>
                  <div className="space-y-2">
                    <button
                      onClick={undo}
                      disabled={history.length === 0}
                      className="w-full px-3 py-2 bg-gray-700/70 hover:bg-gray-600/70 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-sm font-medium transition-all"
                    >
                      <i className="ri-arrow-go-back-line mr-2"></i>Undo
                    </button>
                    <button
                      onClick={redo}
                      disabled={redoStack.length === 0}
                      className="w-full px-3 py-2 bg-gray-700/70 hover:bg-gray-600/70 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-sm font-medium transition-all"
                    >
                      <i className="ri-arrow-go-forward-line mr-2"></i>Redo
                    </button>
                    <button
                      onClick={drawingRoomId ? clearCanvasForAll : clearCanvas}
                      className="w-full px-3 py-2 bg-gray-700/70 hover:bg-red-600/70 rounded-lg text-sm font-medium transition-all"
                    >
                      <i className="ri-delete-bin-6-line mr-2"></i>Clear{drawingRoomId && ' (All)'}
                    </button>
                    <button
                      onClick={downloadImage}
                      className="w-full px-3 py-2 bg-gray-700/70 hover:bg-green-600/70 rounded-lg text-sm font-medium transition-all"
                    >
                      <i className="ri-download-2-line mr-2"></i>Download
                    </button>
                  </div>
                </div>

                {/* Room Controls */}
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <h3 className="text-sm font-semibold text-gray-300 mb-2">Multiplayer Room</h3>
                  {!drawingRoomId ? (
                    <div className="space-y-2">
                      <button
                        onClick={generateDrawingRoomId}
                        className="w-full px-3 py-2 bg-linear-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 rounded-lg text-sm font-medium transition-all text-white shadow-lg shadow-cyan-600/30"
                      >
                        <i className="ri-add-line mr-2"></i>Create Room
                      </button>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Enter Room ID"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              joinDrawingRoom(e.target.value);
                              e.target.value = '';
                            }
                          }}
                          className="w-full px-3 py-2 bg-gray-800/70 border border-gray-700 rounded-lg text-sm text-white placeholder-gray-400 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                      <button
                        onClick={(e) => {
                          const input = e.target.parentElement.querySelector('input');
                          joinDrawingRoom(input?.value || '');
                          if (input) input.value = '';
                        }}
                        className="w-full px-3 py-2 bg-gray-700/70 hover:bg-gray-600/70 rounded-lg text-sm font-medium transition-all"
                      >
                        <i className="ri-login-box-line mr-2"></i>Join Room
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="bg-gray-800/70 rounded-lg p-2 border border-gray-700">
                        <p className="text-xs text-gray-400 mb-1">Room ID:</p>
                        <p className="text-xs font-mono text-cyan-400 truncate">{drawingRoomId}</p>
                      </div>
                      <button
                        onClick={copyDrawingRoomId}
                        className="w-full px-3 py-2 bg-gray-700/70 hover:bg-gray-600/70 rounded-lg text-sm font-medium transition-all"
                      >
                        <i className="ri-file-copy-line mr-2"></i>Copy Room ID
                      </button>
                      <div className="bg-gray-800/70 rounded-lg p-2 border border-gray-700">
                        <p className="text-xs text-gray-400 mb-1">Players in room:</p>
                        <p className="text-lg font-bold text-cyan-400">{playersInRoom.length}</p>
                      </div>
                      <button
                        onClick={leaveDrawingRoom}
                        className="w-full px-3 py-2 bg-red-600/70 hover:bg-red-500/70 rounded-lg text-sm font-medium transition-all text-white"
                      >
                        <i className="ri-logout-box-line mr-2"></i>Leave Room
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Canvas */}
              <div className="flex-1">
                <div className="border-2 border-gray-700/50 rounded-xl overflow-hidden bg-black/80 backdrop-blur-sm relative">
                  <canvas
                    ref={canvasRef}
                    onMouseDown={startDrawing}
                    onMouseMove={(e) => {
                      draw(e);
                      handleCanvasMouseMove(e);
                    }}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    className="cursor-crosshair w-full"
                    style={{ imageRendering: 'crisp-edges', maxHeight: '600px' }}
                  />
                  
                  {/* Other Players' Cursors */}
                  {Object.entries(otherCursors).map(([userId, cursor]) => {
                    const canvas = canvasRef.current;
                    if (!canvas) return null;
                    const rect = canvas.getBoundingClientRect();
                    const displayX = (cursor.x / canvas.width) * rect.width;
                    const displayY = (cursor.y / canvas.height) * rect.height;
                    
                    return (
                      <motion.div
                        key={userId}
                        initial={{ opacity: 0, scale: 0 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0 }}
                        className="absolute pointer-events-none z-10"
                        style={{
                          left: `${displayX}px`,
                          top: `${displayY}px`,
                          transform: 'translate(-50%, -50%)'
                        }}
                      >
                        <div className="relative">
                          <svg width="24" height="24" viewBox="0 0 24 24" className="drop-shadow-lg">
                            <path
                              d="M5 3l14 9-6 1-4 5z"
                              fill="#22d3ee"
                              stroke="#0e7490"
                              strokeWidth="1"
                            />
                          </svg>
                          <div className="absolute left-6 top-0 bg-cyan-600 text-white text-xs px-2 py-1 rounded-md shadow-lg whitespace-nowrap">
                            {cursor.name}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Right Column - Friends List */}
        <div className="lg:w-96 w-full">
          <motion.div
            variants={itemVariants}
            className="bg-gray-900/60 backdrop-blur-xl rounded-xl sm:rounded-2xl border border-gray-700/30 shadow-2xl lg:sticky lg:top-24"
          >
            {/* Friends Header */}
            <div className="p-4 sm:p-6 border-b border-white/10">
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
                  <i className="ri-group-line text-lg sm:text-xl"></i>
                  Friends
                </h2>
                <span className="px-2 sm:px-3 py-1 bg-white/5 rounded-full text-xs sm:text-sm">
                  <span className="text-rose-500 font-bold">{friends.length}</span>
                  <span className="text-gray-400 ml-1">connections</span>
                </span>
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white/5 rounded-lg p-2 text-center">
                  <p className="text-green-500 text-xs sm:text-sm font-medium">
                    {friends.filter(f => f.status === 'online').length} Online
                  </p>
                </div>
                <div className="bg-white/5 rounded-lg p-2 text-center">
                  <p className="text-yellow-500 text-xs sm:text-sm font-medium">
                    {friends.filter(f => f.status === 'away').length} Away
                  </p>
                </div>
                <div className="bg-white/5 rounded-lg p-2 text-center">
                  <p className="text-gray-400 text-xs sm:text-sm font-medium">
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
                  value={friendId}
                  onChange={(e) => {
                    setFriendId(e.target.value);
                    handleSearchUser(e.target.value);
                  }}
                  placeholder="Search friends..."
                  className="w-full bg-white/5 text-white pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-rose-500/50 transition-all duration-300 placeholder-gray-500"
                />
              </div>
              
              {/* Search Results */}
              <AnimatePresence>
                {searchResults.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-3 space-y-2 max-h-60 overflow-y-auto"
                  >
                    {searchResults.map((u) => (
                      <div
                        key={u.userId || u._id}
                        className="bg-white/5 rounded-lg p-3 flex items-center gap-3"
                      >
                        <img
                          src={u.profilePicture ? `${API_BASE}/uploads/${u.profilePicture}` : (u.gender === 'female' ? femaleAvatar : maleAvatar)}
                          alt={u.name || u.username}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-medium truncate">{u.name || u.username}</p>
                          <p className="text-gray-400 text-xs truncate">{u.userId || u._id}</p>
                        </div>
                        <button
                          onClick={() => handleSendFriendRequest(u.userId || u._id)}
                          className="px-3 py-1 bg-rose-500 hover:bg-rose-600 text-white text-xs rounded-lg transition-colors"
                        >
                          Add
                        </button>
                      </div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              {searchError && (
                <p className="mt-2 text-xs text-rose-400">{searchError}</p>
              )}
            </div>

            {/* Friend Requests */}
            {friendRequests.length > 0 && (
              <div className="p-4 border-b border-white/10">
                <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                  <i className="ri-user-follow-line text-green-400"></i>
                  Friend Requests ({friendRequests.length})
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {friendRequests.map((request) => (
                    <div
                      key={request.sender._id || request.sender.userId}
                      className="bg-white/5 rounded-lg p-3"
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <img
                          src={request.sender.profilePicture ? `${API_BASE}/uploads/${request.sender.profilePicture}` : (request.sender.gender === 'female' ? femaleAvatar : maleAvatar)}
                          alt={request.sender.name || request.sender.username}
                          className="w-10 h-10 rounded-full object-cover"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-medium truncate">{request.sender.name || request.sender.username}</p>
                          <p className="text-gray-400 text-xs">{formatDateTime12Hour(request.createdAt)}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleAcceptRequest(request.sender.userId || request.sender._id)}
                          className="flex-1 px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white text-xs rounded-lg transition-colors"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => handleRejectRequest(request.sender.userId || request.sender._id)}
                          className="flex-1 px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-xs rounded-lg transition-colors"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friends List */}
            <div className="p-4">
              {friends.length === 0 ? (
                <div className="text-center py-8 sm:py-12">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-3 sm:mb-4 bg-white/5 rounded-full flex items-center justify-center">
                    <i className="ri-user-add-line text-3xl sm:text-4xl text-gray-500"></i>
                  </div>
                  <p className="text-gray-400 text-sm mb-2">No friends yet</p>
                  <p className="text-gray-500 text-xs">Search and add friends to play together!</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[300px] sm:max-h-[calc(100vh-500px)] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent hover:scrollbar-thumb-white/20">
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
                        <div className="relative bg-white/5 hover:bg-white/10 rounded-lg sm:rounded-xl p-3 sm:p-4 backdrop-blur-sm transition-colors duration-300 border border-white/5 hover:border-rose-500/20">
                          <div className="flex items-center gap-3 sm:gap-4">
                            <div className="relative shrink-0">
                              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-white/10 overflow-hidden">
                                <img
                                  src={friend.profilePicture ? `${API_BASE}/uploads/${friend.profilePicture}` : (friend.gender === 'female' ? femaleAvatar : maleAvatar)}
                                  alt={friend.name || friend.username || friend.userId}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <span className={`absolute bottom-0 right-0 w-3 h-3 sm:w-4 sm:h-4 rounded-full border-2 border-black/50 shadow-lg
                                ${friend.status === 'online' ? 'bg-green-500' :
                                  friend.status === 'away' ? 'bg-yellow-500' : 'bg-gray-500'}`}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-0.5">
                                <h3 className="text-white font-medium text-sm sm:text-base truncate">
                                  {friend.name || friend.username || friend.userId}
                                </h3>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ring-2 ring-inset ${friend.status === 'online' ? 'ring-green-500/20 bg-green-500' :
                                  friend.status === 'away' ? 'ring-yellow-500/20 bg-yellow-500' : 'ring-gray-500/20 bg-gray-500'}`}
                                />
                                <p className="text-gray-400 text-xs sm:text-sm">
                                  {friend.status === 'online' ? 'Active now' : friend.lastSeen}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 sm:gap-2">
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => handleInvite(friend)}
                                className={`p-1.5 sm:p-2 rounded-full transition-colors duration-300 ${friend.status === 'online'
                                  ? 'bg-green-500/10 text-green-500 hover:bg-green-500/20'
                                  : friend.status === 'away'
                                    ? 'bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20'
                                    : 'bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'
                                  }`}
                              >
                                <i className="ri-user-add-line text-sm sm:text-base"></i>
                              </motion.button>
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                className="p-1.5 sm:p-2 rounded-full bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-colors duration-300"
                              >
                                <i className="ri-message-3-line text-sm sm:text-base"></i>
                              </motion.button>
                              <div className="relative">
                                <motion.button
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  onClick={(e) => { e.stopPropagation(); toggleMenu(friend.userId || friend._id, e); }}
                                  className="p-1.5 sm:p-2 rounded-full bg-white/5 text-gray-400 hover:bg-white/10 transition-colors duration-300"
                                >
                                  <i className="ri-more-fill text-sm sm:text-base"></i>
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
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-20 right-4 bg-linear-to-r from-gray-900 to-black text-white px-6 py-3 rounded-xl shadow-2xl backdrop-blur-md z-9999 border border-white/10 max-w-sm"
          >
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse"></div>
              <span className="text-sm font-medium">{notificationMessage}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Game Invite Modal */}
      <AnimatePresence>
        {gameInvite && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setGameInvite(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-linear-to-br from-gray-900 to-gray-800 rounded-2xl p-6 sm:p-8 max-w-md w-full border border-gray-700 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center mb-6">
                <div className="w-16 h-16 mx-auto mb-4 bg-linear-to-br from-amber-500 to-orange-600 rounded-full flex items-center justify-center shadow-lg shadow-amber-500/30">
                  <i className="ri-gamepad-line text-3xl text-white"></i>
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">Game Invitation!</h3>
                <p className="text-gray-300">
                  <span className="font-semibold text-amber-400">{gameInvite.inviterName}</span> invited you to play Tic Tac Toe
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => {
                    createOrJoinRoom(gameInvite.roomId);
                    setGameInvite(null);
                  }}
                  className="flex-1 px-6 py-3 bg-linear-to-r from-green-500 to-emerald-600 text-white rounded-xl font-semibold hover:from-green-600 hover:to-emerald-700 transition-all shadow-lg flex items-center justify-center gap-2"
                >
                  <i className="ri-check-line text-xl"></i>
                  Accept & Join
                </button>
                <button
                  onClick={() => setGameInvite(null)}
                  className="flex-1 px-6 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
                >
                  <i className="ri-close-line text-xl"></i>
                  Decline
                </button>
              </div>

              <p className="text-gray-500 text-xs text-center mt-4">
                This invitation will expire in 30 seconds
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default Drawing;