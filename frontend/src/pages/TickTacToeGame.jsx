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
import { API_BASE, FRIENDS_API, SOCKET_URL } from '../config/api';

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

const TickTacToeGame = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);
  const boardRef = useRef(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [hoverBoard, setHoverBoard] = useState(false);
  const [opponentCursor, setOpponentCursor] = useState(null);
  // Waiting overlay theme (red or blue), picked randomly when waiting starts
  const [waitingTheme, setWaitingTheme] = useState('blue');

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

  // TicTacToe game state
  const [gameMode, setGameMode] = useState('single'); // 'single' or 'multi'
  const [tttRoomId, setTttRoomId] = useState('');
  const [playersInRoom, setPlayersInRoom] = useState([]);
  const [board, setBoard] = useState(Array(9).fill(null));
  const [turn, setTurn] = useState('X');
  const [scores, setScores] = useState({ X: 0, O: 0 });
  const [finishedGame, setFinishedGame] = useState(false);
  const [winner, setWinner] = useState(null);
  const [winnerLine, setWinnerLine] = useState(null);
  const [playerSymbol, setPlayerSymbol] = useState(null); // 'X' or 'O' when in a multi room
  const [showExitGame, setShowExitGame] = useState(false);

  // Helper to read auth token from common keys
  // Since this app doesn't use JWT tokens, we'll use userId as the auth identifier
  const getAuthToken = useCallback(() => {
    return user?.userId || '';
  }, [user]);

  const checkWinner = (bd) => {
    const lines = [
      [0,1,2],[3,4,5],[6,7,8],
      [0,3,6],[1,4,7],[2,5,8],
      [0,4,8],[2,4,6]
    ];
    for (const [a,b,c] of lines) {
      if (bd[a] && bd[a] === bd[b] && bd[a] === bd[c]) return { winner: bd[a], line: [a, b, c] };
    }
    return { winner: null, line: null };
  };

  // Check authentication on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !user?.userId) {
      console.warn('[Auth] No authentication found, user must login');
      // Allow viewing but show warning for multiplayer
    }
  }, [user]);

  // Pick a random theme (red/blue) whenever we're waiting for opponent's turn
  useEffect(() => {
    const isWaiting = gameMode === 'multi' && playerSymbol && playerSymbol !== turn;
    if (isWaiting) {
      setWaitingTheme(Math.random() < 0.5 ? 'red' : 'blue');
    }
  }, [gameMode, playerSymbol, turn]);

  const waitingGradient = useMemo(() => {
    return waitingTheme === 'red'
      ? 'linear-gradient(135deg, rgba(244,63,94,0.6), rgba(239,68,68,0.6), rgba(220,38,38,0.6))'
      : 'linear-gradient(135deg, rgba(59,130,246,0.6), rgba(37,99,235,0.6), rgba(29,78,216,0.6))';
  }, [waitingTheme]);

  // Game socket listeners (separate from friend/socket listeners)
  useEffect(() => {
    const onRoomUpdate = (room) => {
      console.debug('[TTT] roomUpdate received', room);
      setPlayersInRoom(room.players || []);
      setBoard(room.board || Array(9).fill(null));
      setTurn(room.turn || 'X');
      setScores(room.scores || { X:0, O:0 });
      setFinishedGame(!!room.finished);
      setWinner(null);
      // If server provides assigned symbols for players, capture current player's symbol
      try {
        const mySymbol = (room.players || []).find(p => p.id === user?.userId)?.symbol || null;
        setPlayerSymbol(mySymbol);
        console.debug('[TTT] My symbol:', mySymbol);
      } catch (e) {
        setPlayerSymbol(null);
      }
    };

    const onGameEnd = ({ winner, board: b, scores: s }) => {
      setBoard(b);
      setScores(s);
      setFinishedGame(true);
      setWinner(winner);
      setShowExitGame(true);
      
      // Show winner message with player name in multiplayer
      if (winner) {
        if (gameMode === 'multi' && playersInRoom.length > 0) {
          const winnerPlayer = playersInRoom.find(p => p.symbol === winner);
          const winnerName = winnerPlayer?.name || winner;
          showNotificationMessage(`🎉 ${winnerName} (${winner}) wins!`);
        } else {
          showNotificationMessage(`🎉 ${winner} wins!`);
        }
      } else {
        showNotificationMessage("It's a draw!");
      }
    };

    const onOpponentCursor = ({ x, y, userId, name }) => {
      setOpponentCursor({ x, y, userId, name, timestamp: Date.now() });
    };

    const onPlayerDisconnected = ({ userId, message }) => {
      showNotificationMessage(message || 'Opponent disconnected');
      setOpponentCursor(null);
    };

    socket.on('roomUpdate', onRoomUpdate);
    socket.on('gameEnd', onGameEnd);
    socket.on('opponentCursor', onOpponentCursor);
    socket.on('playerDisconnected', onPlayerDisconnected);

    return () => {
      socket.off('roomUpdate', onRoomUpdate);
      socket.off('gameEnd', onGameEnd);
      socket.off('opponentCursor', onOpponentCursor);
      socket.off('playerDisconnected', onPlayerDisconnected);
    };
  }, [user?.userId]);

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

  // --- TicTacToe action handlers ---
  const startSingleGame = () => {
    setGameMode('single');
    setBoard(Array(9).fill(null));
    setTurn('X');
    setFinishedGame(false);
    setWinner(null);
    setPlayerSymbol(null);
    setTttRoomId('');
    setPlayersInRoom([]);
  };

  const createOrJoinRoom = (roomIdInput) => {
    if (!roomIdInput || !roomIdInput.trim()) {
      showNotificationMessage('Please enter a valid room id');
      return;
    }
    
    // Check if user is logged in
    if (!user || !user.userId) {
      showNotificationMessage('Please login to play multiplayer games');
      // Redirect to login page after 2 seconds
      setTimeout(() => {
        navigate('/login');
      }, 2000);
      return;
    }
    
    const roomId = roomIdInput.trim();
    setTttRoomId(roomId);
    setIsJoiningRoom(true);
    
    // No token check needed - this app uses userId for auth
    // Token check removed since backend doesn't use JWT

    const emitJoin = () => {
      socket.emit('joinRoom', { 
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
        // room update will arrive via 'roomUpdate'
        setGameMode('multi');
        showNotificationMessage(`Joined room ${roomId}`);
      });
    };

    // Check if socket is connected, if not wait for it
    if (!socket.connected) {
      console.log('[TicTacToe] Socket not connected, waiting for connection...');
      showNotificationMessage('Connecting to game server...');
      
      const onConnect = () => {
        console.log('[TTT] Socket connected, now joining room');
        emitJoin();
        socket.off('connect', onConnect);
      };
      
      socket.once('connect', onConnect);
      
      // Fallback timeout if connection takes too long
      setTimeout(() => {
        if (!socket.connected) {
          setIsJoiningRoom(false);
          showNotificationMessage('Unable to connect to game server. Please refresh the page.');
          socket.off('connect', onConnect);
        }
      }, 5000);
    } else {
      // Socket already connected, join immediately
      emitJoin();
    }
  };

  const generateRoomId = () => {
    // Check if user is logged in first
    if (!user || !user.userId) {
      showNotificationMessage('Please login to create a room');
      setTimeout(() => {
        navigate('/login');
      }, 2000);
      return;
    }

    // Use secure UUID when available, otherwise fallback to a random string
    let id = '';
    try {
      if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        id = crypto.randomUUID();
      } else if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
        id = window.crypto.randomUUID();
      } else {
        id = 'r_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
      }
    } catch (e) {
      id = 'r_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
    }

    setTttRoomId(id);
    showNotificationMessage('Room ID generated. Creating room...');
    
    // Automatically join the room after generating the ID
    // This ensures the room exists on the server when you share the ID
    createOrJoinRoom(id);
  };

  const copyRoomId = async () => {
    if (!tttRoomId) {
      showNotificationMessage('No Room ID to copy');
      return;
    }
    try {
      if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(tttRoomId);
      } else {
        // fallback
        const ta = document.createElement('textarea');
        ta.value = tttRoomId;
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

  const handleTttCellClick = (index) => {
    if (finishedGame) return;
    // Single player on same screen (local two-player)
    if (gameMode === 'single') {
      if (board[index]) return;
      const newBoard = [...board];
      newBoard[index] = turn;
      setBoard(newBoard);
      const { winner: w, line } = checkWinner(newBoard);
      if (w) {
        setWinner(w);
        setWinnerLine(line);
        setScores(prev => ({ ...prev, [w]: (prev[w] || 0) + 1 }));
        setFinishedGame(true);
        setShowExitGame(true);
        showNotificationMessage(`🎉 ${w} wins!`);
        return;
      }
      // toggle turn
      setTurn(prev => (prev === 'X' ? 'O' : 'X'));
      return;
    }

    // Multiplayer: only allow clicks if assigned symbol matches the current turn
    if (gameMode === 'multi') {
      if (!playerSymbol) {
        showNotificationMessage('Waiting for opponent or symbol assignment');
        return;
      }
      if (playerSymbol !== turn) {
        showNotificationMessage("Not your turn");
        return;
      }
      if (board[index]) return;
      // Emit the move to server
      socket.emit('makeMove', { roomId: tttRoomId, index, symbol: playerSymbol }, (res) => {
        if (res?.error) {
          showNotificationMessage(res.error || 'Move rejected');
        }
        // successful move will be reflected via 'roomUpdate' or 'gameEnd'
      });
    }
  };

  const handleTttRestart = () => {
    if (gameMode === 'single') {
      setBoard(Array(9).fill(null));
      setTurn('X');
      setFinishedGame(false);
      setWinner(null);
      setWinnerLine(null);
      setShowExitGame(false);
      return;
    }
    if (gameMode === 'multi') {
      if (!tttRoomId) return;
      socket.emit('restartGame', { roomId: tttRoomId }, (res) => {
        if (res?.error) showNotificationMessage(res.error || 'Restart failed');
        else {
          setFinishedGame(false);
          setWinner(null);
          setWinnerLine(null);
          setShowExitGame(false);
        }
      });
    }
  };

  // Handle mouse move on board to share cursor position
  const handleBoardMouseMove = (e) => {
    if (!boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setMousePos({ x, y });

    // Share cursor position in multiplayer
    if (gameMode === 'multi' && tttRoomId && socket.connected) {
      socket.emit('cursorMove', {
        roomId: tttRoomId,
        x: (x / rect.width) * 100, // percentage
        y: (y / rect.height) * 100,
        userId: user.userId,
        name: user.name
      });
    }
  };

  const handleTttExit = () => {
    // In multi, notify server that player exits
    if (gameMode === 'multi' && tttRoomId) {
      // If game finished, allow kicking opponent instead of leaving
      if (finishedGame) {
        const opponent = playersInRoom.find(p => p.id !== user?.userId);
        if (opponent) {
          socket.emit('exitGame', { roomId: tttRoomId, userId: user?.userId, targetId: opponent.id }, (res) => {
            // server will handle kick and emit updates
            setTttRoomId('');
            setPlayersInRoom([]);
            setPlayerSymbol(null);
            setGameMode('single');
            setBoard(Array(9).fill(null));
            setTurn('X');
            setFinishedGame(false);
            setWinner(null);
            setWinnerLine(null);
            setShowExitGame(false);
            if (res?.error) showNotificationMessage(res.error || 'Opponent removed');
          });
          return;
        }
      }
      // If not finished, prevent exit (as per requirement)
      showNotificationMessage('You can only exit (kick opponent) after the game has finished');
      return;
    }
    // Single player exit simply resets
    setBoard(Array(9).fill(null));
    setTurn('X');
    setFinishedGame(false);
    setWinner(null);
    setWinnerLine(null);
    setShowExitGame(false);
    setTttRoomId('');
    setPlayersInRoom([]);
    setPlayerSymbol(null);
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
          {/* TicTacToe Game Section */}
          <motion.div
            variants={itemVariants}
            className="bg-gray-900/60 backdrop-blur-xl border border-gray-700/30 rounded-xl sm:rounded-2xl p-4 sm:p-6 md:p-8 mb-4 sm:mb-6 lg:mb-8"
          >
            <h2 className="text-xl sm:text-2xl font-bold text-white mb-3 sm:mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <span className="flex items-center gap-2 sm:gap-3">
                <div className="w-8 h-8 sm:w-10 sm:h-10 bg-linear-to-br from-amber-500 to-orange-600 rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg shadow-amber-500/30">
                  <FaPlay className="text-white text-sm sm:text-lg" />
                </div>
                <span className="tracking-tight bg-clip-text text-transparent bg-linear-to-r from-amber-400 to-orange-500">Tic Tac Toe</span>
                <span className="text-xs sm:text-sm text-gray-400">— Multiplayer</span>
              </span>
              <span className="text-xs sm:text-sm px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/5 backdrop-blur-sm border border-white/10 self-start sm:self-auto">
                Mode: <span className="font-bold text-amber-400">{gameMode === 'single' ? 'Local' : 'Online'}</span>
              </span>
            </h2>

            {/* Players Display */}
            {gameMode === 'multi' && playersInRoom.length > 0 && (
              <div className="mb-3 sm:mb-4 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {playersInRoom.map((player, idx) => {
                  const isMe = player.id === user?.userId;
                  const isActive = player.symbol === turn;
                  return (
                    <motion.div
                      key={player.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className={`relative p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all duration-300 ${
                        isActive 
                          ? player.symbol === 'X' 
                            ? 'bg-rose-500/10 border-rose-500 shadow-lg shadow-rose-500/20' 
                            : 'bg-blue-500/10 border-blue-500 shadow-lg shadow-blue-500/20'
                          : 'bg-white/5 border-white/10'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          className="absolute inset-0 rounded-xl sm:rounded-2xl"
                          animate={{ 
                            boxShadow: [
                              `0 0 20px ${player.symbol === 'X' ? 'rgba(244, 63, 94, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`,
                              `0 0 40px ${player.symbol === 'X' ? 'rgba(244, 63, 94, 0.5)' : 'rgba(59, 130, 246, 0.5)'}`,
                              `0 0 20px ${player.symbol === 'X' ? 'rgba(244, 63, 94, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`
                            ]
                          }}
                          transition={{ duration: 1.5, repeat: Infinity }}
                        />
                      )}
                      <div className="relative flex items-center gap-2 sm:gap-3">
                        <div className="relative">
                          <img
                            src={player.avatar ? `${API_BASE}/uploads/${player.avatar}` : (player.gender === 'female' ? femaleAvatar : maleAvatar)}
                            alt={player.name}
                            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-white/20 object-cover"
                          />
                          <div className={`absolute -bottom-1 -right-1 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-white font-bold text-xs sm:text-sm shadow-lg ${
                            player.symbol === 'X' ? 'bg-rose-500' : 'bg-blue-500'
                          }`}>
                            {player.symbol}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-white font-semibold text-sm truncate flex items-center gap-2">
                            {player.name}
                            {isMe && <span className="text-xs text-amber-400">(You)</span>}
                          </p>
                          <p className="text-gray-400 text-xs">
                            {isActive ? '🎮 Playing...' : '⏳ Waiting...'}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
                {playersInRoom.length === 1 && (
                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 border-dashed border-white/20 bg-white/5 flex items-center justify-center">
                    <div className="text-center">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 mx-auto mb-2 rounded-full bg-white/10 flex items-center justify-center">
                        <i className="ri-user-add-line text-xl sm:text-2xl text-gray-400"></i>
                      </div>
                      <p className="text-gray-400 text-xs">Waiting for opponent...</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Scores and info */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-3 sm:mb-4 gap-3">
              <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto">
                <div className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-full flex-1 sm:flex-initial ${turn === 'X' ? 'bg-rose-600/20 ring-rose-500/20' : 'bg-white/5'}`}>
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-rose-500 flex items-center justify-center text-white font-bold text-sm sm:text-base">X</div>
                  <div className="text-sm text-gray-300">{scores.X}</div>
                </div>
                <div className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 rounded-full flex-1 sm:flex-initial ${turn === 'O' ? 'bg-blue-600/20 ring-blue-500/20' : 'bg-white/5'}`}>
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-sm sm:text-base">O</div>
                  <div className="text-sm text-gray-300">{scores.O}</div>
                </div>
              </div>
              <div className="text-left sm:text-right text-xs sm:text-sm text-gray-300 w-full sm:w-auto">
                <div className="mb-1">Your symbol: <span className="font-semibold text-white">{playerSymbol || (gameMode === 'single' ? 'X/O' : '—')}</span></div>
                <div>Turn: <span className="font-semibold text-white">{turn}</span></div>
              </div>
            </div>

            {/* Room join input for multiplayer */}
            <div className="flex flex-wrap gap-2 sm:gap-3 mb-3 sm:mb-4">
              <input
                value={tttRoomId}
                onChange={(e) => setTttRoomId(e.target.value)}
                placeholder="Room ID"
                className="flex-1 min-w-[150px] bg-black/20 text-white rounded-lg sm:rounded-xl px-3 sm:px-4 py-2 text-sm outline-none"
                disabled={isJoiningRoom}
              />
              <button
                onClick={() => createOrJoinRoom(tttRoomId)}
                className="px-3 sm:px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg sm:rounded-xl text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                disabled={isJoiningRoom || !tttRoomId}
              >
                {isJoiningRoom ? (
                  <>
                    <i className="ri-loader-4-line animate-spin"></i>
                    <span>Joining...</span>
                  </>
                ) : (
                  'Join'
                )}
              </button>
              <button
                onClick={generateRoomId}
                className="px-3 sm:px-4 py-2 bg-emerald-600 text-white rounded-lg sm:rounded-xl flex items-center gap-2 text-sm font-medium hover:bg-emerald-700"
                disabled={isJoiningRoom}
              >
                <FaRandom />
                <span className="hidden xs:inline">Generate</span>
              </button>
              <button
                onClick={copyRoomId}
                className="px-3 sm:px-4 py-2 bg-slate-700 text-white rounded-lg sm:rounded-xl flex items-center gap-2 text-sm font-medium hover:bg-slate-600"
                title="Copy Room ID"
                disabled={isJoiningRoom}
              >
                <FaCopy />
                <span className="hidden xs:inline">Copy</span>
              </button>
              <button
                onClick={startSingleGame}
                className="px-3 sm:px-4 py-2 bg-gray-700 text-white rounded-lg sm:rounded-xl text-sm font-medium hover:bg-gray-600"
                disabled={isJoiningRoom}
              >
                Single
              </button>
            </div>

            {/* Board */}
            <div
              ref={boardRef}
              className="relative mx-auto mb-3 sm:mb-4"
              onMouseMove={handleBoardMouseMove}
              onMouseEnter={() => setHoverBoard(true)}
              onMouseLeave={() => setHoverBoard(false)}
            >
              {/* Winner Overlay */}
              <AnimatePresence>
                {finishedGame && winner && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none"
                  >
                    <motion.div
                      animate={{
                        scale: [1, 1.05, 1],
                        rotate: [0, 2, -2, 0]
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                      className={`relative ${
                        winner === 'X'
                          ? 'bg-linear-to-br from-rose-500 to-rose-700'
                          : 'bg-linear-to-br from-blue-500 to-blue-700'
                      } text-white px-8 py-6 rounded-3xl shadow-2xl border-4 border-white/30 backdrop-blur-xl`}
                    >
                      {/* Celebration particles */}
                      <div className="absolute inset-0 overflow-hidden rounded-3xl">
                        {[...Array(12)].map((_, i) => (
                          <motion.div
                            key={i}
                            className="absolute w-2 h-2 bg-white/60 rounded-full"
                            initial={{
                              x: '50%',
                              y: '50%',
                              scale: 0,
                              opacity: 1
                            }}
                            animate={{
                              x: `${50 + (Math.cos(i * 30 * Math.PI / 180) * 100)}%`,
                              y: `${50 + (Math.sin(i * 30 * Math.PI / 180) * 100)}%`,
                              scale: [0, 1.5, 0],
                              opacity: [1, 0.8, 0]
                            }}
                            transition={{
                              duration: 1.5,
                              repeat: Infinity,
                              delay: i * 0.1,
                              ease: "easeOut"
                            }}
                          />
                        ))}
                      </div>
                      
                      {/* Winner content */}
                      <div className="relative z-10 text-center">
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                          className="text-6xl sm:text-7xl font-black mb-2"
                        >
                          🎉
                        </motion.div>
                        <motion.div
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.3 }}
                          className="text-3xl sm:text-4xl font-black tracking-wide mb-1"
                        >
                          {winner} WINS!
                        </motion.div>
                        {gameMode === 'multi' && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.4 }}
                            className="text-lg sm:text-xl font-semibold text-white/90"
                          >
                            {playersInRoom.find(p => p.symbol === winner)?.name || 'Player'}
                          </motion.div>
                        )}
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-3 gap-2 sm:gap-3 max-w-[320px] sm:max-w-md mx-auto">
                {board.map((cell, idx) => {
                  const disabledOverlay = gameMode === 'multi' && playerSymbol && playerSymbol !== turn;
                  const isWinnerCell = winner && winnerLine?.includes(idx);
                  return (
                    <motion.button
                      key={idx}
                      onClick={() => handleTttCellClick(idx)}
                      whileTap={{ scale: 0.96 }}
                      whileHover={{ scale: disabledOverlay ? 1 : 1.03 }}
                      layout
                      className={`w-[100px] h-[100px] sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-xl sm:rounded-2xl text-white text-3xl sm:text-4xl flex items-center justify-center shadow-lg transition-all relative overflow-hidden ${
                        isWinnerCell 
                          ? cell === 'X' 
                            ? 'bg-linear-to-br from-rose-500/40 to-rose-600/30 border-2 border-rose-400 shadow-rose-500/50' 
                            : 'bg-linear-to-br from-blue-500/40 to-blue-600/30 border-2 border-blue-400 shadow-blue-500/50'
                          : 'bg-linear-to-br from-black/30 via-gray-900/40 to-black/30 border border-gray-700/50 hover:border-gray-600/70'
                      } ${disabledOverlay ? 'opacity-70' : ''}`}
                      style={{ cursor: disabledOverlay ? 'not-allowed' : 'pointer' }}
                    >
                      {/* Subtle gradient overlay */}
                      <div className="absolute inset-0 bg-linear-to-t from-white/5 to-transparent pointer-events-none" />
                      
                      {/* Winner glow effect */}
                      {isWinnerCell && (
                        <motion.div
                          className={`absolute inset-0 rounded-xl sm:rounded-2xl ${
                            cell === 'X' ? 'bg-rose-500/20' : 'bg-blue-500/20'
                          }`}
                          animate={{
                            opacity: [0.3, 0.7, 0.3],
                          }}
                          transition={{ duration: 1.5, repeat: Infinity }}
                        />
                      )}

                      <AnimatePresence>
                        {cell && (
                          <motion.span
                            key={cell + '_' + idx}
                            initial={{ scale: 0, rotate: -10, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 700, damping: 20 }}
                            className={`font-extrabold relative z-10 ${
                              cell === 'X' 
                                ? 'text-rose-400 drop-shadow-[0_0_15px_rgba(244,63,94,0.8)]' 
                                : 'text-blue-400 drop-shadow-[0_0_15px_rgba(59,130,246,0.8)]'
                            }`}
                          >
                            {cell}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>
                  );
                })}
              </div>

              {/* Turn overlay to block interaction when not player's turn */}
              {gameMode === 'multi' && playerSymbol && playerSymbol !== turn && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="absolute inset-0 flex items-center justify-center z-20"
                >
                  {/* Animated gradient background (random red/blue theme, fast movement) */}
                  <motion.div
                    className="absolute inset-0 rounded-xl pointer-events-none"
                    style={{
                      background: waitingGradient,
                      backgroundSize: '400% 400%'
                    }}
                    animate={{
                      backgroundPosition: ['0% 50%', '100% 50%', '0% 50%']
                    }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                  />
                  {/* Subtle dark overlay for readability */}
                  <div className="absolute inset-0 rounded-xl bg-black/30 backdrop-blur-sm pointer-events-none" />

                  {/* Floating dots around the message */}
                  {[...Array(8)].map((_, i) => {
                    const angle = (i * 45) * Math.PI / 180;
                    const radius = 100;
                    return (
                      <motion.div
                        key={i}
                        className="absolute w-2 h-2 bg-linear-to-br from-blue-400 to-purple-500 rounded-full"
                        style={{
                          left: '50%',
                          top: '50%',
                        }}
                        animate={{
                          x: Math.cos(angle + (Date.now() / 1000)) * radius,
                          y: Math.sin(angle + (Date.now() / 1000)) * radius,
                          scale: [0.8, 1.2, 0.8],
                          opacity: [0.3, 1, 0.3]
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut",
                          delay: i * 0.1
                        }}
                      />
                    );
                  })}
                  
                  {/* Main message card */}
                  <motion.div 
                    className="relative z-10 bg-linear-to-br from-gray-900 via-gray-800 to-black text-white px-6 sm:px-8 py-4 sm:py-5 rounded-2xl sm:rounded-3xl shadow-2xl backdrop-blur-xl border-2 border-white/20 text-center max-w-sm"
                    animate={{
                      y: [-5, 5, -5],
                    }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  >
                    {/* Glowing top accent */}
                    <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-32 h-1 bg-linear-to-r from-transparent via-blue-400 to-transparent rounded-full" />
                    
                    {/* Animated game icon */}
                    <motion.div
                      className="text-5xl mb-3 relative"
                      animate={{
                        scale: [1, 1.1, 1],
                      }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                    >
                      🕹️
                    </motion.div>
                    
                    {/* Player name with gradient */}
                    <motion.div 
                      className="text-xl sm:text-2xl font-bold bg-clip-text text-transparent bg-linear-to-r from-blue-400 via-purple-400 to-pink-400 mb-2"
                      animate={{
                        backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'],
                      }}
                      transition={{
                        duration: 3,
                        repeat: Infinity,
                        ease: "linear"
                      }}
                      style={{
                        backgroundSize: '200% 200%'
                      }}
                    >
                      {playersInRoom.find(p => p.id !== user?.userId)?.name || 'Opponent'}
                    </motion.div>
                    
                    {/* Main message text */}
                    <div className="text-sm sm:text-base font-medium text-gray-300 mb-1">
                      is making a move
                    </div>
                    
                    {/* Secondary message */}
                    <div className="text-xs sm:text-sm text-gray-400 font-light">
                      Please wait for your turn
                    </div>
                    
                    {/* Animated chess clock icon */}
                    <motion.div
                      className="mt-3 text-2xl"
                      animate={{
                        rotate: [0, 10, 0, -10, 0],
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                    >
                      ⏱️
                    </motion.div>
                    
                    {/* Bottom glow */}
                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-40 h-1 bg-linear-to-r from-transparent via-purple-400 to-transparent rounded-full blur-sm" />
                  </motion.div>
                </motion.div>
              )}

              {/* Local player cursor badge */}
              {hoverBoard && gameMode === 'multi' && (
                <motion.div
                  className="pointer-events-none absolute z-20 hidden sm:block"
                  style={{ left: mousePos.x + 12, top: mousePos.y + 12 }}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.15 }}
                >
                  <div className="bg-linear-to-r from-amber-500 to-orange-500 text-white text-xs font-medium px-3 py-1.5 rounded-full shadow-lg backdrop-blur-md border border-white/20 flex items-center gap-2">
                    <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                    {user.name}
                  </div>
                </motion.div>
              )}

              {/* Opponent cursor */}
              {gameMode === 'multi' && opponentCursor && boardRef.current && (
                <motion.div
                  className="pointer-events-none absolute z-20 hidden sm:block"
                  style={{
                    left: `${opponentCursor.x}%`,
                    top: `${opponentCursor.y}%`,
                  }}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.15 }}
                >
                  <div className="relative">
                    {/* Cursor pointer visual */}
                    <svg width="24" height="24" viewBox="0 0 24 24" className="drop-shadow-lg">
                      <path
                        d="M5.5 3.5L16.5 12L11 13L8 19.5L5.5 3.5Z"
                        fill="#3B82F6"
                        stroke="white"
                        strokeWidth="1.5"
                      />
                    </svg>
                    {/* Name badge */}
                    <div className="absolute left-6 top-0 bg-linear-to-r from-blue-500 to-blue-600 text-white text-xs font-medium px-3 py-1.5 rounded-full shadow-lg backdrop-blur-md border border-white/20 whitespace-nowrap flex items-center gap-2">
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                      {opponentCursor.name}
                    </div>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Buttons */}
            <div className="flex items-center justify-center gap-3 sm:gap-4 flex-wrap">
              <button
                onClick={handleTttRestart}
                className="flex items-center gap-2 px-4 sm:px-5 py-2 bg-linear-to-r from-indigo-600 to-blue-500 text-white rounded-xl sm:rounded-2xl shadow-lg hover:scale-[1.02] transition-transform text-sm sm:text-base"
              >
                <FaRedo />
                <span>Restart</span>
              </button>
              <button
                onClick={handleTttExit}
                className={`flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl sm:rounded-2xl text-sm sm:text-base ${gameMode === 'multi' ? (finishedGame ? 'bg-linear-to-r from-red-600 to-rose-500 text-white shadow-lg' : 'bg-red-900/20 text-white/60 cursor-not-allowed') : 'bg-linear-to-r from-red-600 to-rose-500 text-white shadow-lg'}`}
                disabled={gameMode === 'multi' && !finishedGame}
              >
                <FaSignOutAlt />
                <span>Exit</span>
              </button>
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

export default TickTacToeGame;