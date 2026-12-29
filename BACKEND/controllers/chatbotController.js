const { hiddenPatientIds, patientFilter } = require('../middlewares/access');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const Bed = require('../models/Bed');
const Invoice = require('../models/Invoice');
const Prescription = require('../models/Prescription');
const { generateText } = require('../lib/gemini');

const STAFF_ROLES = ['Admin', 'Receptionist', 'Doctor'];
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN') : '');
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// Public facts anyone may ask about: doctors, departments and free beds.
const loadPublicContext = async () => {
  const [doctors, beds] = await Promise.all([
    Doctor.find().populate('user', 'name').limit(30),
    Bed.find().select('wardType status'),
  ]);
  const doctorList = doctors.map((d) => ({
    name: d.user?.name,
    specialty: d.specialty,
    department: d.department,
    fee: rupees(d.consultationFee),
    room: d.roomNumber,
    days: d.availableDays?.join(', '),
    times: d.availableTimeSlots?.join(', '),
  }));
  const wards = {};
  beds.forEach((b) => {
    wards[b.wardType] = wards[b.wardType] || { free: 0, total: 0 };
    wards[b.wardType].total += 1;
    if (b.status === 'Available') wards[b.wardType].free += 1;
  });
  return { doctorList, wards };
};

// A signed-in patient's own visits, medicines and bills.
const loadPatientContext = async (user) => {
  const patient = await Patient.findOne({ user: user._id });
  if (!patient) return null;
  const [appointments, prescriptions, invoices] = await Promise.all([
    Appointment.find({ patient: patient._id })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
      .sort({ appointmentDate: -1 })
      .limit(10),
    Prescription.find({ patient: patient._id })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
      .sort({ createdAt: -1 })
      .limit(10),
    Invoice.find({ patient: patient._id }).sort({ issueDate: -1 }).limit(10),
  ]);
  return {
    name: patient.name,
    appointments: appointments.map((a) => ({
      doctor: a.doctor?.user?.name,
      date: day(a.appointmentDate),
      time: a.timeSlot,
      token: a.tokenNumber,
      status: a.status,
    })),
    medicines: prescriptions.map((rx) => ({
      doctor: rx.doctor?.user?.name,
      problem: rx.diagnosis,
      medicines: rx.medicines?.map((m) => `${m.name} (${m.dosage}, ${m.frequency})`).join('; '),
    })),
    bills: invoices.map((inv) => ({
      number: inv.invoiceNumber,
      total: rupees(inv.totalAmount),
      due: rupees(inv.balanceAmount),
      status: inv.paymentStatus,
    })),
  };
};

// Hospital-wide data for staff and doctors, who can already see it in the app.
const loadStaffContext = async (user) => {
  const hidden = await hiddenPatientIds(user);
  const visible = await patientFilter(user);
  const [patients, appointments, beds, invoices] = await Promise.all([
    Patient.find({ _id: { $nin: hidden } }).select('patientId name age gender bloodGroup phone allergies admissionStatus').limit(50),
    Appointment.find(visible)
      .populate('patient', 'name patientId')
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
      .sort({ appointmentDate: -1 })
      .limit(30),
    Bed.find().populate({ path: 'currentPatient', match: { _id: { $nin: hidden } }, select: 'name patientId' }),
    Invoice.find(visible).populate('patient', 'name').sort({ issueDate: -1 }).limit(30),
  ]);
  return {
    patients: patients.map((p) => ({
      id: p.patientId,
      name: p.name,
      age: p.age,
      gender: p.gender,
      bloodGroup: p.bloodGroup,
      phone: p.phone,
      allergies: p.allergies?.join(', ') || 'None',
      status: p.admissionStatus,
    })),
    appointments: appointments.map((a) => ({
      patient: a.patient?.name,
      doctor: a.doctor?.user?.name,
      date: day(a.appointmentDate),
      time: a.timeSlot,
      token: a.tokenNumber,
      status: a.status,
    })),
    beds: beds.map((b) => ({ bed: b.bedNumber, ward: b.wardType, status: b.status, patient: b.currentPatient?.name || '' })),
    bills: invoices.map((inv) => ({
      number: inv.invoiceNumber,
      patient: inv.patient?.name,
      total: rupees(inv.totalAmount),
      due: rupees(inv.balanceAmount),
      status: inv.paymentStatus,
    })),
  };
};

const buildPrompt = (role, ctx) => `You are the CarePulse hospital help desk assistant.
Many users are not used to computers or medical words. Always:
- Reply in the same language the user writes in (English, Hindi or Hinglish).
- Use short, simple sentences and everyday words. Explain any medical word you must use.
- Give steps as a short numbered list when the user has to do something in the app.
- Never diagnose or prescribe. For any health worry, suggest booking a doctor.
- For an emergency (chest pain, breathing trouble, heavy bleeding, unconscious), tell them to go to the Emergency room now or call 112.
- Only use the facts below. If the answer is not there, say you don't know and who to ask (the front desk).

How to use the app:
- Book a visit: Appointments, then "Book New Visit", pick a doctor, a date and a free time, write the problem, press Book.
- See medicines: Prescriptions. See bills: Invoices & Payments. See reports: Lab Reports & Scans.

The user is: ${role || 'a visitor who is not signed in'}.

Facts (JSON):
${JSON.stringify(ctx)}`;

// Answers from the data when the AI model is not available.
const fallbackReply = (message, ctx) => {
  const q = message.toLowerCase();
  const has = (...words) => words.some((w) => q.includes(w));

  if (has('emergency', 'chest pain', 'bleeding', 'saans', 'breath', 'behosh', 'unconscious')) {
    return 'If this is an emergency, please go to the **Emergency room now** or call **112**. Our Emergency room is open 24 hours.';
  }
  if (ctx.patient && has('appointment', 'visit', 'token', 'booking', 'milna')) {
    const next = ctx.patient.appointments.find((a) => ['Scheduled', 'Confirmed', 'In Consultation'].includes(a.status));
    return next
      ? `Your next visit: **${next.doctor}** on **${next.date}**, ${next.time}. Your token number is **#${next.token}**.`
      : 'You have no upcoming visit. To book one: open **Appointments**, press **Book New Visit**, pick a doctor, a date and a time, then press **Book**.';
  }
  if (ctx.patient && has('bill', 'invoice', 'pay', 'paisa', 'payment')) {
    const due = ctx.patient.bills.filter((b) => b.status !== 'Paid');
    return due.length
      ? `You have ${due.length} unpaid bill(s): ${due.map((b) => `${b.number} (${b.due} due)`).join(', ')}. Please pay at the front desk.`
      : 'You have no unpaid bills.';
  }
  if (ctx.patient && has('medicine', 'dawai', 'dawa', 'prescription', 'tablet')) {
    const rx = ctx.patient.medicines[0];
    return rx
      ? `Your latest medicines from **${rx.doctor}**: ${rx.medicines}. Open **Prescriptions** to see or print them.`
      : 'You have no prescriptions yet.';
  }
  if (has('bed', 'ward', 'icu', 'admit')) {
    const lines = Object.entries(ctx.wards).map(([w, c]) => `- ${w}: ${c.free} free of ${c.total}`);
    return `Free beds right now:\n${lines.join('\n')}`;
  }
  if (ctx.staff) {
    const p = ctx.staff.patients.find(
      (x) => q.includes(x.name.toLowerCase().split(' ')[0]) || (x.id && q.includes(x.id.toLowerCase()))
    );
    if (p) {
      return `**${p.name}** (${p.id}): ${p.age} yrs, ${p.gender}, blood group ${p.bloodGroup}, phone ${p.phone}, allergies: ${p.allergies}, status: ${p.status}.`;
    }
  }
  const doc = ctx.doctorList.find(
    (d) =>
      (d.name && q.includes(d.name.toLowerCase().replace('dr. ', '').split(' ')[0])) ||
      (d.specialty && q.includes(d.specialty.toLowerCase())) ||
      (d.department && q.includes(d.department.toLowerCase()))
  );
  if (doc) {
    return `**${doc.name}** (${doc.specialty}) sits in room ${doc.room || '-'}, fee ${doc.fee}. Days: ${doc.days || '-'}. To meet them, book a visit from **Appointments**.`;
  }
  if (has('doctor', 'daktar', 'specialist')) {
    return `Our doctors:\n${ctx.doctorList.map((d) => `- **${d.name}**: ${d.specialty}, fee ${d.fee}`).join('\n')}`;
  }
  return 'I can help with doctors, booking a visit, your medicines, your bills and free beds. What do you need?';
};

// @desc    Help desk chat. Visitors and patients get public facts plus (for patients) their own
//          records; staff get hospital-wide data. Works without an AI key using the data alone.
// @route   POST /api/chatbot/query
// @access  Public (richer answers when signed in)
const processChatQuery = async (req, res, next) => {
  try {
    const { message, history = [] } = req.body;
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Please type a question' });
    }
    if (message.length > 2000) {
      return res.status(400).json({ success: false, message: 'Please keep the question shorter' });
    }

    const role = req.user?.role || null;
    const ctx = await loadPublicContext();
    if (role === 'Patient') ctx.patient = await loadPatientContext(req.user);
    if (STAFF_ROLES.includes(role)) ctx.staff = await loadStaffContext(req.user);

    const contents = [];
    if (Array.isArray(history)) {
      history.slice(-6).forEach((h) => {
        if (h && h.text && typeof h.text === 'string') {
          contents.push({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text.slice(0, 2000) }] });
        }
      });
    }
    contents.push({ role: 'user', parts: [{ text: message }] });

    const aiText = await generateText({ systemPrompt: buildPrompt(role, ctx), contents });

    res.json({
      success: true,
      reply: aiText || fallbackReply(message, ctx),
      source: aiText ? 'ai' : 'data',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { processChatQuery, fallbackReply };
