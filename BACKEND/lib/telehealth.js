// Signaling for 1:1 video consultations.
//
// The browsers talk to each other directly over WebRTC; this server only passes
// their connection offers, answers and network candidates along, and relays
// in-call chat. Each appointment is one room, and only that appointment's
// doctor and patient may join it, at most two people at a time.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { getJwtSecret } = require('../config/jwt');
const { canAccessPatient } = require('../middlewares/access');
const User = require('../models/User');
const Appointment = require('../models/Appointment');

const MAX_CHAT_LENGTH = 1000;
const MAX_SIGNAL_BYTES = 64 * 1024;

const roomName = (appointmentId) => `appointment:${appointmentId}`;

// Returns the caller's role in the appointment, or null if they are not part of it
async function roleInAppointment(user, appointmentId) {
  if (!mongoose.isValidObjectId(appointmentId)) return null;
  const appointment = await Appointment.findById(appointmentId)
    .populate({ path: 'patient', select: 'user' })
    .populate({ path: 'doctor', select: 'user' })
    .lean();
  if (!appointment || appointment.status === 'Cancelled') return null;
  const uid = String(user._id);
  if (appointment.doctor && String(appointment.doctor.user) === uid) {
    return (await canAccessPatient(user, appointment.patient)) ? 'Doctor' : null;
  }
  if (appointment.patient && String(appointment.patient.user) === uid) return 'Patient';
  return null;
}

function attachTelehealth(httpServer, { allowedOrigins = [] } = {}) {
  const io = new Server(httpServer, {
    path: '/socket.io',
    cors: { origin: allowedOrigins.length ? allowedOrigins : true },
    maxHttpBufferSize: MAX_SIGNAL_BYTES,
  });

  // Same JWT as the REST API, sent in the handshake
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Not signed in'));
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id).select('name role').lean();
      if (!user) return next(new Error('Not signed in'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Not signed in'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    socket.on('join', async ({ appointmentId } = {}, ack = () => {}) => {
      try {
        const role = await roleInAppointment(user, appointmentId);
        if (!role) return ack({ ok: false, error: 'You are not part of this appointment.' });

        const room = roomName(appointmentId);
        const others = (await io.in(room).fetchSockets()).filter((s) => s.id !== socket.id);
        // A second tab of the same person replaces the first one
        others.filter((s) => String(s.data.user._id) === String(user._id)).forEach((s) => s.disconnect(true));
        const peers = others.filter((s) => String(s.data.user._id) !== String(user._id));
        if (peers.length >= 1 && peers.some((s) => s.data.role === role)) {
          return ack({ ok: false, error: 'Someone else is already in this call.' });
        }

        socket.data.room = room;
        socket.data.role = role;
        await socket.join(room);
        socket.to(room).emit('peer-joined', { name: user.name, role });
        ack({
          ok: true,
          role,
          peer: peers[0] ? { name: peers[0].data.user.name, role: peers[0].data.role } : null,
        });
      } catch {
        ack({ ok: false, error: 'Could not join the call. Please try again.' });
      }
    });

    // WebRTC offer, answer or ICE candidate for the other person in the room
    socket.on('signal', (payload) => {
      if (!socket.data.room || !payload || typeof payload !== 'object') return;
      socket.to(socket.data.room).emit('signal', payload);
    });

    socket.on('chat', ({ text } = {}, ack = () => {}) => {
      if (!socket.data.room) return ack({ ok: false });
      const clean = String(text || '').trim().slice(0, MAX_CHAT_LENGTH);
      if (!clean) return ack({ ok: false });
      const message = { from: user.name, role: socket.data.role, text: clean, at: new Date().toISOString() };
      socket.to(socket.data.room).emit('chat', message);
      ack({ ok: true, message });
    });

    socket.on('leave', () => {
      if (!socket.data.room) return;
      socket.to(socket.data.room).emit('peer-left', { name: user.name });
      socket.leave(socket.data.room);
      socket.data.room = null;
    });

    socket.on('disconnect', () => {
      if (socket.data.room) socket.to(socket.data.room).emit('peer-left', { name: user.name });
    });
  });

  return io;
}

module.exports = { attachTelehealth, roleInAppointment };
