// Video call signaling: only the appointment's doctor and patient can join,
// and offers, candidates and chat reach the other person.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const request = require('supertest');
const { io: connect } = require('socket.io-client');

const app = require('../app');
const seedData = require('../seeders/seedData');
const { attachTelehealth } = require('../lib/telehealth');
const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const User = require('../models/User');

const MONGO =
  (process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/carepulse_hms_test') + '_telehealth';

let server;
let url;
let io;
const tokens = {};
let appointmentId;
const sockets = [];

const login = async (email, password) => {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, res.body.message);
  return res.body.data.token;
};

const open = (token) =>
  new Promise((resolve, reject) => {
    const s = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', (err) => reject(err));
  });

const join = (socket, id) => new Promise((resolve) => socket.emit('join', { appointmentId: id }, resolve));
const next = (socket, event) => new Promise((resolve) => socket.once(event, resolve));

before(async () => {
  await mongoose.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await seedData();

  tokens.doctor = await login('priya.sharma@carepulse.com', 'Doctor@123');
  tokens.rahul = await login('rahul.verma@example.com', 'Patient@123');
  tokens.admin = await login('admin@carepulse.com', 'Admin@123');

  // An appointment between Dr. Priya Sharma and Rahul Verma
  const priya = await User.findOne({ email: 'priya.sharma@carepulse.com' });
  const doctor = await Doctor.findOne({ user: priya._id });
  const rahul = await Patient.findOne({ email: 'rahul.verma@example.com' });
  let appt = await Appointment.findOne({ doctor: doctor._id, patient: rahul._id, status: { $ne: 'Cancelled' } });
  if (!appt) {
    appt = await Appointment.create({
      appointmentNumber: 'APT-TEST-VIDEO',
      patient: rahul._id,
      doctor: doctor._id,
      department: doctor.department || 'General Medicine',
      appointmentDate: new Date(),
      timeSlot: '10:00 AM',
      tokenNumber: 99,
      reasonForVisit: 'Video follow-up',
    });
  }
  appointmentId = String(appt._id);

  server = http.createServer(app);
  io = attachTelehealth(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  sockets.forEach((s) => s.close());
  io.close();
  await new Promise((r) => server.close(r));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('video call signaling', () => {
  test('a connection without a valid token is refused', async () => {
    await assert.rejects(open('not-a-token'), /Not signed in/);
  });

  test('someone outside the appointment cannot join', async () => {
    const admin = await open(tokens.admin);
    const res = await join(admin, appointmentId);
    assert.equal(res.ok, false);
    admin.close();
  });

  test('doctor and patient join, exchange signals and chat', async () => {
    const doctor = await open(tokens.doctor);
    const first = await join(doctor, appointmentId);
    assert.equal(first.ok, true);
    assert.equal(first.role, 'Doctor');
    assert.equal(first.peer, null);

    const patient = await open(tokens.rahul);
    const joined = next(doctor, 'peer-joined');
    const second = await join(patient, appointmentId);
    assert.equal(second.ok, true);
    assert.equal(second.role, 'Patient');
    assert.equal(second.peer.role, 'Doctor');
    assert.equal((await joined).role, 'Patient');

    const offer = next(patient, 'signal');
    doctor.emit('signal', { description: { type: 'offer', sdp: 'v=0' } });
    assert.equal((await offer).description.type, 'offer');

    const chat = next(doctor, 'chat');
    const sent = await new Promise((r) => patient.emit('chat', { text: '  I can hear you  ' }, r));
    assert.equal(sent.ok, true);
    const received = await chat;
    assert.equal(received.text, 'I can hear you');
    assert.equal(received.role, 'Patient');

    const left = next(doctor, 'peer-left');
    patient.emit('leave');
    await left;
    doctor.close();
    patient.close();
  });

  test('an unknown appointment id is refused', async () => {
    const doctor = await open(tokens.doctor);
    assert.equal((await join(doctor, 'abc')).ok, false);
    assert.equal((await join(doctor, new mongoose.Types.ObjectId().toString())).ok, false);
    doctor.close();
  });
});
