import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

// Free public STUN servers let two browsers find a direct route to each other.
// Calls between very strict networks would also need a TURN relay.
const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const SOCKET_URL = new URL(API_BASE_URL, window.location.href).origin;

async function getCameraAndMic() {
  try {
    return { stream: await navigator.mediaDevices.getUserMedia({ video: true, audio: true }), note: '' };
  } catch {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      return { stream, note: 'Camera not available. Joined with audio only.' };
    } catch {
      return { stream: null, note: 'Camera and microphone are blocked. Allow them in the browser to be seen and heard.' };
    }
  }
}

/**
 * One-to-one WebRTC call for an appointment.
 * The person who joins second sends the offer, so the two sides never both offer at once.
 *
 * phase: 'starting' | 'waiting' | 'connecting' | 'connected' | 'error'
 */
export function useVideoCall(appointmentId, enabled) {
  const [phase, setPhase] = useState('starting');
  const [error, setError] = useState('');
  const [mediaNote, setMediaNote] = useState('');
  const [peer, setPeer] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [messages, setMessages] = useState([]);
  const [connectedAt, setConnectedAt] = useState(null);

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const screenRef = useRef(null);
  const pendingCandidates = useRef([]);

  const closePeer = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    pendingCandidates.current = [];
    setRemoteStream(null);
    setConnectedAt(null);
  }, []);

  const createPeer = useCallback(() => {
    closePeer();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;
    localRef.current?.getTracks().forEach((track) => pc.addTrack(track, localRef.current));
    // Receive video even if this side has no camera
    if (!localRef.current?.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' });
    if (!localRef.current?.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'recvonly' });

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socketRef.current?.emit('signal', { candidate });
    };
    pc.ontrack = ({ streams }) => setRemoteStream(streams[0]);
    pc.onconnectionstatechange = () => {
      if (pc !== pcRef.current) return;
      if (pc.connectionState === 'connected') {
        setPhase('connected');
        setConnectedAt((t) => t || Date.now());
      } else if (pc.connectionState === 'failed') {
        setPhase('error');
        setError('Could not connect the video. One of the networks may be blocking direct calls.');
      }
    };
    return pc;
  }, [closePeer]);

  useEffect(() => {
    if (!enabled || !appointmentId) return undefined;
    let cancelled = false;

    const start = async () => {
      setPhase('starting');
      setError('');
      setMessages([]);
      setPeer(null);

      const { stream, note } = await getCameraAndMic();
      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      localRef.current = stream;
      setLocalStream(stream);
      setMediaNote(note);
      setMicOn(!!stream?.getAudioTracks().length);
      setCameraOn(!!stream?.getVideoTracks().length);

      const socket = io(SOCKET_URL, {
        path: '/socket.io',
        auth: { token: localStorage.getItem('carepulse_token') },
        transports: ['websocket', 'polling'],
      });
      socketRef.current = socket;

      socket.on('connect_error', () => {
        setPhase('error');
        setError('Could not reach the call server. If the server was asleep, wait a minute and try again.');
      });

      socket.on('connect', () => {
        socket.emit('join', { appointmentId }, async (res) => {
          if (!res?.ok) {
            setPhase('error');
            setError(res?.error || 'Could not join the call.');
            return;
          }
          if (res.peer) {
            // The other person is already here: this side starts the connection
            setPeer(res.peer);
            setPhase('connecting');
            const pc = createPeer();
            await pc.setLocalDescription(await pc.createOffer());
            socket.emit('signal', { description: pc.localDescription });
          } else {
            setPhase('waiting');
          }
        });
      });

      socket.on('peer-joined', (who) => {
        setPeer(who);
        setPhase('connecting');
        createPeer(); // wait for their offer
      });

      socket.on('peer-left', () => {
        closePeer();
        setPhase('waiting');
      });

      socket.on('signal', async ({ description, candidate }) => {
        try {
          if (description) {
            const pc = pcRef.current || createPeer();
            await pc.setRemoteDescription(description);
            for (const c of pendingCandidates.current.splice(0)) await pc.addIceCandidate(c);
            if (description.type === 'offer') {
              await pc.setLocalDescription(await pc.createAnswer());
              socket.emit('signal', { description: pc.localDescription });
            }
          } else if (candidate) {
            const pc = pcRef.current;
            if (pc?.remoteDescription) await pc.addIceCandidate(candidate);
            else pendingCandidates.current.push(candidate);
          }
        } catch (err) {
          console.warn('[call] signaling error', err);
        }
      });

      socket.on('chat', (message) => setMessages((prev) => [...prev, { ...message, mine: false }]));
    };

    start();

    return () => {
      cancelled = true;
      socketRef.current?.emit('leave');
      socketRef.current?.disconnect();
      socketRef.current = null;
      closePeer();
      screenRef.current?.getTracks().forEach((t) => t.stop());
      screenRef.current = null;
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
      setLocalStream(null);
      setSharing(false);
    };
  }, [appointmentId, enabled, createPeer, closePeer]);

  const toggleMic = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicOn(track.enabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCameraOn(track.enabled);
  }, []);

  const videoSender = () => pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');

  const stopSharing = useCallback(async () => {
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    setSharing(false);
    const camera = localRef.current?.getVideoTracks()[0];
    const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');
    if (sender && camera) await sender.replaceTrack(camera);
  }, []);

  const toggleShare = useCallback(async () => {
    if (sharing) return stopSharing();
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = screen;
      const track = screen.getVideoTracks()[0];
      track.onended = () => stopSharing();
      const sender = videoSender();
      if (sender) await sender.replaceTrack(track);
      setSharing(true);
    } catch {
      // The person closed the screen picker
    }
  }, [sharing, stopSharing]);

  const sendMessage = useCallback((text) => {
    const socket = socketRef.current;
    if (!socket || !text.trim()) return;
    socket.emit('chat', { text }, (res) => {
      if (res?.ok) setMessages((prev) => [...prev, { ...res.message, mine: true }]);
    });
  }, []);

  return {
    phase, error, mediaNote, peer, localStream, remoteStream, connectedAt,
    micOn, cameraOn, sharing, messages,
    hasMic: !!localStream?.getAudioTracks().length,
    hasCamera: !!localStream?.getVideoTracks().length,
    canShare: typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia,
    toggleMic, toggleCamera, toggleShare, sendMessage,
  };
}
