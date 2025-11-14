import React, { useEffect, useMemo, useState, useRef, useCallback } from "react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
import { io } from "socket.io-client";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { useStoredUser } from "../hooks/useStoredUser";
import {
  RiUserAddLine,
  RiSearchLine,
  RiGroupLine,
  RiMore2Fill,
  RiDeleteBinLine,
  RiSendPlane2Line,
  RiAttachmentLine,
  RiImageLine,
  RiCheckLine,
  RiCloseLine,
  RiPencilLine,
  RiSettings3Line,
} from "react-icons/ri";
import FriendListItem from "../components/FriendListItem";
import { API_BASE, FRIENDS_API, SOCKET_URL, DICEBEAR_API, BACKEND_BASE_URL } from "../config/api";
import maleAvatar from "../assets/male_avatar.png";
import femaleAvatar from "../assets/female_avatar.png";

/**
 * ChatApp.jsx
 *
 * Put this file in frontend/src/pages/ChatApp.jsx
 *
 * Notes:
 * - Real-time chat using Socket.IO (same server as games/drawing).
 * - Conversations are per-friend DMs (convId is derived from two userIds).
 */

/* ---------------------------
   Utilities & mock data
   --------------------------- */
// const nowISO = () => new Date().toISOString();

// Deterministic DM conversation id
const makeConvId = (a, b) => {
  if (!a || !b) return null;
  const [x, y] = [String(a), String(b)].sort();
  return `dm_${x}_${y}`;
};

/* ---------------------------
   Small helper components
   --------------------------- */
const Avatar = ({ seed, size = 40, online = false, className = "", profilePicture = null, gender = null }) => {
  // Use real profile picture if available, otherwise fall back to default gender avatar, else dicebear
  let url;
  if (profilePicture) {
    url = `${BACKEND_BASE_URL}/uploads/${profilePicture}`;
  } else if (gender === 'female') {
    url = femaleAvatar;
  } else if (gender === 'male') {
    url = maleAvatar;
  } else {
    url = `${DICEBEAR_API}?seed=${encodeURIComponent(seed || "user")}&backgroundType=transparent`;
  }
  
  return (
    <div className={`relative inline-block ${className}`} style={{ width: size, height: size }}>
      <img 
        src={url} 
        alt="avatar" 
        className="w-full h-full rounded-full object-cover bg-gray-800"
        onError={(e) => {
          // Fallback to gender default, then dicebear if needed
          if (e.currentTarget.src.includes('/uploads/')) {
            if (gender === 'female') {
              e.currentTarget.src = femaleAvatar;
            } else if (gender === 'male') {
              e.currentTarget.src = maleAvatar;
            } else {
              e.currentTarget.src = `${DICEBEAR_API}?seed=${encodeURIComponent(seed || "user")}&backgroundType=transparent`;
            }
          }
        }}
      />
      {online !== null && (
        <span
          className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-gray-900 ${
            online ? "bg-green-400" : "bg-gray-500"
          }`}
        />
      )}
    </div>
  );
};

const formatTime = (iso) => {
  const d = new Date(iso);
  // Force 12-hour format with AM/PM
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

/* ---------------------------
   Main ChatApp component
   --------------------------- */
export default function ChatApp() {
  const navigate = useNavigate();
  const { friendId: friendIdParam } = useParams();
  
  // Current user from localStorage (must be declared first)
  const [user, setUser] = useStoredUser();
  
  // Friends and selection
  const [friends, setFriends] = useState([]);
  const [selectedFriendId, setSelectedFriendId] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [loadingFriends, setLoadingFriends] = useState(false);

  // Messages per conversation
  const [messagesByConv, setMessagesByConv] = useState({}); // { convId: [ {id, from, to, text, time, attachments} ] }
  const [messageText, setMessageText] = useState("");
  const [typingMap, setTypingMap] = useState({}); // { convId: boolean }
  const [attachmentPreview, setAttachmentPreview] = useState(null);
  const [lightbox, setLightbox] = useState(null); // { src, name }
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [query, setQuery] = useState("");
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // Reactions UI state
  const [activeReaction, setActiveReaction] = useState({ id: null, mode: 'quick' }); // {id, mode: 'quick'|'grid'}
  const longPressTimerRef = useRef(null);
  const LONG_PRESS_MS = 500;
  // DM-only UI: no create modal or members panel

  // Refs
  const messageListRef = useRef(null);
  const inputRef = useRef(null);
  const socketRef = useRef(null);

  // Derived
  const usersById = useMemo(() => {
    const map = {};
    map[user?.userId] = { 
      id: user?.userId, 
      name: user?.name || user?.username || 'You',
      profilePicture: user?.profilePicture,
      gender: user?.gender
    };
    friends.forEach((f) => {
      const id = f.userId || f._id;
      map[id] = { 
        id, 
        name: f.name || f.username || id, 
        avatarSeed: f.name || f.username || id,
        profilePicture: f.profilePicture,
        gender: f.gender
      };
    });
    return map;
  }, [user?.userId, user?.name, user?.username, user?.profilePicture, friends]);

  // Sync selection with route param if present
  useEffect(() => {
    if (friendIdParam) {
      setSelectedFriendId(friendIdParam);
    } else {
      // Clear selection when navigating to /chat (no friendId in route)
      setSelectedFriendId(null);
    }
  }, [friendIdParam]);

  const selectedFriend = selectedFriendId ? friends.find(f => String(f.userId || f._id) === String(selectedFriendId)) : null;
  const convId = selectedFriend ? makeConvId(user?.userId, selectedFriendId) : null;

  // Initialize socket and authenticate
  useEffect(() => {
    if (!user?.userId) return;
    const s = io(SOCKET_URL, { autoConnect: false, reconnection: true });
    socketRef.current = s;
    s.connect();
    s.emit('authenticate', { token: user.userId, userId: user.userId }, (res) => {
      if (res?.error) console.error('[Chat] socket auth failed:', res.error);
    });

    // Incoming message
    const onChatMessage = ({ convId: id, message }) => {
      setMessagesByConv(prev => ({ ...prev, [id]: [ ...(prev[id] || []), message ] }));
    };
    // Incoming reaction update
    const onMessageReaction = ({ convId: id, messageId, emoji, userId }) => {
      setMessagesByConv(prev => {
        const arr = prev[id] || [];
        const next = arr.map(m => {
          if (!m || (m.id || m._id) !== messageId) return m;
          const reactions = Array.isArray(m.reactions) ? [...m.reactions] : [];
          // One reaction per user: remove previous reaction by this user
          const filtered = reactions.filter(r => String(r.userId) !== String(userId));
          // Toggle: if same emoji existed for this user, keep removed; else add new
          const existed = reactions.some(r => String(r.userId) === String(userId) && r.emoji === emoji);
          const updated = existed ? filtered : [...filtered, { emoji, userId }];
          return { ...m, reactions: updated };
        });
        return { ...prev, [id]: next };
      });
    };
  const onTyping = ({ convId: id, isTyping }) => {
      // show typing if it's from the other user in current conv
      setTypingMap(prev => ({ ...prev, [id]: !!isTyping }));
      // auto-clear after 3s
      setTimeout(() => setTypingMap(p => ({ ...p, [id]: false })), 3000);
    };
    
    // Presence sync (initial online users list)
    const onPresenceSync = ({ onlineUsers: userIds }) => {
      // Normalize to string IDs for reliable Set lookups
      const ids = Array.isArray(userIds) ? userIds.map((u) => String(u)) : [];
      console.log('[Chat] Received presence sync:', ids);
      setOnlineUsers(new Set(ids));
    };
    
    // User came online
    const onUserOnline = ({ userId }) => {
      const id = String(userId);
      console.log('[Chat] User came online:', id);
      setOnlineUsers(prev => new Set([...prev, id]));
    };
    
    // User went offline
    const onUserOffline = ({ userId }) => {
      const id = String(userId);
      console.log('[Chat] User went offline:', id);
      setOnlineUsers(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    };
    
    s.on('chatMessage', onChatMessage);
  s.on('typing', onTyping);
    s.on('presence:sync', onPresenceSync);
    s.on('user:online', onUserOnline);
    s.on('user:offline', onUserOffline);
  s.on('messageReaction', onMessageReaction);

    return () => {
      s.off('chatMessage', onChatMessage);
      s.off('typing', onTyping);
      s.off('presence:sync', onPresenceSync);
      s.off('user:online', onUserOnline);
      s.off('user:offline', onUserOffline);
      s.off('messageReaction', onMessageReaction);
      try { s.disconnect(); } catch (err) {
        /* ignore disconnect errors */
        console.debug('Socket disconnect error:', err);
      }
    };
  }, [user?.userId]);

  useEffect(() => {
    // auto-scroll to bottom when messages change
    if (!messageListRef.current) return;
    if (isAtBottom) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight + 999;
    }
  }, [convId, messagesByConv[convId]?.length, isAtBottom]);

  // Track scroll to show a scroll-to-bottom button
  useEffect(() => {
    const el = messageListRef.current;
    if (!el) return;
    const onScroll = () => {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      setIsAtBottom(nearBottom);
    };
    el.addEventListener('scroll', onScroll);
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [messageListRef]);

  /* ---------------------------
     Actions
     --------------------------- */
  const sendMessage = async () => {
    if (!user?.userId || !selectedFriend) return;
    const text = messageText.trim();
    const attachments = attachmentPreview ? [attachmentPreview] : [];
    if (!text && attachments.length === 0) return;
    const id = convId;
    try {
      socketRef.current?.emit('sendChatMessage', { convId: id, to: selectedFriendId, text, attachments }, (res) => {
        if (res?.error) console.error('[Chat] send error:', res.error);
      });
      setMessageText('');
      setAttachmentPreview(null);
      setTypingMap(prev => ({ ...prev, [id]: false }));
    } catch (e) {
      console.error('[Chat] send exception:', e);
    }
  };

  const deleteChat = () => {
    if (!convId) return;
    setMessagesByConv(prev => ({ ...prev, [convId]: [] }));
    setShowDeleteConfirm(false);
    setShowOptionsMenu(false);
  };

  // React to a message
  const reactToMessage = (messageId, emoji) => {
    if (!convId || !user?.userId || !messageId) return;
    // Optimistic update
    setMessagesByConv(prev => {
      const arr = prev[convId] || [];
      const next = arr.map(m => {
        if (!m || (m.id || m._id) !== messageId) return m;
        const reactions = Array.isArray(m.reactions) ? [...m.reactions] : [];
        const filtered = reactions.filter(r => String(r.userId) !== String(user.userId));
        const existed = reactions.some(r => String(r.userId) === String(user.userId) && r.emoji === emoji);
        const updated = existed ? filtered : [...filtered, { emoji, userId: user.userId }];
        return { ...m, reactions: updated };
      });
      return { ...prev, [convId]: next };
    });
    socketRef.current?.emit('reactMessage', { convId, messageId, emoji }, (res) => {
      if (res?.error) console.error('[Chat] reactMessage error:', res.error);
    });
    setActiveReaction(null);
  };

  const openReactions = (messageId) => {
    if (!messageId) return;
    setActiveReaction({ id: messageId, mode: 'quick' });
  };

  const cancelLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleLongPressStart = (messageId) => {
    cancelLongPressTimer();
    longPressTimerRef.current = setTimeout(() => openReactions(messageId), LONG_PRESS_MS);
  };

  const handleLongPressEnd = () => {
    cancelLongPressTimer();
  };

  // Group-related actions removed for DM chat

  // Compress images on the client to avoid oversized payloads
  const compressImage = useCallback(async (file, { maxW = 1280, maxH = 1280, quality = 0.85 } = {}) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxW / width, maxH / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve({ name: file.name.replace(/\.[^.]+$/, '.jpg'), dataUrl });
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
  }, []);

  const onAttachFile = async (file) => {
    if (!file) return;
    try {
      // Limit to images only
      if (!file.type.startsWith('image/')) return;
      const preview = await compressImage(file);
      // Guard against overly large strings (> 5MB)
      if (preview.dataUrl.length > 5 * 1024 * 1024) {
        // Re-compress to lower quality if needed
        const smaller = await compressImage(file, { maxW: 1024, maxH: 1024, quality: 0.7 });
        setAttachmentPreview(smaller);
      } else {
        setAttachmentPreview(preview);
      }
    } catch (e) {
      console.warn('[Chat] image compress failed, using original', e);
      const reader = new FileReader();
      reader.onload = () => setAttachmentPreview({ name: file.name, dataUrl: reader.result });
      reader.readAsDataURL(file);
    }
  };

  /* ---------------------------
     Listen for localStorage changes (e.g., when profile picture is updated on Profile page)
     --------------------------- */
  useEffect(() => {
    const handleStorageChange = () => {
      try {
        const storedUser = JSON.parse(localStorage.getItem('user'));
        if (storedUser && storedUser.profilePicture !== user?.profilePicture) {
          setUser(prev => ({ ...prev, profilePicture: storedUser.profilePicture }));
        }
      } catch (e) {
        console.error('[Chat] Failed to sync user profile:', e);
      }
    };

    // Listen for storage events (from other tabs/windows)
    window.addEventListener('storage', handleStorageChange);
    
    // Also check periodically for same-tab updates
    const interval = setInterval(handleStorageChange, 2000);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(interval);
    };
  }, [user?.profilePicture, setUser]);

  /* ---------------------------
     Load friends and derived list
     --------------------------- */
  useEffect(() => {
    const fetchFriends = async () => {
      try {
        setLoadingFriends(true);
        const token = localStorage.getItem('token');
        if (!user?.userId) return;
        const res = await axios.get(`${FRIENDS_API}/friends/friends`, {
          headers: { Authorization: `Bearer ${token}`, 'x-user-id': user.userId }
        });
        console.log('[Chat] Loaded friends:', res.data);
        setFriends(res.data || []);
        if (!selectedFriendId && (res.data || []).length) {
          const firstId = (res.data[0].userId || res.data[0]._id);
          setSelectedFriendId(firstId);
          // Ensure chat panel becomes visible on mobile by syncing the route too
          try {
            navigate(`/chat/${firstId}`);
          } catch (navErr) {
            console.debug('Navigation error:', navErr);
          }
        }
      } catch (e) {
        console.error('[Chat] load friends failed', e?.response?.data || e.message);
      } finally {
        setLoadingFriends(false);
      }
    };
    fetchFriends();
  }, [user?.userId]);

  const filteredFriends = friends.filter((f) => {
    const name = (f.name || f.username || f.userId || f._id || '').toLowerCase();
    return name.includes(query.toLowerCase());
  });

  // When selecting a friend, join chat room and fetch history
  useEffect(() => {
    if (!socketRef.current || !convId) return;
    socketRef.current.emit('joinChat', { convId }, (res) => {
      if (res?.error) console.error('[Chat] joinChat error:', res.error);
      socketRef.current.emit('fetchChatHistory', { convId, limit: 100 }, (hist) => {
        if (hist?.success) {
          setMessagesByConv(prev => ({ ...prev, [convId]: hist.messages || [] }));
        }
      });
    });
  }, [convId]);

  // Auto-scroll to bottom when messages change or chat opens
  useEffect(() => {
    if (messageListRef.current && convId) {
      const scrollContainer = messageListRef.current;
      // Use setTimeout to ensure DOM is updated
      setTimeout(() => {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }, 100);
    }
  }, [messagesByConv[convId]?.length, convId, selectedFriendId]);

  /* ---------------------------
     Render
     --------------------------- */
  return (
  <div className="min-h-screen mt-0 lg:mt-14 bg-linear-to-br from-gray-950 to-gray-900 text-gray-100 lg:p-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[320px_1fr_320px] gap-0 lg:gap-6">
  {/* Sidebar: Friends & DMs */}
        <motion.aside
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className={`bg-gray-900/80 backdrop-blur-xl lg:rounded-2xl border-0 lg:border lg:border-gray-800/80 shadow-2xl p-5 pt-20 lg:pt-5 h-screen lg:h-[80vh] flex flex-col ${selectedFriendId ? 'hidden' : 'block'} lg:flex`}
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-xl font-bold text-white">Messages</h3>
              <p className="text-xs text-gray-400 mt-0.5">
                {friends.filter((f) => onlineUsers.has(String(f.userId || f._id))).length} Online
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-4">
            <div className="relative flex-1">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search friends..."
                className="w-full bg-gray-800/40 placeholder-gray-500 text-sm rounded-lg pl-10 pr-3 py-2 outline-none focus:ring-2 focus:ring-cyan-500/30"
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto space-y-3 pr-2">
            {loadingFriends && (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-xl border border-white/5 bg-white/2 animate-pulse">
                    <div className="w-12 h-12 rounded-full bg-white/10" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="h-3 w-32 bg-white/10 rounded" />
                        <div className="ml-auto h-2 w-10 bg-white/10 rounded" />
                      </div>
                      <div className="mt-2 h-2 w-40 bg-white/10 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!loadingFriends && filteredFriends.length === 0 && (
              <div className="text-sm text-gray-500 mt-6">
                {friends.length === 0
                  ? "No friends yet. Add some to start chatting."
                  : `No matches for "${query}"`}
              </div>
            )}
            {!loadingFriends && filteredFriends.map((f) => {
              const id = f.userId || f._id;
              const selected = String(id) === String(selectedFriendId);
              const name = f.name || f.username || id;
              const idConv = makeConvId(user?.userId, id);
              const conv = messagesByConv[idConv] || [];
              const last = conv[conv.length - 1];
              const lastPreview = last
                ? `${last.from === user?.userId ? 'You' : (usersById[last.from]?.name || 'Friend')}: ${last.text || (last.attachments?.length ? 'Attachment' : '')}`
                : '';
              const lastTime = last ? formatTime(last.time) : '';
              const isTyping = !!typingMap[idConv];
              // Use real-time online status from socket presence
              const online = onlineUsers.has(String(id));

              return (
                <motion.div layout key={id}>
                  <FriendListItem
                    name={name}
                    online={online}
                    selected={selected}
                    lastMessage={isTyping ? '' : (lastPreview || 'No messages yet')}
                    lastTime={lastTime}
                    isTyping={isTyping}
                    unreadCount={0}
                    onClick={() => {
                      setSelectedFriendId(id);
                      navigate(`/chat/${id}`);
                    }}
                    AvatarComponent={<Avatar seed={name} size={48} online={online} profilePicture={f.profilePicture} gender={f.gender} />}
                  />
                </motion.div>
              );
            })}
          </div>

          <div className="mt-4 text-xs text-gray-500">Tip: Pick a friend to start a direct message.</div>
        </motion.aside>

        {/* Center: Chat Window */}
        <motion.main
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`bg-gray-900/60 backdrop-blur-xl lg:rounded-2xl border-0 lg:border lg:border-gray-800 p-4 pt-20 lg:pt-4 h-screen lg:h-[80vh] flex flex-col shadow-2xl fixed inset-0 lg:relative lg:inset-auto z-50 lg:z-auto ${!selectedFriendId ? 'hidden' : 'flex'} lg:flex`}
        >
          {!selectedFriend ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">Select a friend to start chatting</div>
          ) : (
            <>
              {/* Header */}
              <div className="flex items-center gap-3 border-b border-gray-800/80 pb-3 mb-2 bg-gray-900/90 backdrop-blur-xl sticky top-0 lg:static z-10 -mx-4 px-4 lg:mx-0 lg:px-0 -mt-16 lg:mt-0 pt-3 lg:pt-0">
                {/* Mobile back button */}
                <button
                  onClick={() => { setSelectedFriendId(null); navigate('/chat'); }}
                  className="lg:hidden p-2 rounded-full hover:bg-gray-800/60 active:bg-gray-700 transition-all"
                  aria-label="Back to chats"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <Avatar 
                  seed={(selectedFriend.name || selectedFriend.username || selectedFriendId)} 
                  size={48}
                  online={onlineUsers.has(String(selectedFriendId))}
                  profilePicture={selectedFriend.profilePicture}
                  gender={selectedFriend.gender}
                />
                <div className="flex-1 min-w-0">
                  <h2 className="text-base font-semibold truncate">{selectedFriend.name || selectedFriend.username || selectedFriendId}</h2>
                  <div className="text-xs text-gray-400 flex items-center gap-1.5">
                    {onlineUsers.has(String(selectedFriendId)) && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                    <span>{onlineUsers.has(String(selectedFriendId)) ? 'Active now' : 'Offline'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 relative">
                  <button 
                    onClick={() => setShowOptionsMenu(!showOptionsMenu)}
                    className="p-2.5 rounded-lg bg-gray-800/60 hover:bg-gray-700 transition-all border border-gray-700/50"
                    aria-label="More options"
                  >
                    <RiMore2Fill className="text-lg" />
                  </button>

                  {/* Options dropdown */}
                  {showOptionsMenu && (
                    <>
                      <div 
                        className="fixed inset-0 z-10" 
                        onClick={() => setShowOptionsMenu(false)}
                      />
                      <div className="absolute right-0 top-12 z-20 w-56 bg-gray-800/95 backdrop-blur-xl rounded-xl border border-gray-700/80 shadow-2xl overflow-hidden">
                        <button
                          onClick={() => {
                            setShowDeleteConfirm(true);
                            setShowOptionsMenu(false);
                          }}
                          className="w-full px-4 py-3 flex items-center gap-3 text-sm hover:bg-red-500/10 text-red-400 transition-colors"
                        >
                          <RiDeleteBinLine className="text-lg" />
                          <span>Delete Chat</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Quick chat switch (mobile/tablet only) */}
              <div className="lg:hidden overflow-x-auto no-scrollbar py-2 -mx-2 px-2 border-b border-gray-800/60 mb-2">
                <div className="flex gap-3">
                  {friends.map((f) => {
                    const id = f.userId || f._id;
                    const name = f.name || f.username || id;
                    const active = String(id) === String(selectedFriendId);
                    return (
                      <button
                        key={id}
                        onClick={() => navigate(`/chat/${id}`)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${active ? 'border-cyan-500/40 bg-cyan-500/10' : 'border-white/10 bg-white/5'} text-xs`}
                      >
                        <Avatar seed={name} size={24} profilePicture={f.profilePicture} gender={f.gender} />
                        <span className="truncate max-w-36">{name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Messages */}
              <motion.div ref={messageListRef} layout className="flex-1 overflow-auto py-20 px-2 lg:px-2 space-y-3 scroll-smooth pb-24">
                {(messagesByConv[convId] || []).length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-500">
                    <div className="text-6xl mb-4">💬</div>
                    <p className="text-lg font-medium mb-2">No messages yet</p>
                    <p className="text-sm text-gray-600">Send a message to start the conversation</p>
                  </div>
                ) : (
                  (messagesByConv[convId] || []).map((m, idx) => {
                    const mine = m.from === user?.userId;
                    const senderName = mine ? (user?.name || user?.username || 'You') : (usersById[m.from]?.name || selectedFriend?.name || selectedFriend?.username || 'Friend');
                    const senderProfilePic = mine ? user?.profilePicture : (usersById[m.from]?.profilePicture || selectedFriend?.profilePicture);
                    const senderGender = mine ? user?.gender : (usersById[m.from]?.gender || selectedFriend?.gender);
                    const messageId = m.id || m._id || `${m.time || ''}_${idx}`;
                    const reactionCounts = (m.reactions || []).reduce((acc, r) => {
                      acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                      return acc;
                    }, {});
                    const hasReactions = Object.keys(reactionCounts).length > 0;
                    const REACTION_POSITION_THRESHOLD = 6;
                    const showReactionsTop = idx >= REACTION_POSITION_THRESHOLD;
                    const reactionJustify = mine ? 'justify-end' : 'justify-start';
                    const QUICK_REACTIONS = ['👍','❤️','😂','😭'];
                    return (
                      <motion.div
                        key={messageId}
                        className={`flex gap-3 ${mine ? "justify-end" : ""}`}
                        initial={{ opacity: 0, y: 12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        layout
                      >
                        {!mine && <Avatar seed={senderName} size={40} online={null} profilePicture={senderProfilePic} gender={senderGender} />}
                        <div
                          className={`group relative opacity-100 ${mine ? "bg-linear-to-br from-emerald-600 to-teal-600 text-white" : "bg-gray-800/80 text-gray-100"} p-3.5 rounded-2xl max-w-[70%] shadow-xl backdrop-blur-sm border ${mine ? "border-emerald-400/40" : "border-gray-700/50"}`}
                          onContextMenu={(e) => { e.preventDefault(); if (m.id || m._id) openReactions(messageId); }}
                          onTouchStart={() => (m.id || m._id) && handleLongPressStart(messageId)}
                          onTouchEnd={handleLongPressEnd}
                          onTouchMove={handleLongPressEnd}
                        >
                          {!showReactionsTop && hasReactions && (
                            <div className={`mt-2 flex flex-wrap gap-1 ${reactionJustify}`}>
                              {Object.entries(reactionCounts).slice(0,4).map(([emoji,]) => (
                                <span key={emoji} className={`inline-flex absolute -bottom-3 -right-3 items-center gap-1 px-1.5 py-0.5 rounded-full text-[20px] shadow-2xl `}>
                                  <span>{emoji}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          <div className={`text-[10px] ${mine ? "text-emerald-100/80" : "text-gray-400"} flex items-center justify-end gap-1`}>
                            {formatTime(m.time)}
                            {mine && <RiCheckLine className="text-xs" />}
                          </div>
                          {m.text && <div className="text-xs whitespace-pre-wrap wrap-break-word leading-relaxed">{m.text}</div>}
                          {m.attachments?.map((a, i) => (
                            <button
                              key={i}
                              className="mt-2 block group-hover:opacity-90 transition-opacity"
                              onClick={() => setLightbox({ src: a.dataUrl, name: a.name })}
                              title="Open image"
                            >
                              <img
                                src={a.dataUrl}
                                alt={a.name}
                                loading="lazy"
                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                className="max-w-full rounded-lg border border-gray-700/50 transition-transform hover:scale-[1.02]"
                              />
                            </button>
                          ))}
                          {!showReactionsTop && hasReactions && (
                            <div className={`mt-2 flex flex-wrap gap-1 ${reactionJustify}`}>
                              {Object.entries(reactionCounts).slice(0,4).map(([emoji,]) => (
                                <span key={emoji} className={`inline-flex absolute -bottom-3 -right-3 items-center gap-1 px-1.5 py-0.5 rounded-full text-[20px] shadow-2xl `}>
                                  <span>{emoji}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          

                          {activeReaction.id === messageId && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95, y: 6 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: 6 }}
                              transition={{ type: 'spring', stiffness: 240, damping: 18 }}
                              className={`absolute ${showReactionsTop ? 'top-full mt-2' : 'bottom-full mb-2'} ${mine ? 'right-0' : 'left-0'} bg-gray-900/95 border border-gray-700/70 rounded-2xl px-2 py-2 shadow-2xl backdrop-blur-xl z-50`}
                              onMouseLeave={() => setActiveReaction({ id: null, mode: 'quick' })}
                            >
                              {activeReaction.mode === 'quick' ? (
                                <div className="flex items-center gap-1">
                                  {QUICK_REACTIONS.map(em => (
                                    <button
                                      key={em}
                                      onClick={() => reactToMessage(messageId, em)}
                                      className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-full hover:bg-white/10 active:scale-95 transition"
                                      title={`React ${em}`}
                                    >
                                      <span className="text-lg sm:text-xl">{em}</span>
                                    </button>
                                  ))}
                                  <button
                                    onClick={() => setActiveReaction({ id: null, mode: 'quick' })}
                                    className="ml-1 w-8 h-8 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10"
                                    title="Close"
                                  >
                                    <RiCloseLine />
                                  </button>
                                </div>
                              ) : (
                                <div>
                                  
                                </div>
                              )}
                            </motion.div>
                          )}
                        </div>
                        {mine && <Avatar seed={senderName} size={40} online={null} profilePicture={senderProfilePic} gender={senderGender} />}
                      </motion.div>
                    );
                  })
                )}
                {!isAtBottom && (
                  <div className="sticky bottom-3 w-full flex justify-center pointer-events-none">
                    <button
                      onClick={() => {
                        if (messageListRef.current) {
                          messageListRef.current.scrollTop = messageListRef.current.scrollHeight + 999;
                        }
                      }}
                      className="px-4 py-2.5 rounded-full text-sm font-medium bg-linear-to-r from-cyan-500 to-cyan-600 text-white shadow-lg shadow-cyan-500/30 hover:shadow-xl hover:from-cyan-400 hover:to-cyan-500 transition-all pointer-events-auto flex items-center gap-2"
                    >
                      <span>↓</span>
                      <span>Jump to latest</span>
                    </button>
                  </div>
                )}
              </motion.div>

              {/* Typing indicator */}
              <div className="text-xs text-gray-400 mb-2 h-4">
                {typingMap[convId] && (
                  <span className="inline-flex items-center gap-1">
                    <span className="relative inline-block w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="relative inline-block w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '120ms' }} />
                    <span className="relative inline-block w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '240ms' }} />
                  </span>
                )}
              </div>

              {/* Composer */}
              <div className="mt-2 border-t border-gray-800/80 pt-3 bg-gray-900/90 backdrop-blur-xl sticky bottom-0 -mx-4 px-4 pb-4 lg:mx-0 lg:px-0 lg:pb-0 lg:static">
                {attachmentPreviewUI({
                  preview: attachmentPreview,
                  onRemove: () => setAttachmentPreview(null),
                })}
                <div className="flex items-end gap-2">
                  <label className="p-2.5 rounded-full bg-gray-800/60 hover:bg-gray-700 cursor-pointer transition-all border border-gray-700/50 shrink-0">
                    <RiImageLine className="text-xl text-gray-400" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(ev) => onAttachFileFromInput(ev, onAttachFile)}
                      className="hidden"
                    />
                  </label>
                  
                  <div className="flex-1 relative">
                    <input
                      ref={inputRef}
                      value={messageText}
                      onChange={(e) => {
                        setMessageText(e.target.value);
                        const isTyping = !!e.target.value;
                        socketRef.current?.emit('typing', { convId, targetId: selectedFriendId, isTyping });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          sendMessage();
                        }
                      }}
                      placeholder="Message"
                      className="w-full bg-gray-800/60 placeholder-gray-500 rounded-full px-5 py-2.5 outline-none text-sm border border-gray-700/50 focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 transition-all"
                    />
                  </div>

                  <button
                    onClick={() => sendMessage()}
                    className="p-2.5 bg-linear-to-br from-cyan-500 to-cyan-600 hover:from-cyan-400 hover:to-cyan-500 rounded-full text-white transition-all shadow-lg shadow-cyan-500/25 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                    disabled={!messageText.trim() && !attachmentPreview}
                  >
                    <motion.span
                      initial={false}
                      animate={{ rotate: messageText ? 0 : -20 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                      className="inline-block"
                    >
                      <RiSendPlane2Line className="text-xl" />
                    </motion.span>
                  </button>
                </div>
              </div>
            </>
          )}
        </motion.main>

        {/* Right: Friend Info */}
        <motion.aside
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="hidden lg:block bg-gray-900/60 backdrop-blur rounded-2xl border border-gray-800 p-4 h-[80vh] overflow-auto"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold">Friend Info</h3>
            <button className="p-2 bg-gray-800 rounded-lg">
              <RiSettings3Line />
            </button>
          </div>
          {selectedFriend ? (
            <div className="flex items-center gap-3">
              <Avatar 
                seed={(selectedFriend.name || selectedFriend.username || selectedFriendId)} 
                size={56} 
                profilePicture={selectedFriend.profilePicture}
                gender={selectedFriend.gender}
              />
              <div>
                <div className="text-sm font-semibold">{selectedFriend.name || selectedFriend.username || selectedFriendId}</div>
                <div className="text-xs text-gray-400">Conversation ID</div>
                <div className="text-xs text-gray-500">{convId}</div>
              </div>
            </div>
          ) : (
            <div className="text-gray-400">Select a friend to see info</div>
          )}
        </motion.aside>
      </div>

      {/* No create group modal in DM view */}
    
    {/* Delete confirmation modal */}
    {showDeleteConfirm && (
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-gray-900 rounded-2xl border border-gray-800 p-6 max-w-md w-full shadow-2xl"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-red-500/10 rounded-xl">
              <RiDeleteBinLine className="text-2xl text-red-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold">Delete Chat</h3>
              <p className="text-sm text-gray-400">This action cannot be undone</p>
            </div>
          </div>
          <p className="text-gray-300 mb-6">
            Are you sure you want to delete this conversation with{' '}
            <span className="font-semibold text-white">
              {selectedFriend?.name || selectedFriend?.username || 'this friend'}
            </span>
            ? All messages will be permanently removed.
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => setShowDeleteConfirm(false)}
              className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 transition-all border border-gray-700"
            >
              Cancel
            </button>
            <button
              onClick={deleteChat}
              className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 hover:bg-red-600 text-white transition-all font-medium"
            >
              Delete
            </button>
          </div>
        </motion.div>
      </div>
    )}

    {/* Lightbox for image attachments */}
    <div>
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <img src={lightbox.src} alt={lightbox.name} className="max-w-full max-h-[90vh] rounded-lg border border-gray-700" />
        </div>
      )}
    </div>
  </div>
  );
}

/* ---------------------------
   Helpers used in JSX
   --------------------------- */

function attachmentPreviewUI({ preview, onRemove }) {
  if (!preview) return null;
  return (
    <div className="flex items-center gap-2 mr-2">
      <div className="w-16 h-12 bg-gray-800/80 rounded-md overflow-hidden border border-gray-700">
        <img src={preview.dataUrl} alt={preview.name} className="w-full h-full object-cover" />
      </div>
      <button onClick={onRemove} className="text-sm text-rose-400 p-1 rounded-md hover:bg-white/5">
        Remove
      </button>
    </div>
  );
}

function onAttachFileFromInput(ev, cb) {
  const file = ev.target.files?.[0];
  if (!file) return;
  cb && cb(file);
}
