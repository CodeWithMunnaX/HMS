// End-to-end API tests against a real MongoDB (MONGODB_URI_TEST, default local).
// Run with: npm test
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
delete process.env.GEMINI_API_KEY;

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

const app = require('../app');
const seedData = require('../seeders/seedData');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Bed = require('../models/Bed');

const MONGO = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/carepulse_hms_test';

const tokens = {};
const ids = {};

const login = async (email, password) => {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `login ${email}: ${res.body.message}`);
  return res.body.data.token;
};

const as = (role) => ({
  get: (url) => request(app).get(url).set('Authorization', `Bearer ${tokens[role]}`),
  post: (url, body) => request(app).post(url).set('Authorization', `Bearer ${tokens[role]}`).send(body),
  put: (url, body) => request(app).put(url).set('Authorization', `Bearer ${tokens[role]}`).send(body || {}),
  del: (url) => request(app).delete(url).set('Authorization', `Bearer ${tokens[role]}`),
});

// A date a few days ahead, so bookings never collide with the seeded ones
const futureDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

before(async () => {
  await mongoose.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await seedData();

  tokens.admin = await login('admin@carepulse.com', 'Admin@123');
  tokens.doctor = await login('priya.sharma@carepulse.com', 'Doctor@123');
  tokens.staff = await login('reception@carepulse.com', 'Staff@123');
  tokens.rahul = await login('rahul.verma@example.com', 'Patient@123');

  const rahul = await Patient.findOne({ email: 'rahul.verma@example.com' });
  const anjali = await Patient.findOne({ email: 'anjali.gupta@example.com' });
  ids.rahul = String(rahul._id);
  ids.anjali = String(anjali._id);
  ids.doctor = String((await Doctor.findOne())._id);
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('health and sign-in', () => {
  test('health check answers', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'healthy');
    assert.equal(res.body.database, 'connected');
  });

  test('wrong password is refused', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@carepulse.com', password: 'nope' });
    assert.equal(res.status, 401);
  });

  test('public sign-up always creates a patient, even if Admin is asked for', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'New Person', email: `new${Date.now()}@example.com`, password: 'Secret123', role: 'Admin' });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.role, 'Patient');
  });

  test('a demo account password cannot be changed', async () => {
    const res = await as('rahul').put('/api/auth/profile', { password: 'hijacked1' });
    assert.equal(res.status, 403);
    await login('rahul.verma@example.com', 'Patient@123');
  });

  test('pages need a sign-in', async () => {
    const res = await request(app).get('/api/appointments');
    assert.equal(res.status, 401);
  });
});

describe('a patient only sees their own records', () => {
  test("cannot open another patient's profile or history", async () => {
    assert.equal((await as('rahul').get(`/api/patients/${ids.anjali}`)).status, 404);
    assert.equal((await as('rahul').get(`/api/patients/${ids.anjali}/history`)).status, 404);
    assert.equal((await as('rahul').get(`/api/patients/${ids.rahul}`)).status, 200);
  });

  test('cannot list all patients', async () => {
    assert.equal((await as('rahul').get('/api/patients')).status, 403);
  });

  test('a patientId filter cannot widen what a patient sees', async () => {
    for (const url of ['/api/appointments', '/api/billing/invoices', '/api/prescriptions', '/api/upload/files']) {
      const res = await as('rahul').get(`${url}?patientId=${ids.anjali}`);
      assert.equal(res.status, 200, url);
      const others = res.body.data.filter((r) => r.patient && String(r.patient._id || r.patient) !== ids.rahul);
      assert.equal(others.length, 0, `${url} leaked another patient's records`);
    }
  });

  test("cannot open another patient's appointment, bill or prescription", async () => {
    const appts = (await as('admin').get('/api/appointments')).body.data;
    const other = appts.find((a) => String(a.patient._id) !== ids.rahul);
    assert.ok(other, 'seed has an appointment for someone else');
    assert.equal((await as('rahul').get(`/api/appointments/${other._id}`)).status, 404);
    assert.equal((await as('rahul').put(`/api/appointments/${other._id}`, { status: 'Cancelled' })).status, 404);

    const bills = (await as('admin').get('/api/billing/invoices')).body.data;
    const otherBill = bills.find((b) => String(b.patient._id) !== ids.rahul);
    if (otherBill) assert.equal((await as('rahul').get(`/api/billing/invoices/${otherBill._id}`)).status, 404);
  });
});

describe('booking a visit', () => {
  const date = futureDate(3);
  let apptId;

  test('missing details give a clear message', async () => {
    const res = await as('rahul').post('/api/appointments', { doctorId: ids.doctor });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /doctor, a date and a time/);
  });

  test('a patient books for themselves even if another patient is sent', async () => {
    const res = await as('rahul').post('/api/appointments', {
      patientId: ids.anjali,
      doctorId: ids.doctor,
      appointmentDate: date,
      timeSlot: '10:00 AM - 11:00 AM',
      reasonForVisit: 'Headache for 3 days',
    });
    assert.equal(res.status, 201, res.body.message);
    assert.equal(String(res.body.data.patient._id), ids.rahul);
    assert.equal(res.body.data.tokenNumber, 1);
    apptId = res.body.data._id;
  });

  test('the booked time shows as taken and cannot be booked twice', async () => {
    const slots = await request(app).get(`/api/appointments/slots/${ids.doctor}?date=${date}`);
    const slot = slots.body.data.find((s) => s.slot === '10:00 AM - 11:00 AM');
    if (slot) assert.equal(slot.isAvailable, false);

    const again = await as('staff').post('/api/appointments', {
      patientId: ids.anjali,
      doctorId: ids.doctor,
      appointmentDate: date,
      timeSlot: '10:00 AM - 11:00 AM',
      reasonForVisit: 'Checkup',
    });
    assert.equal(again.status, 409);
  });

  test('a patient may cancel, but not mark a visit done', async () => {
    assert.equal((await as('rahul').put(`/api/appointments/${apptId}`, { status: 'Completed' })).status, 403);
    const res = await as('rahul').put(`/api/appointments/${apptId}`, { status: 'Cancelled' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'Cancelled');
  });

  test('a cancelled time can be booked again', async () => {
    const res = await as('staff').post('/api/appointments', {
      patientId: ids.anjali,
      doctorId: ids.doctor,
      appointmentDate: date,
      timeSlot: '10:00 AM - 11:00 AM',
      reasonForVisit: 'Checkup',
    });
    assert.equal(res.status, 201, res.body.message);
  });
});

describe('prescription, bill and bed', () => {
  test('a doctor writes a prescription and the patient can see it', async () => {
    const res = await as('doctor').post('/api/prescriptions', {
      patientId: ids.rahul,
      diagnosis: 'Common cold',
      medicines: [{ name: 'Paracetamol', dosage: '500mg', frequency: '1-0-1', duration: '3 Days' }],
    });
    assert.equal(res.status, 201, res.body.message);
    const mine = await as('rahul').get('/api/prescriptions');
    assert.ok(mine.body.data.some((rx) => rx.diagnosis === 'Common cold'));
  });

  test('a patient cannot write a prescription or a bill', async () => {
    assert.equal((await as('rahul').post('/api/prescriptions', { diagnosis: 'x' })).status, 403);
    assert.equal((await as('rahul').post('/api/billing/invoices', { items: [] })).status, 403);
  });

  test('front desk makes a bill and takes payment', async () => {
    const created = await as('staff').post('/api/billing/invoices', {
      patientId: ids.rahul,
      items: [{ description: 'Consultation', category: 'Consultation', quantity: 1, unitPrice: 500 }],
      taxPercent: 0,
    });
    assert.equal(created.status, 201, created.body.message);
    const inv = created.body.data;

    assert.equal((await as('staff').put(`/api/billing/invoices/${inv._id}/pay`, { amount: -5 })).status, 400);

    const paid = await as('staff').put(`/api/billing/invoices/${inv._id}/pay`, { amount: inv.totalAmount, paymentMethod: 'Cash' });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.data.paymentStatus, 'Paid');
    assert.equal((await as('staff').put(`/api/billing/invoices/${inv._id}/pay`, { amount: 1 })).status, 400);

    assert.equal((await as('rahul').get(`/api/billing/invoices/${inv._id}`)).status, 200);
  });

  test('staff admit and discharge a patient; a patient cannot', async () => {
    const bed = await Bed.findOne({ status: 'Available' });
    assert.equal((await as('rahul').put(`/api/beds/${bed._id}/allocate`, { patientId: ids.rahul })).status, 403);
    const admit = await as('staff').put(`/api/beds/${bed._id}/allocate`, { patientId: ids.anjali });
    assert.equal(admit.status, 200, admit.body.message);
    assert.equal((await as('staff').put(`/api/beds/${bed._id}/allocate`, { patientId: ids.rahul })).status, 400);
    const other = await Bed.findOne({ status: 'Available', _id: { $ne: bed._id } });
    assert.equal((await as('staff').put(`/api/beds/${other._id}/allocate`, { patientId: ids.anjali })).status, 400, 'one patient, one bed');
    const out = await as('staff').put(`/api/beds/${bed._id}/discharge`);
    assert.equal(out.status, 200);
    assert.match(out.body.message, /gone home/);
    assert.equal((await as('staff').put(`/api/beds/${bed._id}/discharge`)).status, 400, 'empty bed cannot be discharged');
  });
});

describe('help chat and scan reader', () => {
  test('works without an AI key, using hospital data', async () => {
    const res = await request(app).post('/api/chatbot/query').send({ message: 'which doctors are there?' });
    assert.equal(res.status, 200);
    assert.equal(res.body.source, 'data');
    assert.match(res.body.reply, /Dr\./);
  });

  test("a visitor cannot get a patient's details", async () => {
    const res = await request(app).post('/api/chatbot/query').send({ message: 'tell me about Anjali Gupta phone' });
    assert.equal(res.status, 200);
    const anjali = await Patient.findById(ids.anjali);
    assert.ok(!res.body.reply.includes(anjali.phone), 'phone number leaked to a visitor');
  });

  test('a patient can ask about their own visit', async () => {
    const res = await as('rahul').post('/api/chatbot/query', { message: 'when is my appointment?' });
    assert.equal(res.status, 200);
    assert.match(res.body.reply, /visit|token/i);
  });

  test('empty question is refused', async () => {
    assert.equal((await request(app).post('/api/chatbot/query').send({ message: '  ' })).status, 400);
  });

  test('scan reader needs a staff sign-in and never invents a report', async () => {
    assert.equal((await request(app).post('/api/ai/analyze-scan').send({})).status, 401);
    assert.equal((await as('rahul').post('/api/ai/analyze-scan', {})).status, 403);
    const res = await as('doctor').post('/api/ai/analyze-scan', { imageBase64: 'aGVsbG8=', scanCategory: 'Chest X-Ray' });
    assert.equal(res.status, 503);
  });

  test('scan reader will not fetch arbitrary addresses', async () => {
    const res = await as('doctor').post('/api/ai/analyze-scan', { fileUrl: 'http://169.254.169.254/latest/meta-data' });
    assert.equal(res.status, 400);
  });
});
