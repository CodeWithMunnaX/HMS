const mongoose = require('mongoose');
const Patient = require('../models/Patient');
const { SAMPLE_PATIENT_EMAILS } = require('../seeders/samplePatients');

// A patient may only see or change their own records. Staff and doctors keep
// hospital-wide access. Returns the signed-in patient's _id (or null for staff).
const ownPatientId = async (user) => {
  if (!user || user.role !== 'Patient') return null;
  const pat = await Patient.findOne({ user: user._id }).select('_id');
  return pat ? pat._id : undefined;
};

// On a public server with demo data, everybody knows the staff passwords, so staff
// must not see people who signed up there. PUBLIC_DEMO=true or false decides; without
// it, a production server whose database holds the demo hospital counts as public.
const isPublicDemo = async () => {
  const choice = (process.env.PUBLIC_DEMO || '').trim().toLowerCase();
  if (choice) return choice === 'true';
  if (process.env.NODE_ENV !== 'production') return false;
  return Boolean(await mongoose.connection.db.collection('seed_meta').findOne({ _id: 'demo' }));
};

// Patients a staff member may not see: on a public demo, everyone who signed up themselves.
const hiddenPatientIds = async (user) => {
  if (!user || user.role === 'Patient' || !(await isPublicDemo())) return [];
  const signedUp = await Patient.find({ user: { $ne: null } }).select('_id user').populate('user', 'email').lean();
  return signedUp.filter((p) => !SAMPLE_PATIENT_EMAILS.includes(p.user?.email)).map((p) => p._id);
};

const refId = (ref) => (ref && ref._id ? ref._id : ref);

// True when the user may access a record that belongs to `patientRef`.
const canAccessPatient = async (user, patientRef) => {
  if (!user) return false;
  const id = String(refId(patientRef) || '').toLowerCase();
  if (user.role !== 'Patient') {
    const hidden = await hiddenPatientIds(user);
    return !hidden.some((h) => String(h) === id);
  }
  const own = await ownPatientId(user);
  return Boolean(own && String(own) === id);
};

// The `patient` part of a list query: a patient always gets only their own records,
// staff get the patient they asked for (or everyone), without the hidden ones.
const patientFilter = async (user, requestedId) => {
  if (user.role === 'Patient') return { patient: (await ownPatientId(user)) || null };
  const hidden = await hiddenPatientIds(user);
  const patient = {
    ...(requestedId && { $eq: requestedId }),
    ...(hidden.length && { $nin: hidden }),
  };
  return Object.keys(patient).length ? { patient } : {};
};

const notFound = (res, what = 'Record') =>
  res.status(404).json({ success: false, message: `${what} not found` });

module.exports = { ownPatientId, hiddenPatientIds, canAccessPatient, patientFilter, notFound };
