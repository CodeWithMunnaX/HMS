// What people may see on a public demo server, where everybody knows the staff
// passwords, and what a patient may see everywhere.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
delete process.env.GEMINI_API_KEY;

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

const app = require('../app');
const seedData = require('../seeders/seedData');
const { roleInAppointment } = require('../lib/telehealth');
const User = require('../models/User');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Bed = require('../models/Bed');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const Invoice = require('../models/Invoice');
const MedicalFile = require('../models/MedicalFile');

const MONGO = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/carepulse_hms_test';
const NAME = 'Zoya Private';
const PHONE = '+91 90000 12345';

const tokens = {};
const ids = {};

const call = (role, method, url, body) => {
  const req = request(app)[method](url).set('Authorization', `Bearer ${tokens[role]}`);
  return body ? req.send(body) : req;
};
const login = async (email, password) =>
  (await request(app).post('/api/auth/login').send({ email, password })).body.data.token;

before(async () => {
  await mongoose.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await seedData();

  tokens.Admin = await login('admin@carepulse.com', 'Admin@123');
  tokens.Doctor = await login('priya.sharma@carepulse.com', 'Doctor@123');
  tokens.Receptionist = await login('reception@carepulse.com', 'Staff@123');
  tokens.rahul = await login('rahul.verma@example.com', 'Patient@123');

  const signUp = await request(app).post('/api/auth/register')
    .send({ name: NAME, email: 'zoya@private.com', password: 'Secret@123', phone: PHONE });
  tokens.zoya = signUp.body.data.token;

  const zoya = await Patient.findOne({ name: NAME });
  const user = await User.findOne({ email: 'priya.sharma@carepulse.com' });
  const doctor = await Doctor.findOne({ user: user._id });
  const record = { patient: zoya._id, doctor: doctor._id };
  Object.assign(ids, { zoya: String(zoya._id), doctor: String(doctor._id) });
  ids.visit = String((await Appointment.create({
    ...record, appointmentNumber: 'APT-ZOYA', department: 'Cardiology', appointmentDate: new Date(),
    timeSlot: '04:00 PM - 05:00 PM', tokenNumber: 9, reasonForVisit: 'Private reason',
  }))._id);
  ids.rx = String((await Prescription.create({ ...record, prescriptionId: 'RX-77777', diagnosis: 'Private illness' }))._id);
  ids.bill = String((await Invoice.create({ ...record, invoiceNumber: 'INV-ZOYA', items: [], totalAmount: 10, balanceAmount: 10 }))._id);
  ids.file = String((await MedicalFile.create({ ...record, title: 'Private file', fileUrl: 'data:,x' }))._id);
  ids.bed = String((await Bed.findOneAndUpdate({ status: 'Available' }, { status: 'Occupied', currentPatient: zoya._id }))._id);
  ids.freeBed = String((await Bed.findOne({ status: 'Available' }))._id);
});

after(async () => {
  delete process.env.PUBLIC_DEMO;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const lists = () => [
  '/api/patients', '/api/patients?search=90000', '/api/appointments', `/api/appointments?patientId=${ids.zoya}`,
  '/api/prescriptions', `/api/prescriptions?patientId=${ids.zoya}`, '/api/upload/files', `/api/upload/files?patientId=${ids.zoya}`,
  '/api/billing/invoices', '/api/billing/invoices?search=zoya', '/api/beds', '/api/dashboard/stats',
];
const mentionsZoya = (body) => /Zoya|90000 12345|Private (reason|illness|file)|zoya@/.test(JSON.stringify(body));

test('a patient sees which beds are free, but not who is in the others', async () => {
  const res = await call('rahul', 'get', '/api/beds');
  assert.equal(res.status, 200);
  assert.ok(res.body.data.some((b) => b.status === 'Occupied'));
  for (const bed of res.body.data) {
    for (const key of ['currentPatient', 'attendingDoctor', 'admittedAt', 'notes']) assert.ok(!(key in bed), key);
  }
});

test("someone else's prescription code tells a patient nothing", async () => {
  const other = await call('rahul', 'post', '/api/prescriptions/verify-qr', { qrData: 'RX-77777' });
  assert.equal(other.status, 404);
  assert.equal((await call('rahul', 'post', '/api/prescriptions/verify-qr', { qrData: ids.rx })).status, 404);
  const wrong = await call('rahul', 'post', '/api/prescriptions/verify-qr', { qrData: 'RX-99999' });
  assert.equal(other.body.message.replace('77777', ''), wrong.body.message.replace('99999', ''));
  assert.equal((await call('zoya', 'post', '/api/prescriptions/verify-qr', { qrData: 'RX-77777' })).status, 200);
});

test('in a normal hospital, staff see people who signed up', async () => {
  for (const url of ['/api/patients', '/api/appointments', '/api/billing/invoices', '/api/beds']) {
    assert.ok(mentionsZoya((await call('Admin', 'get', url)).body), url);
  }
  assert.equal((await call('Doctor', 'post', '/api/prescriptions/verify-qr', { qrData: 'RX-77777' })).status, 200);
});

test('on a public demo, staff cannot see or change people who signed up', async () => {
  process.env.PUBLIC_DEMO = 'true';
  const id = ids.zoya;
  for (const role of ['Admin', 'Doctor', 'Receptionist']) {
    for (const url of lists()) {
      const res = await call(role, 'get', url);
      assert.equal(res.status, 200, `${role} ${url}`);
      assert.ok(!mentionsZoya(res.body), `${role} ${url}`);
    }
    const chat = await call(role, 'post', '/api/chatbot/query', { message: 'zoya phone' });
    assert.ok(!mentionsZoya(chat.body), `${role} chat`);
  }
  const refused = [
    ['Admin', 'get', `/api/patients/${id}`], ['Admin', 'get', `/api/patients/${id.toUpperCase()}/history`],
    ['Admin', 'put', `/api/patients/${id}`, { age: 1 }],
    ['Admin', 'get', `/api/appointments/${ids.visit}`], ['Admin', 'put', `/api/appointments/${ids.visit}`, { status: 'Completed' }],
    ['Admin', 'post', '/api/appointments', { patientId: id, doctorId: ids.doctor, appointmentDate: '2099-01-01', timeSlot: 'x', reasonForVisit: 'x' }],
    ['Admin', 'get', `/api/prescriptions/${ids.rx}`], ['Admin', 'post', '/api/prescriptions/verify-qr', { qrData: 'RX-77777' }],
    ['Admin', 'post', `/api/prescriptions/${ids.rx}/dispense`, {}],
    ['Doctor', 'post', '/api/prescriptions', { patientId: id, diagnosis: 'x' }],
    ['Admin', 'get', `/api/billing/invoices/${ids.bill}`], ['Admin', 'put', `/api/billing/invoices/${ids.bill}/pay`, { amount: 1 }],
    ['Admin', 'post', '/api/billing/invoices', { patientId: id, items: [{ description: 'x', unitPrice: 1 }] }],
    ['Admin', 'delete', `/api/upload/files/${ids.file}`],
    ['Admin', 'put', `/api/beds/${ids.bed}/discharge`], ['Admin', 'put', `/api/beds/${ids.freeBed}/allocate`, { patientId: id }],
    ['Doctor', 'post', '/api/ai/analyze-scan', { patientId: id, imageBase64: 'aGVsbG8=' }],
  ];
  for (const [role, method, url, body] of refused) {
    const res = await call(role, method, url, body);
    assert.equal(res.status, 404, `${method} ${url}`);
    assert.ok(!mentionsZoya(res.body), `${method} ${url}`);
  }
  const doctor = await User.findOne({ email: 'priya.sharma@carepulse.com' }).lean();
  assert.equal(await roleInAppointment(doctor, ids.visit), null);

  // The person still sees their own records, and staff still see the sample patients
  assert.ok(mentionsZoya((await call('zoya', 'get', '/api/appointments')).body));
  assert.equal((await call('zoya', 'get', `/api/patients/${id}/history`)).status, 200);
  assert.equal((await call('Admin', 'get', '/api/patients')).body.count, 10);
});

test('a production server counts as public only when it holds the demo hospital', async () => {
  delete process.env.PUBLIC_DEMO;
  process.env.NODE_ENV = 'production';
  const meta = mongoose.connection.db.collection('seed_meta');
  try {
    assert.ok(!mentionsZoya((await call('Admin', 'get', '/api/patients')).body));
    const saved = await meta.findOneAndDelete({ _id: 'demo' });
    assert.ok(mentionsZoya((await call('Admin', 'get', '/api/patients')).body));
    await meta.insertOne(saved.value || saved);
  } finally {
    process.env.NODE_ENV = 'test';
  }
});
