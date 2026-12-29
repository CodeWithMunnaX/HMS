// The made-up patients of the demo hospital.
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

module.exports = { PATIENTS, SAMPLE_PATIENT_EMAILS: PATIENTS.map((p) => p.email) };
