import React, { useEffect, useRef, useState, useMemo } from "react";
import { useParams, useNavigate } from 'react-router-dom';
import { io } from "socket.io-client";
import { motion } from "framer-motion";
import {
  RiMicLine,
  RiMicOffLine,
  RiVideoLine,
  RiVideoOffLine,
  RiPhoneLine,
  RiUserAddLine,
  RiSettings3Line,
  RiFullscreenLine,
  RiFullscreenExitLine,
} from "react-icons/ri";
import { SOCKET_URL } from '../config/api';

export default function FaceTime() {
  const [inCall, setInCall] = useState(false);
  const [myMicOn, setMyMicOn] = useState(true);
  const [myVideoOn, setMyVideoOn] = useState(true);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteVideoOn, setRemoteVideoOn] = useState(true);
  const { roomId: roomParam } = useParams();
  const navigate = useNavigate();
  const [roomId, setRoomId] = useState(roomParam || "");
  const [participants, setParticipants] = useState([]); // userIds
  const [isSharing, setIsSharing] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [userMeta, setUserMeta] = useState({}); // userId -> { name }
  const [remoteMedia, setRemoteMedia] = useState({}); // userId -> { micOn, videoOn }
  const [activeSpeakers, setActiveSpeakers] = useState({}); // userId -> boolean
  const [spotlightId, setSpotlightId] = useState(null); // userId or 'local'
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactions, setReactions] = useState([]); // { id, userId, emoji }
  const [toasts, setToasts] = useState([]); // { id, text, type }
  const emojiPickerRef = useRef(null);

  const audioCtxRef = useRef(null);
  const analyserMapRef = useRef(new Map()); // userId -> { source, analyser }
  const rafIdRef = useRef(null);

  const myVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const socketRef = useRef(null);
  const peersRef = useRef(new Map()); // userId -> RTCPeerConnection
  const remoteStreamsRef = useRef(new Map()); // userId -> MediaStream
  const [remoteStreams, setRemoteStreams] = useState({}); // userId -> MediaStream (state to trigger re-render)

  // Stable local identity; add a per-tab instance to avoid collisions when same account opens multiple devices
  const me = useMemo(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('user') || '{}');
      const baseId = stored?.userId || stored?._id || stored?.id || `${Math.random().toString(36).slice(2)}`;
      const instanceId = sessionStorage.getItem('facetime_instance') || (() => {
        const gen = Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem('facetime_instance', gen);
        return gen;
      })();
      const userId = `${baseId}__${instanceId}`; // composite avoids RTCPeerConnection confusion
      const name = stored?.username || stored?.name || 'User';
      return { userId: String(userId), name };
    } catch {
      const fallback = `${Math.random().toString(36).slice(2)}`;
      const inst = Math.random().toString(36).slice(2, 8);
      return { userId: `${fallback}__${inst}`, name: 'User' };
    }
  }, []);

  const rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ]
  };

  // Helper to stop all local media
  const stopLocalStreams = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  // Create a PeerConnection to a specific target user
  const getOrCreatePeer = (targetUserId) => {
    let pc = peersRef.current.get(targetUserId);
    if (pc) {
      console.log(`♻️ Reusing existing peer connection for ${targetUserId}`);
      return pc;
    }

    console.log(`🆕 Creating new peer connection for ${targetUserId}`);
    pc = new RTCPeerConnection(rtcConfig);

    // Add local tracks directly - don't use addTransceiver first as it creates senders without tracks
    if (streamRef.current) {
      const tracks = streamRef.current.getTracks();
      console.log(`🎬 Local stream has ${tracks.length} tracks:`, tracks.map(t => `${t.kind} (${t.enabled ? 'enabled' : 'disabled'})`));
      tracks.forEach(track => {
        const sender = pc.addTrack(track, streamRef.current);
        console.log(`✅ Added ${track.kind} track to peer ${targetUserId}, sender:`, sender);
      });
    } else {
      console.error(`❌ No local stream available when creating peer ${targetUserId}`);
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        const currentRoomId = roomId || roomParam;
        socketRef.current?.emit('rtc:ice', { roomId: currentRoomId, targetUserId, candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      console.log(`🎥 ========== ONTRACK EVENT ==========`);
      console.log(`🎥 Received track from ${targetUserId}`);
      console.log(`🎥 Track kind: ${e.track.kind}`);
      console.log(`🎥 Track enabled: ${e.track.enabled}`);
      console.log(`🎥 Track readyState: ${e.track.readyState}`);
      console.log(`🎥 Streams:`, e.streams);

      // Safari sometimes doesn't populate e.streams; build a MediaStream if absent
      if (e.streams && e.streams[0]) {
        const stream = e.streams[0];
        console.log(`✅ Remote stream received from ${targetUserId}`);
        console.log(`✅ Stream has ${stream.getTracks().length} total tracks`);
        console.log(`✅ Video tracks: ${stream.getVideoTracks().length}`);
        console.log(`✅ Audio tracks: ${stream.getAudioTracks().length}`);

        remoteStreamsRef.current.set(targetUserId, stream);
        setRemoteStreams((prev) => ({ ...prev, [targetUserId]: stream }));

        // Enable audio analysis for active speaker detection
        if (stream.getAudioTracks().length > 0) {
          startAnalyzingStream(targetUserId, stream);
        }
      } else {
        console.log(`⚠️ No stream in ontrack event for ${targetUserId}, creating MediaStream manually`);
        let ms = remoteStreamsRef.current.get(targetUserId);
        if (!ms) {
          ms = new MediaStream();
          remoteStreamsRef.current.set(targetUserId, ms);
          setRemoteStreams((prev) => ({ ...prev, [targetUserId]: ms }));
        }
        if (e.track) {
          try {
            ms.addTrack(e.track);
            console.log(`➕ Added ${e.track.kind} track to manual stream`);
          } catch (err) {
            console.error(`❌ Error adding track:`, err);
          }
          // Enable audio analysis for active speaker detection
          if (e.track.kind === 'audio') {
            startAnalyzingStream(targetUserId, ms);
          }
        }
      }
      // Force UI update by setting participants state
      setParticipants((prev) => Array.from(new Set([...prev])));
      console.log(`🎥 ===================================`);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
        pc.close();
        peersRef.current.delete(targetUserId);
        remoteStreamsRef.current.delete(targetUserId);
        setRemoteStreams((prev) => { const n = { ...prev }; delete n[targetUserId]; return n; });
        setParticipants((prev) => prev.filter(id => id !== targetUserId));
        setUserMeta((prev) => {
          const next = { ...prev }; delete next[targetUserId]; return next;
        });
        setRemoteMedia((prev) => {
          const next = { ...prev }; delete next[targetUserId]; return next;
        });
        stopAnalyzingStream(targetUserId);
        setActiveSpeakers((prev) => { const n = { ...prev }; delete n[targetUserId]; return n; });
      }
    };

    peersRef.current.set(targetUserId, pc);
    return pc;
  };

  // Close emoji picker when clicking outside
  useEffect(() => {
    if (!showEmojiPicker) return;
    const onDocClick = (ev) => {
      if (!emojiPickerRef.current) return;
      if (!emojiPickerRef.current.contains(ev.target)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showEmojiPicker]);

  const pushToast = (text, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Auto-join when room ID comes from URL
  useEffect(() => {
    if (roomParam && !inCall) {
      setRoomId(roomParam);
      // Auto-start call after a brief delay to ensure state is set
      const timer = setTimeout(() => {
        startCall();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [roomParam]);

  // Start a call: get media, connect socket, join room
  const startCall = async () => {
    const finalRoomId = roomId || roomParam;
    if (!finalRoomId) {
      alert('Enter a room ID to join');
      return;
    }

    // Push roomId to URL if not present
    if (finalRoomId !== roomParam) {
      navigate(`/facetime/${encodeURIComponent(finalRoomId)}`);
    }

    try {
      console.log('📹 Requesting camera and microphone access...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user'
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      console.log('✅ Got media stream:', stream.getTracks());
      streamRef.current = stream;

      // Set call to active first
      setInCall(true);

      // Enable audio analysis for active speaker detection
      ensureAudioContext();
      startAnalyzingStream(me.userId, stream);

      // Wait a bit for DOM to render, then attach stream
      await new Promise(resolve => setTimeout(resolve, 100));

      if (myVideoRef.current) {
        myVideoRef.current.srcObject = stream;
        console.log('🎥 Video element srcObject set');
        try {
          await myVideoRef.current.play();
          console.log('▶️ Video playing');
        } catch (e) {
          console.warn('Play error (might auto-resolve):', e);
        }
      }

      const s = io(SOCKET_URL, { autoConnect: false, reconnection: true });
      socketRef.current = s;
      s.connect();
      await new Promise((resolve) => s.emit('authenticate', { token: me.userId, userId: me.userId }, () => resolve()))

      // Listen for user meta (names)
      s.on('call:user-meta', ({ userId, name }) => {
        if (!userId) return;
        setUserMeta((prev) => ({ ...prev, [userId]: { name: name || 'User' } }));
      });

      // Listen for remote media state updates
      s.on('call:media-state', ({ userId, micOn, videoOn }) => {
        if (!userId || userId === me.userId) return;
        setRemoteMedia((prev) => ({ ...prev, [userId]: { micOn: !!micOn, videoOn: !!videoOn } }));
      });

      // Emoji reaction listener
      s.on('call:reaction', ({ userId, emoji }) => {
        if (!userId || !emoji) return;
        const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        setReactions((prev) => [...prev, { id, userId, emoji }]);
        // Auto remove reaction after animation duration
        setTimeout(() => {
          setReactions((prev) => prev.filter(r => r.id !== id));
        }, 2600);
      });

      s.on('call:user-joined', async ({ userId }) => {
        // New participant appeared - they will send us an offer from their join callback
        if (userId === me.userId) return;
        console.log('📞 User joined:', userId, '- waiting for their offer');
        setParticipants((prev) => Array.from(new Set([...prev, userId])));
        // Send them our meta and current media state (server should broadcast to room)
        s.emit('call:user-meta', { roomId: finalRoomId, userId: me.userId, name: me.name });
        s.emit('call:media-state', { roomId: finalRoomId, userId: me.userId, micOn: myMicOn, videoOn: myVideoOn });
        // Pre-create the peer connection so it's ready when we receive their offer
        getOrCreatePeer(userId);
      });

      s.on('call:user-left', ({ userId }) => {
        console.log('👋 User left:', userId);
        const pc = peersRef.current.get(userId);
        if (pc) pc.close();
        peersRef.current.delete(userId);
        remoteStreamsRef.current.delete(userId);
        setRemoteStreams((prev) => { const n = { ...prev }; delete n[userId]; return n; });
        setParticipants((prev) => prev.filter(id => id !== userId));
        setUserMeta((prev) => { const next = { ...prev }; delete next[userId]; return next; });
        setRemoteMedia((prev) => { const next = { ...prev }; delete next[userId]; return next; });
        stopAnalyzingStream(userId);
        setActiveSpeakers((prev) => { const n = { ...prev }; delete n[userId]; return n; });
        const name = userMeta[userId]?.name || 'A participant';
        pushToast(`${name} left the call`, 'warn');
      });

      s.on('rtc:offer', async ({ fromUserId, sdp }) => {
        console.log('📥 Received offer from:', fromUserId);
        console.log('📥 Offer SDP:', sdp);
        const pc = getOrCreatePeer(fromUserId);

        console.log('📊 Current senders before setRemoteDescription:', pc.getSenders().map(s => s.track ? `${s.track.kind}` : 'no track'));
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));

        // Ensure local tracks exist (add if missing)
        if (streamRef.current) {
          const senders = pc.getSenders();
          const tracks = streamRef.current.getTracks();
          console.log(`📊 Checking tracks after setRemoteDescription - have ${senders.length} senders, ${tracks.length} local tracks`);
          tracks.forEach(track => {
            const already = senders.find(s => s.track && s.track.kind === track.kind);
            if (!already) {
              console.log(`➕ Adding missing ${track.kind} track`);
              pc.addTrack(track, streamRef.current);
            } else {
              console.log(`✓ ${track.kind} track already present`);
            }
          });
        }

        const answer = await pc.createAnswer();
        console.log('📤 Created answer:', answer);
        await pc.setLocalDescription(answer);
        s.emit('rtc:answer', { roomId: finalRoomId, targetUserId: fromUserId, sdp: answer });
        console.log('📤 Sent answer to:', fromUserId);
      });

      s.on('rtc:answer', async ({ fromUserId, sdp }) => {
        console.log('📥 Received answer from:', fromUserId);
        console.log('📥 Answer SDP:', sdp);
        const pc = getOrCreatePeer(fromUserId);
        console.log('📊 Current senders:', pc.getSenders().map(s => s.track ? `${s.track.kind}` : 'no track'));
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        console.log('✅ Set remote description (answer) for:', fromUserId);
      });

      s.on('rtc:ice', async ({ fromUserId, candidate }) => {
        const pc = getOrCreatePeer(fromUserId);
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch { }
      });

      // Join room
      s.emit('call:join', { roomId: finalRoomId }, async ({ success, participants: others }) => {
        if (!success) {
          console.error('❌ Failed to join room');
          return;
        }
        console.log('✅ Joined room:', finalRoomId, 'with participants:', others);

        // Add existing participants and create peer connections with them
        for (const uid of others) {
          if (uid === me.userId) continue;
          setParticipants((prev) => Array.from(new Set([...prev, uid])));

          // Create offer to each existing participant
          console.log('📞 Creating offer to existing participant:', uid);
          const pc = getOrCreatePeer(uid);
          console.log('📊 Senders before creating offer:', pc.getSenders().map(s => s.track ? `${s.track.kind}` : 'no track'));
          const offer = await pc.createOffer();
          console.log('📤 Created offer:', offer);
          await pc.setLocalDescription(offer);
          console.log('📤 Sending offer to:', uid);
          s.emit('rtc:offer', { roomId: finalRoomId, targetUserId: uid, sdp: offer });
        }

        // Broadcast our user meta and current media state to the room
        s.emit('call:user-meta', { roomId: finalRoomId, userId: me.userId, name: me.name });
        s.emit('call:media-state', { roomId: finalRoomId, userId: me.userId, micOn: myMicOn, videoOn: myVideoOn });
      });

    } catch (e) {
      console.error('❌ Start call failed:', e);
      alert('Failed to start call: ' + e.message + '\n\nPlease allow camera and microphone access.');
      setInCall(false);
    }
  };

  const endCall = () => {
    try {
      const finalRoomId = roomId || roomParam;
      if (socketRef.current && finalRoomId) {
        socketRef.current.emit('call:leave', { roomId: finalRoomId });
        socketRef.current.disconnect();
      }
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      remoteStreamsRef.current.clear();
      setRemoteStreams({});
      stopLocalStreams();
      setParticipants([]);
      setIsSharing(false);
      setUserMeta({});
      setRemoteMedia({});
      // Stop audio analysis
      cancelAnalyzeLoop();
      analyserMapRef.current.forEach(({ source }) => {
        try { source.disconnect(); } catch { }
      });
      analyserMapRef.current.clear();
      if (audioCtxRef.current) {
        try { audioCtxRef.current.close(); } catch { }
        audioCtxRef.current = null;
      }
      setActiveSpeakers({});
      setSpotlightId(null);
    } finally {
      setInCall(false);
      // Navigate back to room selection
      navigate('/facetime');
    }
  };

  const toggleMyMic = () => {
    setMyMicOn((prev) => {
      const newState = !prev;
      if (streamRef.current) {
        const audioTrack = streamRef.current.getAudioTracks()[0];
        if (audioTrack) audioTrack.enabled = newState;
      }
      // Notify peers of media state change
      const currentRoomId = roomId || roomParam;
      socketRef.current?.emit('call:media-state', { roomId: currentRoomId, userId: me.userId, micOn: newState, videoOn: myVideoOn });
      return newState;
    });
  };

  const toggleMyVideo = () => {
    setMyVideoOn((prev) => {
      const newState = !prev;
      (async () => {
        if (newState) {
          // Turning camera ON
          let vTrack = streamRef.current?.getVideoTracks()[0];
          const needsNewTrack = !vTrack || vTrack.readyState === 'ended';
          if (needsNewTrack) {
            try {
              const vStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } });
              const newTrack = vStream.getVideoTracks()[0];
              if (!streamRef.current) {
                streamRef.current = new MediaStream();
              }
              // Remove old ended video tracks
              streamRef.current.getVideoTracks().forEach(t => {
                try { streamRef.current.removeTrack(t); } catch { }
              });
              streamRef.current.addTrack(newTrack);
              // Replace on all peers (or add if missing)
              peersRef.current.forEach((pc) => {
                const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
                if (sender) sender.replaceTrack(newTrack);
                else pc.addTrack(newTrack, streamRef.current);
              });
            } catch (e) {
              console.warn('Failed to reacquire camera:', e);
            }
          } else {
            // Just re-enable the existing track
            vTrack.enabled = true;
          }
          // Ensure local preview is attached and playing
          if (myVideoRef.current && streamRef.current) {
            myVideoRef.current.srcObject = streamRef.current;
            try { await myVideoRef.current.play(); } catch { }
          }
        } else {
          // Turning camera OFF (do not stop track; just disable)
          const vTrack = streamRef.current?.getVideoTracks()[0];
          if (vTrack) vTrack.enabled = false;
        }
        // Notify peers of media state change
        const currentRoomId = roomId || roomParam;
        socketRef.current?.emit('call:media-state', { roomId: currentRoomId, userId: me.userId, micOn: myMicOn, videoOn: newState });
      })();
      return newState;
    });
  };

  // Screen sharing
  const toggleScreenShare = async () => {
    if (!inCall) return;
    if (!isSharing) {
      try {
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenStreamRef.current = screen;
        setIsSharing(true);
        // Replace outgoing video track on all peers
        const newTrack = screen.getVideoTracks()[0];
        peersRef.current.forEach((pc) => {
          const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender) sender.replaceTrack(newTrack);
        });
        // Show on local preview
        if (myVideoRef.current) {
          myVideoRef.current.srcObject = screen;
          await myVideoRef.current.play().catch(e => console.log('Play error:', e));
        }
        // Revert when user stops sharing
        newTrack.onended = () => {
          stopScreenShare();
        };
      } catch (e) {
        console.warn('Screen share failed', e);
      }
    } else {
      stopScreenShare();
    }
  };

  const stopScreenShare = () => {
    if (!isSharing) return;
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
    }
    screenStreamRef.current = null;
    setIsSharing(false);
    // Restore camera track
    if (streamRef.current) {
      const camTrack = streamRef.current.getVideoTracks()[0];
      if (camTrack) {
        peersRef.current.forEach((pc) => {
          const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender) sender.replaceTrack(camTrack);
        });
        if (myVideoRef.current) {
          myVideoRef.current.srcObject = streamRef.current;
          myVideoRef.current.play().catch(e => console.log('Play error:', e));
        }
        // Respect current myVideoOn state
        camTrack.enabled = !!myVideoOn;
      }
    }
  };

  // Ensure local preview attaches when camera turns on
  useEffect(() => {
    if (inCall && myVideoOn && myVideoRef.current && streamRef.current) {
      myVideoRef.current.srcObject = streamRef.current;
      myVideoRef.current.play().catch(() => { });
    }
  }, [inCall, myVideoOn]);

  // ---- Emoji Reactions ----
  const popularEmojis = ['👍', '😂', '😍', '🎉', '👏'];
  const sendReaction = (emoji) => {
    if (!emoji) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setReactions((prev) => [...prev, { id, userId: me.userId, emoji }]);
    const currentRoomId = roomId || roomParam;
    socketRef.current?.emit('call:reaction', { roomId: currentRoomId, userId: me.userId, emoji });
    setTimeout(() => {
      setReactions((prev) => prev.filter(r => r.id !== id));
    }, 2600);
    setShowEmojiPicker(false);
  };

  // Helper to render reactions for a user tile
  const TileReactions = ({ userId }) => {
    const list = reactions.filter(r => r.userId === userId);
    return (
      <div className="pointer-events-none absolute inset-0 overflow-visible select-none z-50">
        {list.map((r, idx) => (
          <motion.div
            key={r.id}
            initial={{ y: 20, opacity: 0, scale: 0.5, x: -10 + (idx * 10), rotate: -20 }}
            animate={{
              y: -100 - idx * 15,
              opacity: [0, 1, 1, 0],
              scale: [0.5, 1.3, 1.5, 1.2],
              rotate: [0, 5, -5, 0]
            }}
            transition={{ duration: 2.5, ease: 'easeOut' }}
            className="absolute bottom-6 left-6 text-4xl drop-shadow-[0_0_12px_rgba(255,255,255,0.8)] filter brightness-110 z-50"
          >{r.emoji}</motion.div>
        ))}
      </div>
    );
  };

  // ---- Audio analysis: active speaker detection ----
  const ensureAudioContext = () => {
    if (!audioCtxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        audioCtxRef.current = new AC();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => { });
    }
  };

  const startAnalyzingStream = (userId, mediaStream) => {
    try {
      if (!mediaStream || mediaStream.getAudioTracks().length === 0) return;
      ensureAudioContext();
      if (!audioCtxRef.current) return;
      if (analyserMapRef.current.has(userId)) return; // already analyzing
      const source = audioCtxRef.current.createMediaStreamSource(mediaStream);
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyserMapRef.current.set(userId, { source, analyser });
      if (!rafIdRef.current) startAnalyzeLoop();
    } catch (e) {
      console.warn('startAnalyzingStream failed', e);
    }
  };

  const stopAnalyzingStream = (userId) => {
    const entry = analyserMapRef.current.get(userId);
    if (entry) {
      try { entry.source.disconnect(); } catch { }
      analyserMapRef.current.delete(userId);
    }
    if (analyserMapRef.current.size === 0) {
      cancelAnalyzeLoop();
    }
  };

  const analyzeOnce = () => {
    const nextActive = {};
    analyserMapRef.current.forEach(({ analyser }, uid) => {
      const bufferLength = analyser.fftSize;
      const dataArray = new Uint8Array(bufferLength);
      analyser.getByteTimeDomainData(dataArray);
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = (dataArray[i] - 128) / 128; // [-1,1]
        sum += v * v;
      }
      const rms = Math.sqrt(sum / bufferLength);
      // Threshold with simple hysteresis
      const prev = !!activeSpeakers[uid];
      const on = rms > 0.06 || (prev && rms > 0.03);
      if (on) nextActive[uid] = true;
    });
    setActiveSpeakers(nextActive);
  };

  const startAnalyzeLoop = () => {
    const loop = () => {
      analyzeOnce();
      rafIdRef.current = requestAnimationFrame(loop);
    };
    if (!rafIdRef.current) rafIdRef.current = requestAnimationFrame(loop);
  };

  const cancelAnalyzeLoop = () => {
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (inCall) {
        stopLocalStreams();
        if (socketRef.current) {
          socketRef.current.disconnect();
        }
        peersRef.current.forEach((pc) => pc.close());
        peersRef.current.clear();
        remoteStreamsRef.current.clear();
      }
      // Cleanup audio analysis
      cancelAnalyzeLoop();
      analyserMapRef.current.forEach(({ source }) => { try { source.disconnect(); } catch { } });
      analyserMapRef.current.clear();
      if (audioCtxRef.current) {
        try { audioCtxRef.current.close(); } catch { }
        audioCtxRef.current = null;
      }
    };
  }, []);

  return (
    <motion.div
      className="min-h-screen bg-linear-to-br from-gray-950 via-gray-900 to-black text-white flex flex-col justify-center items-center px-3 sm:px-6 py-4 sm:py-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {!inCall ? (
        <motion.div
          className="text-center w-full max-w-4xl space-y-6 sm:space-y-8 mt-8 sm:mt-12 md:mt-20 px-4"
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        >
          <motion.div
            className="mb-6 sm:mb-8"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.6, type: "spring", bounce: 0.4 }}
          >
            <motion.div
              className="text-5xl sm:text-6xl md:text-7xl mb-4 sm:mb-6"
              animate={{
                rotateY: [0, 10, -10, 0],
                scale: [1, 1.05, 1]
              }}
              transition={{
                duration: 3,
                repeat: Infinity,
                repeatType: "reverse"
              }}
            >
              📹
            </motion.div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold bg-linear-to-r from-blue-500 via-purple-500 to-teal-400 bg-clip-text text-transparent mb-3 sm:mb-4 leading-tight">
              FaceTime Connect
            </h1>
            <motion.p
              className="text-gray-400 text-base sm:text-lg md:text-xl max-w-2xl mx-auto px-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
            >
              High-quality video calls with screen sharing. Connect instantly with friends and colleagues.
            </motion.p>
          </motion.div>
          <motion.div
            className="flex flex-col items-center justify-center gap-4 sm:gap-5 w-full"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.6 }}
          >
            <div className="w-full max-w-2xl bg-gray-800/40 backdrop-blur-sm border border-gray-700/50 rounded-2xl p-4 sm:p-6 shadow-xl">
              <label className="block text-xs sm:text-sm font-medium text-gray-300 mb-2 sm:mb-3">Room ID</label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
                <input
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  placeholder="Enter Room ID or generate one"
                  className="flex-1 bg-gray-900/60 border border-gray-600/50 rounded-xl px-4 sm:px-5 py-3 sm:py-3.5 text-sm sm:text-base outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all"
                />
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    const gen = 'room-' + Math.random().toString(36).slice(2, 10);
                    setRoomId(gen);
                    setLinkCopied(false);
                  }}
                  className="px-4 sm:px-5 py-3 sm:py-3.5 text-xs sm:text-sm font-medium rounded-xl bg-gray-700 hover:bg-gray-600 border border-gray-600 transition-all whitespace-nowrap"
                >
                  🎲 Generate
                </motion.button>
              </div>

              {roomId && (
                <motion.div
                  initial={{ opacity: 0, y: -10, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  transition={{ duration: 0.3 }}
                  className="mt-3 sm:mt-4 flex flex-col gap-2 sm:gap-3"
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (!roomId) return;
                      navigator.clipboard.writeText(roomId).then(() => {
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 3000);
                      });
                    }}
                    className="w-full px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-medium transition-all flex items-center justify-center gap-2"
                  >
                    {linkCopied ? '✅ Link Copied!' : '🔗 Copy Invite Link'}
                  </motion.button>
                  <p className="text-xs text-gray-400 text-center px-2">
                    Share this link with others to invite them to your video call
                  </p>
                </motion.div>
              )}
            </div>

            <motion.button
              whileHover={{ scale: roomId ? 1.05 : 1 }}
              whileTap={{ scale: roomId ? 0.95 : 1 }}
              onClick={startCall}
              disabled={!roomId}
              animate={roomId ? {
                boxShadow: [
                  "0 0 0 0 rgba(16, 185, 129, 0)",
                  "0 0 0 10px rgba(16, 185, 129, 0)",
                  "0 0 0 0 rgba(16, 185, 129, 0)"
                ]
              } : {}}
              transition={{ duration: 2, repeat: Infinity }}
              className={`px-8 sm:px-12 py-3 sm:py-4 rounded-full font-bold text-base sm:text-lg shadow-2xl transition-all ${roomId
                ? 'bg-linear-to-r from-green-600 to-emerald-500 hover:from-green-500 hover:to-emerald-400 text-white cursor-pointer'
                : 'bg-gray-700 text-gray-400 cursor-not-allowed'
                }`}
            >
              <RiPhoneLine className="inline-block mr-2 text-xl sm:text-2xl" />
              <span className="hidden sm:inline">{roomId ? 'Start Call' : 'Enter Room ID to Start'}</span>
              <span className="sm:hidden">{roomId ? 'Start' : 'Enter ID'}</span>
            </motion.button>
          </motion.div>
        </motion.div>
      ) : (
        <motion.div
          className="relative w-full max-w-7xl h-[90vh] sm:h-[85vh] rounded-xl sm:rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl border border-gray-800 bg-linear-to-br from-gray-900/95 to-gray-950/95 backdrop-blur-xl flex flex-col"
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ duration: 0.5, type: "spring", stiffness: 100 }}
        >
          {/* --- Top Bar with Room Info --- */}
          <motion.div
            className="bg-black/60 backdrop-blur-md border-b border-gray-800 px-3 sm:px-4 md:px-6 py-3 sm:py-4 flex items-center justify-between"
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.4 }}
          >
            <div className="flex items-center gap-2 sm:gap-3">
              <motion.div
                className="w-2 h-2 sm:w-3 sm:h-3 bg-emerald-500 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.8)]"
                animate={{
                  scale: [1, 1.3, 1],
                  opacity: [1, 0.6, 1],
                  boxShadow: [
                    "0 0 10px rgba(16,185,129,0.8)",
                    "0 0 20px rgba(16,185,129,1)",
                    "0 0 10px rgba(16,185,129,0.8)"
                  ]
                }}
                transition={{ duration: 1.5, repeat: Infinity }}
              ></motion.div>
              <div className="overflow-hidden">
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  <span className="hidden sm:inline">Room: </span>
                  <span className="text-emerald-400">{(roomId || roomParam).slice(0, 15)}{(roomId || roomParam).length > 15 ? '...' : ''}</span>
                </p>
                <p className="text-[10px] sm:text-xs text-gray-400">
                  {1 + participants.length} participant{1 + participants.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.05, boxShadow: "0 0 25px rgba(239, 68, 68, 0.6)" }}
              whileTap={{ scale: 0.95 }}
              onClick={endCall}
              transition={{ duration: 0.15 }}
              className="px-4 sm:px-5 py-2 sm:py-2.5 bg-linear-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1 sm:gap-2 shadow-[0_0_20px_rgba(239,68,68,0.4)] border-2 border-red-500"
            >
              <RiPhoneLine size={16} className="sm:w-5 sm:h-5" />
              <span className="hidden sm:inline">End Call</span>
              <span className="sm:hidden">End</span>
            </motion.button>
          </motion.div>

          {/* --- Main Video Area --- */}
          <div className="flex-1 p-3 sm:p-4 md:p-6 overflow-y-auto relative">
            {/* Animated background gradient */}
            <motion.div
              className="absolute inset-0 opacity-5 pointer-events-none"
              animate={{
                background: [
                  "radial-gradient(circle at 20% 50%, rgba(16, 185, 129, 0.3) 0%, transparent 50%)",
                  "radial-gradient(circle at 80% 50%, rgba(59, 130, 246, 0.3) 0%, transparent 50%)",
                  "radial-gradient(circle at 50% 80%, rgba(168, 85, 247, 0.3) 0%, transparent 50%)",
                  "radial-gradient(circle at 20% 50%, rgba(16, 185, 129, 0.3) 0%, transparent 50%)",
                ]
              }}
              transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 auto-rows-fr relative z-10">
              {/* Local User */}
              <motion.div
                className={`relative rounded-xl sm:rounded-2xl bg-linear-to-br from-gray-900 to-black flex items-center justify-center w-full h-full min-h-[250px] max-h-[400px] border-2 cursor-pointer ${
                  activeSpeakers[me.userId]
                    ? 'border-emerald-400'
                    : isSharing
                    ? 'border-purple-400/70 shadow-[0_0_20px_rgba(168,85,247,0.4)]'
                    : 'border-emerald-500/40 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                  }`}
                style={{ overflow: 'visible' }}
                onClick={(e) => {
                  if (e.target === e.currentTarget || e.target.tagName === 'VIDEO') {
                    setSpotlightId(spotlightId === 'local' ? null : 'local');
                  }
                }}
                initial={{ scale: 0.8, opacity: 0, y: 20 }}
                animate={activeSpeakers[me.userId] ? {
                  scale: 1,
                  opacity: 1,
                  y: 0,
                  boxShadow: [
                    '0 0 20px rgba(16, 185, 129, 0.6)',
                    '0 0 40px rgba(16, 185, 129, 0.9)',
                    '0 0 20px rgba(16, 185, 129, 0.6)'
                  ],
                  borderColor: [
                    'rgba(16, 185, 129, 0.8)',
                    'rgba(16, 185, 129, 1)',
                    'rgba(16, 185, 129, 0.8)'
                  ]
                } : { scale: 1, opacity: 1, y: 0 }}
                transition={activeSpeakers[me.userId] ? {
                  scale: { delay: 0.3, duration: 0.5, type: "spring" },
                  opacity: { delay: 0.3, duration: 0.5, type: "spring" },
                  y: { delay: 0.3, duration: 0.5, type: "spring" },
                  boxShadow: { duration: 1.5, repeat: Infinity, ease: "easeInOut" },
                  borderColor: { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
                } : { delay: 0.3, duration: 0.5, type: "spring" }}
                whileHover={{ scale: 1.03, y: -5, boxShadow: "0 20px 40px rgba(16, 185, 129, 0.3)" }}
              >
                {/* Inner container to clip video while allowing emojis to overflow */}
                <div className="absolute inset-0 rounded-xl sm:rounded-2xl overflow-hidden">
                  {myVideoOn ? (
                    <video
                      ref={myVideoRef}
                      className="object-cover w-full h-full scale-x-[-1]"
                      autoPlay
                      muted
                      playsInline
                    />
                  ) : (
                    <motion.div
                      className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 bg-linear-to-br from-gray-900 to-black"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                    >
                      <motion.div
                        animate={{ scale: [1, 1.1, 1] }}
                        transition={{ duration: 2, repeat: Infinity }}
                      >
                        <RiVideoOffLine size={36} className="sm:w-12 sm:h-12 mb-2 sm:mb-3" />
                      </motion.div>
                      <p className="text-sm sm:text-base md:text-lg font-medium">Camera Off</p>
                    </motion.div>
                  )}
                </div>
                {!myMicOn && (
                  <motion.div
                    className="absolute bottom-2 sm:bottom-3 md:bottom-4 right-2 sm:right-3 md:right-4 bg-red-600 text-[10px] sm:text-xs px-2 sm:px-3 py-1 sm:py-1.5 rounded-full flex items-center gap-1 shadow-lg"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 200 }}
                  >
                    <RiMicOffLine size={12} className="sm:w-3.5 sm:h-3.5" />
                    <span className="hidden sm:inline">Muted</span>
                  </motion.div>
                )}
                <motion.div
                  className="absolute top-2 sm:top-3 md:top-4 left-2 sm:left-3 md:left-4 bg-linear-to-r from-emerald-500 to-teal-500 text-white text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl shadow-[0_0_15px_rgba(16,185,129,0.5)] backdrop-blur-sm border border-white/20"
                  initial={{ x: -50, opacity: 0, scale: 0.8 }}
                  animate={{ x: 0, opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
                  whileHover={{ scale: 1.05, boxShadow: "0 0 25px rgba(16,185,129,0.7)" }}
                >
                  <span className="hidden sm:inline">✨ {me.name || 'You'} (You)</span>
                  <span className="sm:hidden">✨ {me.name || 'You'}</span>
                </motion.div>
                {isSharing && (
                  <motion.div
                    className="absolute top-2 sm:top-3 md:top-4 right-2 sm:right-3 md:right-4 bg-purple-600/90 text-white text-[10px] sm:text-xs font-medium px-2 sm:px-3 py-1 sm:py-1.5 rounded-full shadow-lg"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                  >
                    🖥️ Sharing Screen
                  </motion.div>
                )}
                <motion.button
                  whileHover={{ scale: 1.1, backgroundColor: 'rgba(255,255,255,0.2)' }}
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setSpotlightId(prev => prev === 'local' ? null : 'local');
                  }}
                  className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm text-white p-2 rounded-full border border-white/10 hover:border-white/30 transition z-10"
                  title={spotlightId === 'local' ? 'Exit Fullscreen' : 'Fullscreen'}
                >
                  {spotlightId === 'local' ? <RiFullscreenExitLine className="w-4 h-4" /> : <RiFullscreenLine className="w-4 h-4" />}
                </motion.button>
                <TileReactions userId={me.userId} />
              </motion.div>

              {/* Remote participants */}
              {participants.map((uid, index) => (
                <motion.div
                  key={uid}
                  className={`relative rounded-xl sm:rounded-2xl bg-linear-to-br from-gray-900 to-black flex items-center justify-center w-full h-full min-h-[250px] max-h-[400px] border-2 cursor-pointer ${
                    activeSpeakers[uid]
                      ? 'border-emerald-400'
                      : 'border-blue-500/40 shadow-[0_0_10px_rgba(59,130,246,0.2)]'
                  }`}
                  style={{ overflow: 'visible' }}
                  onClick={(e) => {
                    if (e.target === e.currentTarget || e.target.tagName === 'VIDEO') {
                      setSpotlightId(spotlightId === uid ? null : uid);
                    }
                  }}
                  initial={{ scale: 0.8, opacity: 0, y: 20 }}
                  animate={activeSpeakers[uid] ? {
                    scale: 1,
                    opacity: 1,
                    y: 0,
                    boxShadow: [
                      '0 0 20px rgba(16, 185, 129, 0.6)',
                      '0 0 40px rgba(16, 185, 129, 0.9)',
                      '0 0 20px rgba(16, 185, 129, 0.6)'
                    ],
                    borderColor: [
                      'rgba(16, 185, 129, 0.8)',
                      'rgba(16, 185, 129, 1)',
                      'rgba(16, 185, 129, 0.8)'
                    ]
                  } : { scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.8, opacity: 0, y: 20 }}
                  transition={activeSpeakers[uid] ? {
                    scale: { delay: 0.3 + (index * 0.1), duration: 0.5, type: "spring" },
                    opacity: { delay: 0.3 + (index * 0.1), duration: 0.5, type: "spring" },
                    y: { delay: 0.3 + (index * 0.1), duration: 0.5, type: "spring" },
                    boxShadow: { duration: 1.5, repeat: Infinity, ease: "easeInOut" },
                    borderColor: { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
                  } : { delay: 0.3 + (index * 0.1), duration: 0.5, type: "spring" }}
                  whileHover={{ scale: 1.03, y: -5, boxShadow: "0 20px 40px rgba(59, 130, 246, 0.3)" }}
                >
                  {/* Inner container to clip video while allowing emojis to overflow */}
                  <div className="absolute inset-0 rounded-xl sm:rounded-2xl overflow-hidden">
                    {remoteMedia[uid]?.videoOn === false ? (
                      <motion.div
                        className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 bg-linear-to-br from-gray-900 to-black"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.3 }}
                      >
                        <motion.div
                          animate={{ scale: [1, 1.1, 1] }}
                          transition={{ duration: 2, repeat: Infinity }}
                        >
                          <RiVideoOffLine size={36} className="sm:w-12 sm:h-12 mb-2 sm:mb-3" />
                        </motion.div>
                        <p className="text-sm sm:text-base md:text-lg font-medium">Camera Off</p>
                      </motion.div>
                    ) : (
                      <video
                        ref={(el) => {
                          if (!el) return;
                          const stream = remoteStreams[uid];
                          // Only update srcObject if it's different to prevent glitching
                          if (stream && el.srcObject !== stream) {
                            el.srcObject = stream;
                            el.play().catch(e => console.log('Remote play error:', e));
                          }
                        }}
                        className="object-cover w-full h-full scale-x-[1]"
                        autoPlay
                        playsInline
                      />
                    )}
                  </div>
                  {/* Hidden audio element ensures remote audio plays even if video is off / autoplay policy */}
                  <audio
                    ref={(el) => {
                      if (!el) return;
                      const stream = remoteStreams[uid];
                      // Only update srcObject if it's different to prevent audio glitching
                      if (stream && el.srcObject !== stream) {
                        el.srcObject = stream;
                        const p = el.play();
                        if (p) p.catch(() => { });
                      }
                    }}
                    className="hidden"
                    autoPlay
                    playsInline
                    controls={false}
                  />
                  <motion.div
                    className="absolute top-2 sm:top-3 md:top-4 left-2 sm:left-3 md:left-4 bg-linear-to-r from-blue-500 to-indigo-500 text-white text-xs sm:text-sm font-semibold px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl shadow-[0_0_15px_rgba(59,130,246,0.5)] backdrop-blur-sm border border-white/20"
                    initial={{ x: -50, opacity: 0, scale: 0.8 }}
                    animate={{ x: 0, opacity: 1, scale: 1 }}
                    transition={{ delay: 0.5 + (index * 0.1), type: "spring", stiffness: 200 }}
                    whileHover={{ scale: 1.05, boxShadow: "0 0 25px rgba(59,130,246,0.7)" }}
                  >
                    👤 {userMeta[uid]?.name || 'User'}
                  </motion.div>
                  {/* Removed speaking indicator - activeSpeakers[uid] */}
                  {false && activeSpeakers[uid] && (
                    <motion.div
                      className="absolute top-2 sm:top-3 md:top-4 right-2 sm:right-3 md:right-4 bg-amber-500 text-black text-[10px] sm:text-xs font-bold px-3 sm:px-4 py-1.5 sm:py-2 rounded-full shadow-[0_0_20px_rgba(251,191,36,0.8)] border-2 border-amber-300"
                      initial={{ scale: 0, opacity: 0, rotate: -180 }}
                      animate={{
                        scale: [1, 1.1, 1],
                        opacity: 1,
                        rotate: 0,
                        boxShadow: [
                          "0 0 20px rgba(251,191,36,0.8)",
                          "0 0 30px rgba(251,191,36,1)",
                          "0 0 20px rgba(251,191,36,0.8)"
                        ]
                      }}
                      transition={{
                        scale: { duration: 0.8, repeat: Infinity, repeatType: "reverse" },
                        opacity: { duration: 0.3 },
                        rotate: { duration: 0.4, type: "spring" }
                      }}
                    >
                      🎤 Speaking
                    </motion.div>
                  )}
                  {remoteMedia[uid]?.micOn === false ? (
                    <motion.div
                      className="absolute bottom-2 sm:bottom-3 md:bottom-4 right-2 sm:right-3 md:right-4 bg-red-600 text-white text-[10px] sm:text-xs font-medium px-2 sm:px-3 py-1 sm:py-1.5 rounded-full backdrop-blur-sm shadow-lg flex items-center gap-1"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.6 + (index * 0.1), type: "spring" }}
                    >
                      <RiMicOffLine size={12} className="sm:w-3.5 sm:h-3.5" />
                      <span className="hidden sm:inline">Muted</span>
                    </motion.div>
                  ) : (
                    <motion.div
                      className="absolute bottom-2 sm:bottom-3 md:bottom-4 right-2 sm:right-3 md:right-4 bg-emerald-500 text-white text-[10px] sm:text-xs font-medium px-2 sm:px-3 py-1 sm:py-1.5 rounded-full backdrop-blur-sm shadow-lg flex items-center gap-1"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.6 + (index * 0.1), type: "spring" }}
                    >
                      <motion.span
                        className="w-1.5 h-1.5 sm:w-2 sm:h-2 bg-white rounded-full"
                        animate={{
                          scale: [1, 1.3, 1],
                          opacity: [1, 0.5, 1]
                        }}
                        transition={{ duration: 2, repeat: Infinity }}
                      ></motion.span>
                      <span className="hidden sm:inline">Live</span>
                    </motion.div>
                  )}
                  <motion.button
                    whileHover={{ scale: 1.1, backgroundColor: 'rgba(255,255,255,0.2)' }}
                    whileTap={{ scale: 0.9 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setSpotlightId(prev => prev === uid ? null : uid);
                    }}
                    className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm text-white p-2 rounded-full border border-white/10 hover:border-white/30 transition z-10"
                    title={spotlightId === uid ? 'Exit Fullscreen' : 'Fullscreen'}
                  >
                    {spotlightId === uid ? <RiFullscreenExitLine className="w-4 h-4" /> : <RiFullscreenLine className="w-4 h-4" />}
                  </motion.button>
                  <TileReactions userId={uid} />
                </motion.div>
              ))}

              {/* Show placeholder when waiting for participants */}
              {participants.length === 0 && (
                <motion.div
                  className="rounded-xl sm:rounded-2xl border-2 border-dashed border-gray-700/50 bg-black/30 flex flex-col items-center justify-center p-6 sm:p-8 md:p-12 w-full h-full min-h-[250px] max-h-[400px]"
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                >
                  <motion.div
                    className="text-4xl sm:text-5xl md:text-6xl mb-3 sm:mb-4"
                    animate={{
                      y: [0, -10, 0],
                      rotate: [0, 5, -5, 0]
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      repeatType: "reverse"
                    }}
                  >
                    👥
                  </motion.div>
                  <motion.p
                    className="text-gray-300 text-sm sm:text-base md:text-lg font-medium mb-1 sm:mb-2 text-center"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.7 }}
                  >
                    Waiting for others to join...
                  </motion.p>
                  <motion.p
                    className="text-gray-500 text-xs sm:text-sm text-center mb-3 sm:mb-4"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.9 }}
                  >
                    Share your invite link to start the call
                  </motion.p>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      const rid = roomId || roomParam;
                      if (!rid) return;
                      navigator.clipboard.writeText(rid).then(() => {
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 3000);
                      });
                    }}
                    className="mt-2 sm:mt-4 px-4 sm:px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs sm:text-sm font-medium transition-all"
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 1.1 }}
                  >
                    {linkCopied ? '✅ Link Copied!' : '🔗 Copy Invite Link'}
                  </motion.button>
                </motion.div>
              )}
            </div>
          </div>

          {/* --- Control Bar --- */}
          <motion.div
            className="bg-black/80 backdrop-blur-lg border-t border-gray-800 px-3 sm:px-4 md:px-6 py-3 sm:py-4 md:py-5"
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <div className="flex justify-center items-center gap-2 sm:gap-3 md:gap-4 flex-wrap">
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleMyMic}
                transition={{ duration: 0.15 }}
                className={`p-4 sm:p-5 rounded-full shadow-2xl transition-all duration-300 border-2 ${myMicOn
                  ? "bg-linear-to-br from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-white border-gray-600"
                  : "bg-linear-to-br from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white border-red-500"
                  }`}
                title={myMicOn ? "Mute microphone" : "Unmute microphone"}
              >
                {myMicOn ? <RiMicLine className="w-6 h-6 sm:w-7 sm:h-7" /> : <RiMicOffLine className="w-6 h-6 sm:w-7 sm:h-7" />}
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleMyVideo}
                transition={{ duration: 0.15 }}
                className={`p-4 sm:p-5 rounded-full shadow-2xl transition-all duration-300 border-2 ${myVideoOn
                  ? "bg-linear-to-br from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-white border-gray-600"
                  : "bg-linear-to-br from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white border-red-500"
                  }`}
                title={myVideoOn ? "Turn off camera" : "Turn on camera"}
              >
                {myVideoOn ? <RiVideoLine className="w-6 h-6 sm:w-7 sm:h-7" /> : <RiVideoOffLine className="w-6 h-6 sm:w-7 sm:h-7" />}
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleScreenShare}
                transition={{ duration: 0.15 }}
                className={`px-4 sm:px-5 md:px-7 py-3 sm:py-4 rounded-full shadow-2xl text-xs sm:text-sm font-bold transition-all duration-300 border-2 ${isSharing
                  ? 'bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-400'
                  : 'bg-linear-to-br from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-white border-gray-600'
                  }`}
                title={isSharing ? "Stop sharing screen" : "Share your screen"}
              >
                <span className="hidden sm:inline">{isSharing ? '🛑 Stop Share' : '🖥️ Share Screen'}</span>
                <span className="sm:hidden">{isSharing ? '🛑' : '🖥️'}</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="p-4 sm:p-5 rounded-full shadow-2xl bg-linear-to-br from-gray-700 to-gray-800 hover:from-indigo-600 hover:to-purple-600 text-white transition-all border-2 border-gray-600 hover:border-purple-500"
                title="Invite participants"
                onClick={() => {
                  const rid = roomId || roomParam;
                  if (!rid) return;
                  navigator.clipboard.writeText(rid).then(() => {
                    pushToast('🔗 Room ID copied to clipboard!', 'success');
                    setLinkCopied(true);
                    setTimeout(() => setLinkCopied(false), 3000);
                  });
                }}
              >
                <RiUserAddLine className="w-6 h-6 sm:w-7 sm:h-7" />
              </motion.button>

              {/* Emoji Reactions Button */}
              <motion.div className="relative">
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className={`p-4 sm:p-5 rounded-full shadow-2xl transition-all text-2xl border-2 ${showEmojiPicker
                      ? 'bg-linear-to-br from-emerald-600 to-teal-600 border-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.6)]'
                      : 'bg-linear-to-br from-gray-700 to-gray-800 hover:from-yellow-600 hover:to-orange-600 border-gray-600 hover:border-yellow-500'
                    }`}
                  title="Send emoji reaction"
                  onClick={() => setShowEmojiPicker(v => !v)}
                >
                  😊
                </motion.button>

                {showEmojiPicker && (
                  <motion.div
                    ref={emojiPickerRef}
                    initial={{ opacity: 0, scale: 0.9, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 6 }}
                    transition={{ type: 'spring', stiffness: 180, damping: 18 }}
              className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 
            bg-linear-to-br from-gray-900 via-gray-800 to-black 
                 border border-emerald-400/40 rounded-2xl p-3 
                 grid grid-cols-3 gap-3 text-2xl 
                 shadow-[0_0_25px_rgba(16,185,129,0.35)] 
            z-9999 backdrop-blur-xl w-44 sm:w-52"
                  >
                    {popularEmojis.map((em, idx) => (
                      <motion.button
                        key={em}
                        onClick={() => sendReaction(em)}
                        className="flex items-center justify-center text-2xl sm:text-3xl 
                     hover:scale-110 active:scale-95 transition-transform duration-150
                     bg-white/5 hover:bg-white/10 rounded-xl p-2 border border-white/10 
                     shadow-sm hover:shadow-[0_0_10px_rgba(255,255,255,0.15)]"
                        title={em}
                        type="button"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: idx * 0.02, duration: 0.15 }}
                      >
                        {em}
                      </motion.button>
                    ))}
                  </motion.div>
                )}
              </motion.div>


            </div>
          </motion.div>
        </motion.div>
      )}
      {/* Fullscreen / Spotlight overlay */}
      {spotlightId && (
        <motion.div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
        >
          <div className="absolute top-3 left-3 flex items-center gap-2 z-50">
            <motion.button
              whileHover={{ scale: 1.05, backgroundColor: 'rgba(239, 68, 68, 0.3)' }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setSpotlightId(null);
              }}
              className="px-4 py-2 rounded-lg bg-red-600/80 hover:bg-red-500 text-sm font-semibold text-white border border-red-500/50 shadow-lg backdrop-blur-sm transition-all"
            >
              ✕ Exit Fullscreen
            </motion.button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4">
            <motion.div
              className="relative w-full max-w-7xl h-full flex items-center justify-center"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              {(() => {
                const isLocal = spotlightId === 'local';
                const uid = isLocal ? me.userId : spotlightId;
                const mediaInfo = isLocal ? { videoOn: myVideoOn, micOn: myMicOn } : remoteMedia[uid] || {};
                const stream = isLocal ? streamRef.current : remoteStreamsRef.current.get(uid);
                if (!mediaInfo.videoOn || !stream) {
                  return (
                    <div className="w-full h-full max-h-[85vh] flex flex-col items-center justify-center rounded-2xl border-2 border-gray-700 bg-linear-to-br from-gray-900 to-black">
                      <RiVideoOffLine className="w-16 h-16 mb-4 text-gray-500" />
                      <p className="text-gray-300 text-lg font-semibold">Camera Off</p>
                    </div>
                  );
                }
                return (
                  <video
                    ref={(el) => { if (el && stream) { el.srcObject = stream; el.play().catch(() => { }); } }}
                    className={`w-full h-full object-contain ${isLocal ? 'scale-x-[-1]' : ''}`}
                    autoPlay
                    playsInline
                    muted={isLocal}
                  />
                );
              })()}
              {/* Reactions in spotlight */}
              {(() => {
                const isLocal = spotlightId === 'local';
                const uid = isLocal ? me.userId : spotlightId;
                return <TileReactions userId={uid} />;
              })()}
              <div className="absolute bottom-4 left-4 bg-white/10 backdrop-blur-sm px-4 py-2 rounded-xl flex items-center gap-3 border border-white/10">
                <span className="text-sm sm:text-base font-medium text-white flex items-center gap-2">
                  {spotlightId === 'local' ? 'You' : (userMeta[spotlightId]?.name || 'User')}
                </span>
                {spotlightId !== 'local' && remoteMedia[spotlightId]?.micOn === false && (
                  <span className="text-red-400 text-xs font-semibold flex items-center gap-1"><RiMicOffLine /> Muted</span>
                )}
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
      {/* Toasts */}
      {inCall && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 space-y-2 pointer-events-none">
          {toasts.map(t => (
            <motion.div
              key={t.id}
              initial={{ y: -30, opacity: 0, scale: 0.8 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -20, opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className={`px-5 py-3 rounded-xl shadow-2xl text-sm font-semibold border-2 backdrop-blur-md ${t.type === 'warn'
                ? 'bg-yellow-900/80 border-yellow-500/70 text-yellow-100 shadow-[0_0_20px_rgba(234,179,8,0.5)]'
                : 'bg-gray-900/80 border-gray-600/70 text-gray-100 shadow-[0_0_20px_rgba(107,114,128,0.5)]'
                }`}
            >
              <span className="flex items-center gap-2">
                {t.type === 'warn' ? '⚠️' : 'ℹ️'} {t.text}
              </span>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
