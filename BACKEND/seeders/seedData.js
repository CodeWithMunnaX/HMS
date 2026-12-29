const mongoose = require('mongoose');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const Invoice = require('../models/Invoice');
const Bed = require('../models/Bed');
const MedicalFile = require('../models/MedicalFile');

// Demo data for a mid-sized multi-speciality hospital in Patna.
// Bump SEED_VERSION whenever this file changes: on the next start the demo
// database is wiped and filled again, so the live demo always matches the code.
// Only a database this file filled itself (it has a seed_meta record) is ever wiped.
// Set KEEP_DATA=true to never wipe, and SEED_DEMO=false to never add demo data
// (for a real hospital).
const SEED_VERSION = '2026-12-15.india-v2';

const DAY = 24 * 60 * 60 * 1000;
const at = (offsetDays, hour = 10) => {
  const d = new Date(Date.now() + offsetDays * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const money = (n) => Math.round(n * 100) / 100;

const ADMIN = {
  name: 'Munna Kumar',
  email: 'admin@carepulse.com',
  password: 'Admin@123',
  role: 'Admin',
  phone: '+91 98010 90000',
  avatar: '',
  department: 'Hospital Administration',
};

const STAFF = [
  {
    name: 'Neha Singh',
    email: 'reception@carepulse.com',
    password: 'Staff@123',
    role: 'Receptionist',
    phone: '+91 98010 90010',
    avatar: '',
    department: 'Front Desk & Registration',
  },
  {
    name: 'Sunil Paswan',
    email: 'sunil.desk@carepulse.com',
    password: 'Staff@123',
    role: 'Receptionist',
    phone: '+91 98010 90011',
    avatar: '',
    department: 'Billing Counter',
  },
];

const DOCTORS = [
  {
    user: { name: 'Dr. Priya Sharma', email: 'priya.sharma@carepulse.com', phone: '+91 98012 34010', department: 'Cardiology' },
    profile: {
      specialty: 'Cardiology (Heart)',
      qualifications: ['MBBS (PMCH Patna)', 'MD (Medicine)', 'DM (Cardiology, AIIMS Delhi)'],
      experienceYears: 14,
      consultationFee: 800,
      biography: 'Treats high blood pressure, chest pain and heart rhythm problems. Runs the Tuesday and Friday heart check-up clinic.',
      roomNumber: 'OPD Block B, Room 204',
      rating: 4.8,
      totalPatientsTreated: 9200,
    },
  },
  {
    user: { name: 'Dr. Amit Ranjan', email: 'amit.ranjan@carepulse.com', phone: '+91 98012 34020', department: 'General Medicine' },
    profile: {
      specialty: 'General Medicine (Fever, Sugar, BP)',
      qualifications: ['MBBS (NMCH Patna)', 'MD (General Medicine)'],
      experienceYears: 11,
      consultationFee: 500,
      biography: 'First doctor to see for fever, cough, diabetes, thyroid and long-term BP care.',
      roomNumber: 'OPD Block A, Room 102',
      rating: 4.7,
      totalPatientsTreated: 15400,
    },
  },
  {
    user: { name: 'Dr. Kavita Mishra', email: 'kavita.mishra@carepulse.com', phone: '+91 98012 34030', department: 'Pediatrics' },
    profile: {
      specialty: 'Child Specialist (Pediatrics)',
      qualifications: ['MBBS (DMCH Darbhanga)', 'MD (Pediatrics)'],
      experienceYears: 9,
      consultationFee: 600,
      biography: 'Looks after newborns and children up to 14 years: vaccines, growth checks, fever, asthma.',
      roomNumber: 'OPD Block A, Room 115',
      rating: 4.9,
      totalPatientsTreated: 7100,
    },
  },
  {
    user: { name: 'Dr. Rakesh Yadav', email: 'rakesh.yadav@carepulse.com', phone: '+91 98012 34040', department: 'Orthopedics' },
    profile: {
      specialty: 'Bones & Joints (Orthopedics)',
      qualifications: ['MBBS (IGIMS Patna)', 'MS (Orthopaedics)'],
      experienceYears: 16,
      consultationFee: 700,
      biography: 'Treats fractures, back pain, knee pain and sports injuries. Does knee and hip replacement.',
      roomNumber: 'OPD Block B, Room 215',
      rating: 4.6,
      totalPatientsTreated: 11800,
    },
  },
  {
    user: { name: 'Dr. Sneha Kumari', email: 'sneha.kumari@carepulse.com', phone: '+91 98012 34050', department: 'Gynecology' },
    profile: {
      specialty: 'Women\'s Health (Gynecology)',
      qualifications: ['MBBS (PMCH Patna)', 'MS (Obstetrics & Gynaecology)'],
      experienceYears: 12,
      consultationFee: 700,
      biography: 'Pregnancy care, delivery planning, period problems and PCOS.',
      roomNumber: 'OPD Block C, Room 301',
      rating: 4.8,
      totalPatientsTreated: 8300,
    },
  },
  {
    user: { name: 'Dr. Vikash Anand', email: 'vikash.anand@carepulse.com', phone: '+91 98012 34060', department: 'Neurology' },
    profile: {
      specialty: 'Brain & Nerves (Neurology)',
      qualifications: ['MBBS (AIIMS Patna)', 'MD (Medicine)', 'DM (Neurology)'],
      experienceYears: 10,
      consultationFee: 1000,
      biography: 'Headache and migraine, fits (epilepsy), stroke follow-up and nerve pain.',
      roomNumber: 'OPD Block C, Room 310',
      rating: 4.7,
      totalPatientsTreated: 5200,
    },
  },
];

const PATIENTS = [
  {
    name: 'Rahul Verma', email: 'rahul.verma@example.com', age: 34, gender: 'Male', bloodGroup: 'O+',
    phone: '+91 98301 88210', address: 'House 14, Road 3, Rajendra Nagar, Patna 800016',
    emergencyContact: { name: 'Pooja Verma', relation: 'Wife', phone: '+91 98301 88220' },
    allergies: ['Penicillin'], chronicConditions: ['High BP (stage 1)'],
    insuranceProvider: 'Star Health', policyNumber: 'SH-4471-2210-09', admissionStatus: 'Outpatient',
  },
  {
    name: 'Anjali Gupta', email: 'anjali.gupta@example.com', age: 28, gender: 'Female', bloodGroup: 'B+',
    phone: '+91 98441 20980', address: 'Flat 3B, Shanti Apartment, Boring Road, Patna 800001',
    emergencyContact: { name: 'Manoj Gupta', relation: 'Father', phone: '+91 98441 20000' },
    allergies: [], chronicConditions: ['Migraine'],
    insuranceProvider: 'HDFC ERGO', policyNumber: 'HE-88213-554', admissionStatus: 'Outpatient',
  },
  {
    name: 'Ramesh Prasad', email: 'ramesh.prasad@example.com', age: 63, gender: 'Male', bloodGroup: 'A+',
    phone: '+91 98887 11200', address: 'Village Maner, Patna District, Bihar 801108',
    emergencyContact: { name: 'Suresh Prasad', relation: 'Son', phone: '+91 98887 99990' },
    allergies: ['Aspirin'], chronicConditions: ['Diabetes (Type 2)', 'High BP'],
    insuranceProvider: 'Ayushman Bharat (PM-JAY)', policyNumber: 'PMJAY-BR-20931177', admissionStatus: 'Inpatient',
  },
  {
    name: 'Aarav Kumar', email: 'kumar.family@example.com', age: 6, gender: 'Male', bloodGroup: 'B+',
    phone: '+91 98662 77110', address: 'Kankarbagh Colony, Sector 2, Patna 800020',
    emergencyContact: { name: 'Sanjay Kumar', relation: 'Father', phone: '+91 98662 77120' },
    allergies: ['Dust'], chronicConditions: ['Mild asthma'],
    insuranceProvider: '', policyNumber: '', admissionStatus: 'Outpatient',
  },
  {
    name: 'Sunita Devi', email: 'sunita.devi@example.com', age: 52, gender: 'Female', bloodGroup: 'O+',
    phone: '+91 97080 33412', address: 'Danapur Cantt, Patna 801503',
    emergencyContact: { name: 'Rajeev Kumar', relation: 'Son', phone: '+91 97080 33400' },
    allergies: [], chronicConditions: ['Knee arthritis', 'Thyroid (hypothyroid)'],
    insuranceProvider: 'CGHS', policyNumber: 'CGHS-PAT-778120', admissionStatus: 'Inpatient',
  },
  {
    name: 'Mohammad Irfan', email: 'irfan.m@example.com', age: 41, gender: 'Male', bloodGroup: 'AB+',
    phone: '+91 99340 51277', address: 'Sabzibagh, Patna 800004',
    emergencyContact: { name: 'Nazia Irfan', relation: 'Wife', phone: '+91 99340 51200' },
    allergies: [], chronicConditions: [],
    insuranceProvider: 'Niva Bupa', policyNumber: 'NB-10229-7781', admissionStatus: 'Emergency',
  },
  {
    name: 'Priyanka Singh', email: 'priyanka.s@example.com', age: 26, gender: 'Female', bloodGroup: 'A-',
    phone: '+91 94310 66721', address: 'Patliputra Colony, Patna 800013',
    emergencyContact: { name: 'Abhishek Singh', relation: 'Husband', phone: '+91 94310 66700' },
    allergies: [], chronicConditions: [],
    insuranceProvider: 'Star Health', policyNumber: 'SH-9902-1187-02', admissionStatus: 'Outpatient',
  },
  {
    name: 'Shivam Raj', email: 'shivam.raj@example.com', age: 19, gender: 'Male', bloodGroup: 'O-',
    phone: '+91 70040 12988', address: 'Hostel 2, NIT Patna, Ashok Rajpath 800005',
    emergencyContact: { name: 'Uday Raj', relation: 'Father', phone: '+91 70040 12900' },
    allergies: [], chronicConditions: [],
    insuranceProvider: '', policyNumber: '', admissionStatus: 'Outpatient',
  },
  {
    name: 'Kamla Devi', email: 'kamla.devi@example.com', age: 71, gender: 'Female', bloodGroup: 'B-',
    phone: '+91 91230 44561', address: 'Mithapur, Patna 800001',
    emergencyContact: { name: 'Ajay Kumar', relation: 'Son', phone: '+91 91230 44500' },
    allergies: ['Sulfa drugs'], chronicConditions: ['High BP', 'Cataract (left eye)'],
    insuranceProvider: 'Ayushman Bharat (PM-JAY)', policyNumber: 'PMJAY-BR-55120943', admissionStatus: 'Discharged',
  },
  {
    name: 'Nikhil Jha', email: 'nikhil.jha@example.com', age: 37, gender: 'Male', bloodGroup: 'A+',
    phone: '+91 88730 90123', address: 'Bailey Road, Patna 800014',
    emergencyContact: { name: 'Ritu Jha', relation: 'Wife', phone: '+91 88730 90100' },
    allergies: [], chronicConditions: ['Back pain (L4-L5)'],
    insuranceProvider: 'ICICI Lombard', policyNumber: 'IL-HC-552019', admissionStatus: 'Outpatient',
  },
];

const BEDS = [
  ['ICU-01', 'ICU', '3rd Floor', 'ICU Hall', 6000],
  ['ICU-02', 'ICU', '3rd Floor', 'ICU Hall', 6000],
  ['ICU-03', 'ICU', '3rd Floor', 'ICU Hall', 6000, 'Sanitizing / Maintenance'],
  ['ICU-04', 'ICU', '3rd Floor', 'ICU Hall', 6000],
  ['NICU-01', 'NICU', '3rd Floor', 'Newborn Care', 5000],
  ['NICU-02', 'NICU', '3rd Floor', 'Newborn Care', 5000],
  ['ER-01', 'Emergency Room', 'Ground Floor', 'Casualty', 2500],
  ['ER-02', 'Emergency Room', 'Ground Floor', 'Casualty', 2500],
  ['ER-03', 'Emergency Room', 'Ground Floor', 'Casualty', 2500],
  ['GW-101', 'General Ward', '1st Floor', 'Male Ward 101', 1200],
  ['GW-102', 'General Ward', '1st Floor', 'Male Ward 101', 1200],
  ['GW-103', 'General Ward', '1st Floor', 'Male Ward 101', 1200],
  ['GW-104', 'General Ward', '1st Floor', 'Female Ward 104', 1200],
  ['GW-105', 'General Ward', '1st Floor', 'Female Ward 104', 1200],
  ['GW-106', 'General Ward', '1st Floor', 'Female Ward 104', 1200, 'Reserved'],
  ['SP-201', 'Semi-Private', '2nd Floor', 'Room 201', 2500],
  ['SP-202', 'Semi-Private', '2nd Floor', 'Room 201', 2500],
  ['PVT-210', 'Private Deluxe', '2nd Floor', 'Suite 210', 4500],
  ['PVT-211', 'Private Deluxe', '2nd Floor', 'Suite 211', 4500],
];

const bill = (items, discountPercent = 0, taxPercent = 0) => {
  const lines = items.map(([description, category, quantity, unitPrice]) => ({
    description, category, quantity, unitPrice, total: quantity * unitPrice,
  }));
  const subTotal = lines.reduce((s, l) => s + l.total, 0);
  const afterDiscount = subTotal * (1 - discountPercent / 100);
  const totalAmount = money(afterDiscount * (1 + taxPercent / 100));
  return { items: lines, subTotal, discountPercent, taxPercent, totalAmount };
};

// Wipe a demo database whose data came from an older version of this file.
const resetIfOutdated = async () => {
  const meta = mongoose.connection.db.collection('seed_meta');
  const current = await meta.findOne({ _id: 'demo' });
  const hasUsers = (await User.countDocuments()) > 0;
  if (current?.version === SEED_VERSION) return false;
  if (hasUsers) {
    if (!current || process.env.KEEP_DATA === 'true') return false;
    console.log(`[HMS Seeder]: Demo data is from version ${current.version}, refreshing to ${SEED_VERSION}.`);
    // Clear records instead of dropping the database: an Atlas readWrite user
    // is not allowed to run dropDatabase.
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
    await Promise.all([User, Doctor, Patient, Appointment, Prescription, Invoice, Bed, MedicalFile].map((m) => m.syncIndexes()));
  }
  return true;
};

const seedData = async () => {
  try {
    if (process.env.SEED_DEMO === 'false') return;
    const needsSeed = await resetIfOutdated();
    if (!needsSeed && (await User.countDocuments()) > 0) {
      console.log('[HMS Seeder]: The database already has data, nothing to add.');
      return;
    }

    console.log('[HMS Seeder]: Filling the demo hospital...');
    // Marked first, so that a start that breaks off halfway is filled again.
    await mongoose.connection.db.collection('seed_meta').updateOne({ _id: 'demo' }, { $set: { version: 'unfinished' } }, { upsert: true });

    await User.create(ADMIN);
    for (const s of STAFF) await User.create(s);

    const doctors = [];
    for (const d of DOCTORS) {
      const u = await User.create({ ...d.user, password: 'Doctor@123', role: 'Doctor', avatar: '' });
      doctors.push(await Doctor.create({ user: u._id, department: d.user.department, ...d.profile }));
    }
    const [cardio, medicine, child, ortho, gyn, neuro] = doctors;

    const patients = [];
    for (const [i, p] of PATIENTS.entries()) {
      const u = await User.create({ name: p.name, email: p.email, password: 'Patient@123', role: 'Patient', phone: p.phone, avatar: '' });
      patients.push(await Patient.create({ user: u._id, patientId: `PAT-${1001 + i}`, ...p }));
    }
    const [rahul, anjali, ramesh, aarav, sunita, irfan, priyanka, shivam, kamla, nikhil] = patients;

    // Beds: three people are admitted right now
    const admitted = {
      'ICU-01': [ramesh, cardio, 2],
      'ER-01': [irfan, medicine, 0],
      'GW-104': [sunita, ortho, 3],
    };
    for (const [bedNumber, wardType, floor, roomNumber, dailyRate, status = 'Available'] of BEDS) {
      const stay = admitted[bedNumber];
      const bed = await Bed.create({
        bedNumber, wardType, floor, roomNumber, dailyRate,
        status: stay ? 'Occupied' : status,
        ...(stay && { currentPatient: stay[0]._id, attendingDoctor: stay[1]._id, admittedAt: at(-stay[2], 11) }),
      });
      if (stay) await Patient.findByIdAndUpdate(stay[0]._id, { currentBed: bed._id });
    }

    // Visits: past (done), today (the doctor's queue) and the next two days
    const visits = [
      [rahul, cardio, -21, '10:00 AM - 11:00 AM', 'Specialist Consultation', 'Completed', 'Headache and BP reading 150/95 at home', ['Headache', 'Dizziness'], 'Paid'],
      [rahul, cardio, 0, '09:00 AM - 10:00 AM', 'Follow-up', 'Confirmed', 'BP check after 3 weeks of medicine', [], 'Paid'],
      [anjali, neuro, -10, '11:00 AM - 12:00 PM', 'Specialist Consultation', 'Completed', 'Migraine 3-4 times a month, worse with screen time', ['Headache', 'Light sensitivity'], 'Paid'],
      [anjali, cardio, 0, '11:00 AM - 12:00 PM', 'General Checkup', 'Scheduled', 'Fast heartbeat when climbing stairs', ['Palpitations'], 'Pending'],
      [ramesh, cardio, -2, '09:00 AM - 10:00 AM', 'Emergency', 'Completed', 'Chest pain and sweating since morning', ['Chest pain', 'Sweating'], 'Paid'],
      [ramesh, medicine, -40, '10:00 AM - 11:00 AM', 'Follow-up', 'Completed', 'Sugar check, fasting 182', ['Tiredness'], 'Paid'],
      [aarav, child, -14, '11:00 AM - 12:00 PM', 'General Checkup', 'Completed', 'Cough and wheezing at night for 5 days', ['Cough', 'Wheezing'], 'Paid'],
      [aarav, child, 1, '11:00 AM - 12:00 PM', 'Vaccination', 'Scheduled', 'Booster dose (DPT) as per schedule', [], 'Pending'],
      [sunita, ortho, -3, '02:00 PM - 03:00 PM', 'Specialist Consultation', 'Completed', 'Severe right knee pain, cannot climb stairs', ['Knee pain', 'Swelling'], 'Paid'],
      [irfan, medicine, 0, '02:00 PM - 03:00 PM', 'Emergency', 'In Consultation', 'High fever 103°F for 3 days, body ache', ['Fever', 'Body ache', 'Vomiting'], 'Pending'],
      [priyanka, gyn, -7, '03:00 PM - 04:00 PM', 'Specialist Consultation', 'Completed', 'Pregnancy check-up, 5th month', [], 'Paid'],
      [priyanka, gyn, 2, '03:00 PM - 04:00 PM', 'Follow-up', 'Scheduled', 'Monthly pregnancy check-up and scan', [], 'Pending'],
      [shivam, ortho, 0, '04:00 PM - 05:00 PM', 'General Checkup', 'Scheduled', 'Ankle twisted while playing football', ['Ankle pain'], 'Pending'],
      [shivam, medicine, -30, '09:00 AM - 10:00 AM', 'General Checkup', 'No Show', 'Fever and cold', ['Fever'], 'Pending'],
      [kamla, cardio, -18, '02:00 PM - 03:00 PM', 'Follow-up', 'Completed', 'BP medicine review', ['Dizziness'], 'Paid'],
      [kamla, medicine, 0, '03:00 PM - 04:00 PM', 'Follow-up', 'Confirmed', 'Check-up after discharge', [], 'Pending'],
      [nikhil, ortho, -5, '11:00 AM - 12:00 PM', 'Specialist Consultation', 'Cancelled', 'Lower back pain after long office hours', ['Back pain'], 'Pending'],
      [nikhil, ortho, 1, '09:00 AM - 10:00 AM', 'Specialist Consultation', 'Confirmed', 'Lower back pain after long office hours', ['Back pain'], 'Pending'],
      [rahul, medicine, -60, '11:00 AM - 12:00 PM', 'General Checkup', 'Completed', 'Viral fever', ['Fever', 'Cold'], 'Paid'],
    ];
    const tokens = {};
    const appts = [];
    const sorted = [...visits].sort((a, b) => a[2] - b[2]);
    for (const [n, [patient, doctor, day, timeSlot, type, status, reasonForVisit, symptoms, paymentStatus]] of sorted.entries()) {
      const key = `${doctor._id}-${day}`;
      tokens[key] = (tokens[key] || 0) + 1;
      appts.push(await Appointment.create({
        appointmentNumber: `APT-${10001 + n}`,
        patient: patient._id, doctor: doctor._id, department: doctor.department,
        appointmentDate: at(day), timeSlot, tokenNumber: tokens[key],
        type, status, reasonForVisit, symptoms, paymentStatus,
      }));
    }
    const visitOf = (patient, day) => appts.find((a) => String(a.patient) === String(patient._id) && Math.round((a.appointmentDate - at(0)) / DAY) === day);

    // Prescriptions written at past visits
    const rx = [
      {
        appt: visitOf(rahul, -21), patient: rahul, doctor: cardio,
        vitals: { bloodPressure: '148/94 mmHg', heartRate: '84 bpm', temperature: '98.4 °F', spO2: '98%', weight: '78 kg', height: '172 cm' },
        diagnosis: 'High blood pressure (stage 1)',
        symptomsObserved: ['Raised BP on two readings', 'Normal heart sounds'],
        medicines: [
          { name: 'Telmisartan (Telma 40)', dosage: '40mg', frequency: '1-0-0 (after breakfast)', duration: '30 Days', instructions: 'Take every morning, do not skip.' },
          { name: 'Amlodipine (Amlong 2.5)', dosage: '2.5mg', frequency: '0-0-1 (after dinner)', duration: '30 Days', instructions: 'Stop and call the doctor if feet swell.' },
        ],
        labTestsRecommended: ['Lipid profile (fasting)', 'Kidney function test (KFT)', 'ECG'],
        dietaryAdvice: 'Less salt, no pickle or papad. Walk 30 minutes daily.',
        doctorNotes: 'Write home BP readings in a diary and bring it next visit.',
        followUpDate: at(0), status: 'Dispensed',
      },
      {
        appt: visitOf(rahul, -60), patient: rahul, doctor: medicine,
        vitals: { bloodPressure: '130/86 mmHg', heartRate: '92 bpm', temperature: '101.2 °F', spO2: '98%', weight: '79 kg' },
        diagnosis: 'Viral fever',
        medicines: [
          { name: 'Paracetamol (Dolo 650)', dosage: '650mg', frequency: '1-1-1 (after food)', duration: '3 Days', instructions: 'Only when fever is above 100°F.' },
          { name: 'Cetirizine', dosage: '10mg', frequency: '0-0-1', duration: '5 Days', instructions: 'May cause sleepiness.' },
        ],
        dietaryAdvice: 'Drink plenty of water, ORS and coconut water. Rest for 3 days.',
        status: 'Dispensed',
      },
      {
        appt: visitOf(anjali, -10), patient: anjali, doctor: neuro,
        vitals: { bloodPressure: '112/72 mmHg', heartRate: '76 bpm', temperature: '98.2 °F', spO2: '99%', weight: '54 kg' },
        diagnosis: 'Migraine without aura',
        medicines: [
          { name: 'Naproxen + Domperidone (Naxdom 500)', dosage: '500mg', frequency: 'SOS (when pain starts)', duration: '10 Days', instructions: 'Not more than 2 tablets in a day.' },
          { name: 'Flunarizine (Sibelium 5)', dosage: '5mg', frequency: '0-0-1', duration: '60 Days', instructions: 'Prevents attacks. Take daily even without pain.' },
        ],
        dietaryAdvice: 'Sleep 7-8 hours, do not skip meals, limit tea/coffee to 2 cups.',
        doctorNotes: 'Keep a headache diary.',
        followUpDate: at(50), status: 'Dispensed',
      },
      {
        appt: visitOf(ramesh, -2), patient: ramesh, doctor: cardio,
        vitals: { bloodPressure: '160/100 mmHg', heartRate: '102 bpm', temperature: '98.6 °F', spO2: '94%', weight: '70 kg' },
        diagnosis: 'Unstable angina with uncontrolled diabetes',
        symptomsObserved: ['ST changes on ECG', 'Troponin slightly raised'],
        medicines: [
          { name: 'Clopidogrel (Clopilet 75)', dosage: '75mg', frequency: '1-0-0', duration: '30 Days', instructions: 'Blood thinner. Do not stop on your own.' },
          { name: 'Atorvastatin (Atorva 40)', dosage: '40mg', frequency: '0-0-1', duration: '30 Days', instructions: 'Take at night.' },
          { name: 'Metformin (Glycomet 500)', dosage: '500mg', frequency: '1-0-1 (after food)', duration: '30 Days', instructions: 'Check sugar before breakfast daily.' },
        ],
        labTestsRecommended: ['2D Echo', 'HbA1c', 'Troponin I repeat after 6 hours'],
        dietaryAdvice: 'Soft diet, no sweets, no fried food.',
        doctorNotes: 'Kept in ICU for monitoring. Angiography to be planned once stable.',
        status: 'Partially Dispensed',
      },
      {
        appt: visitOf(aarav, -14), patient: aarav, doctor: child,
        vitals: { temperature: '99.1 °F', heartRate: '104 bpm', spO2: '96%', weight: '19 kg', height: '114 cm' },
        diagnosis: 'Asthma flare-up after cold',
        medicines: [
          { name: 'Levosalbutamol inhaler (Levolin) with spacer', dosage: '2 puffs', frequency: 'SOS (when breathless)', duration: '14 Days', instructions: 'Parent to help use the spacer.' },
          { name: 'Montelukast (Montair 4) chewable', dosage: '4mg', frequency: '0-0-1', duration: '14 Days', instructions: 'Chew at bedtime.' },
        ],
        dietaryAdvice: 'Avoid cold drinks and dusty places.',
        followUpDate: at(1), status: 'Dispensed',
      },
      {
        appt: visitOf(sunita, -3), patient: sunita, doctor: ortho,
        vitals: { bloodPressure: '138/88 mmHg', heartRate: '80 bpm', temperature: '98.4 °F', weight: '68 kg' },
        diagnosis: 'Osteoarthritis of right knee (grade 3)',
        medicines: [
          { name: 'Aceclofenac + Paracetamol (Zerodol-P)', dosage: '100/325mg', frequency: '1-0-1 (after food)', duration: '7 Days', instructions: 'Take with food to protect the stomach.' },
          { name: 'Pantoprazole (Pan 40)', dosage: '40mg', frequency: '1-0-0 (before breakfast)', duration: '7 Days', instructions: 'Empty stomach.' },
          { name: 'Calcium + Vitamin D3 (Shelcal 500)', dosage: '500mg', frequency: '0-1-0', duration: '90 Days', instructions: '' },
        ],
        labTestsRecommended: ['X-ray both knees (standing)', 'Vitamin D', 'Thyroid profile'],
        doctorNotes: 'Admitted for knee replacement planning. Physiotherapy daily.',
        status: 'Pending',
      },
      {
        appt: visitOf(priyanka, -7), patient: priyanka, doctor: gyn,
        vitals: { bloodPressure: '110/70 mmHg', heartRate: '88 bpm', weight: '61 kg' },
        diagnosis: 'Normal pregnancy, 20 weeks',
        medicines: [
          { name: 'Iron + Folic acid (Autrin)', dosage: '1 capsule', frequency: '0-1-0 (after lunch)', duration: '30 Days', instructions: 'Stool may turn black, this is normal.' },
          { name: 'Calcium (Shelcal 500)', dosage: '500mg', frequency: '0-0-1', duration: '30 Days', instructions: 'Keep 2 hours gap from iron tablet.' },
        ],
        labTestsRecommended: ['Anomaly scan (Level 2 USG)', 'Hb', 'Urine routine'],
        dietaryAdvice: 'Green vegetables, dal, milk, fruits. No raw papaya.',
        followUpDate: at(2), status: 'Dispensed',
      },
      {
        appt: visitOf(kamla, -18), patient: kamla, doctor: cardio,
        vitals: { bloodPressure: '152/90 mmHg', heartRate: '72 bpm', weight: '58 kg' },
        diagnosis: 'High blood pressure, not fully controlled',
        medicines: [
          { name: 'Telmisartan + Hydrochlorothiazide (Telma-H)', dosage: '40/12.5mg', frequency: '1-0-0', duration: '30 Days', instructions: 'Morning only. May need to pass urine more often.' },
        ],
        dietaryAdvice: 'Less salt. Light walk in the morning.',
        followUpDate: at(12), status: 'Dispensed',
      },
    ];
    for (const [i, r] of rx.entries()) {
      const { appt, patient, doctor, ...rest } = r;
      await Prescription.create({ prescriptionId: `RX-${50001 + i}`, appointment: appt._id, patient: patient._id, doctor: doctor._id, ...rest });
    }

    // Bills in rupees, a mix of paid, part-paid and unpaid
    const bills = [
      [rahul, cardio, bill([['Heart specialist consultation', 'Consultation', 1, 800], ['ECG (12 lead)', 'Lab Test', 1, 300], ['Lipid profile + KFT', 'Lab Test', 1, 1100]]), 2200, 'UPI / Online', 'Paid through PhonePe at the counter.'],
      [anjali, neuro, bill([['Neurology consultation', 'Consultation', 1, 1000]]), 1000, 'UPI / Online', ''],
      [ramesh, cardio, bill([['ICU bed (2 days)', 'Room / Bed', 2, 6000], ['ICU nursing and monitoring', 'Nursing / Care', 2, 1500], ['Troponin I, HbA1c, blood sugar', 'Lab Test', 1, 2400], ['2D Echo', 'Lab Test', 1, 2000], ['ICU medicines', 'Medicines', 1, 3850]]), 0, 'Health Insurance', 'Covered under Ayushman Bharat. Claim sent for approval.'],
      [aarav, child, bill([['Child specialist consultation', 'Consultation', 1, 600], ['Nebulisation', 'Nursing / Care', 2, 150], ['Inhaler with spacer', 'Medicines', 1, 520]], 10), 1278, 'Cash', '10% family discount.'],
      [sunita, ortho, bill([['Orthopedic consultation', 'Consultation', 1, 700], ['X-ray both knees', 'Lab Test', 1, 600], ['General ward bed (3 days)', 'Room / Bed', 3, 1200], ['Physiotherapy session', 'Nursing / Care', 3, 400]]), 3000, 'Debit Card', 'Advance paid. Balance on discharge.'],
      [irfan, medicine, bill([['Emergency consultation', 'Consultation', 1, 1000], ['CBC, dengue NS1, malaria test', 'Lab Test', 1, 1450], ['IV fluids and injection', 'Medicines', 1, 980]]), 0, 'Pending', 'To be paid at discharge.'],
      [priyanka, gyn, bill([['Pregnancy check-up', 'Consultation', 1, 700], ['Ultrasound (anomaly scan)', 'Lab Test', 1, 2200]]), 2900, 'Credit Card', ''],
      [kamla, cardio, bill([['Heart specialist consultation', 'Consultation', 1, 800]]), 800, 'Cash', ''],
    ];
    for (const [i, [patient, doctor, b, paid, paymentMethod, notes]] of bills.entries()) {
      const paidAmount = Math.min(paid, b.totalAmount);
      const balanceAmount = money(b.totalAmount - paidAmount);
      await Invoice.create({
        invoiceNumber: `INV-2026-${String(1001 + i).padStart(5, '0')}`,
        patient: patient._id, doctor: doctor._id, ...b,
        paidAmount, balanceAmount,
        paymentStatus: balanceAmount === 0 ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Unpaid',
        paymentMethod, notes,
      });
    }

    // Reports and scans
    const files = [
      [rahul, cardio, 'ECG report', 'Lab Report', 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=800', 'Normal sinus rhythm, rate 84. No ST changes.'],
      [rahul, cardio, 'Lipid profile and kidney test', 'Lab Report', 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=800', 'LDL 142 (high), creatinine 0.9 (normal).'],
      [ramesh, cardio, 'Chest X-ray (PA view)', 'X-Ray / MRI Scan', 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&q=80&w=800', 'Heart size normal. Lungs clear.'],
      [sunita, ortho, 'X-ray right knee (standing)', 'X-Ray / MRI Scan', 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&q=80&w=800', 'Joint space reduced on inner side. Bony spurs present.'],
      [kamla, medicine, 'Discharge summary', 'Discharge Summary', 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=800', 'Admitted 3 days for BP control. Sent home stable.'],
    ];
    for (const [i, [patient, doctor, title, category, fileUrl, notes]] of files.entries()) {
      await MedicalFile.create({
        patient: patient._id, doctor: doctor._id, title, category, fileUrl, notes,
        cloudinaryPublicId: `demo_file_${i + 1}`, fileSize: 300000 + i * 150000, fileFormat: 'image/jpeg',
      });
    }

    await mongoose.connection.db.collection('seed_meta').updateOne(
      { _id: 'demo' }, { $set: { version: SEED_VERSION, seededAt: new Date() } }, { upsert: true },
    );
    console.log('[HMS Seeder]: Demo hospital is ready.');
  } catch (error) {
    console.error('[HMS Seeder Error]:', error);
  }
};

module.exports = seedData;
