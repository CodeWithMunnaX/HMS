const Patient = require('../models/Patient');

// A patient may only see or change their own records. Staff and doctors keep
// hospital-wide access. Returns the signed-in patient's _id (or null for staff).
const ownPatientId = async (user) => {
  if (!user || user.role !== 'Patient') return null;
  const pat = await Patient.findOne({ user: user._id }).select('_id');
  return pat ? pat._id : undefined;
};

const refId = (ref) => (ref && ref._id ? ref._id : ref);

// True when the user may access a record that belongs to `patientRef`.
const canAccessPatient = async (user, patientRef) => {
  if (!user) return false;
  if (user.role !== 'Patient') return true;
  const own = await ownPatientId(user);
  return Boolean(own && patientRef && String(own) === String(refId(patientRef)));
};

const notFound = (res, what = 'Record') =>
  res.status(404).json({ success: false, message: `${what} not found` });

module.exports = { ownPatientId, canAccessPatient, notFound };
