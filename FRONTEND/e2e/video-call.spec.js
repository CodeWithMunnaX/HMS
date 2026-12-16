import { test, expect } from '@playwright/test';
import { signInAs, toast } from './helpers';

// Two separate browsers: the doctor starts the call, the patient joins it,
// and both see each other's (fake) camera, chat and the saved notes.
const API = process.env.E2E_API_URL || 'http://127.0.0.1:5000/api';

test('doctor and patient connect on a real video call', async ({ browser, request }) => {
  test.setTimeout(90_000);

  // Earlier tests may have finished Rahul's visit today; reopen it so the call can start
  const login = await request.post(`${API}/auth/login`, {
    data: { email: 'priya.sharma@carepulse.com', password: 'Doctor@123' },
  });
  const auth = { Authorization: `Bearer ${(await login.json()).data.token}` };
  const list = await (await request.get(`${API}/appointments`, { headers: auth })).json();
  const today = new Date().toDateString();
  const visit = list.data.find(
    (a) => a.patient?.name === 'Rahul Verma' && new Date(a.appointmentDate).toDateString() === today && a.status !== 'Cancelled'
  );
  expect(visit, 'Rahul Verma has a visit with Dr. Priya Sharma today').toBeTruthy();
  await request.put(`${API}/appointments/${visit._id}`, { headers: auth, data: { status: 'Confirmed' } });

  const options = { permissions: ['camera', 'microphone'] };
  const doctorCtx = await browser.newContext(options);
  const patientCtx = await browser.newContext(options);
  const doctor = await doctorCtx.newPage();
  const patient = await patientCtx.newPage();

  await signInAs(doctor, 'Doctor');
  await doctor.locator('tr').filter({ hasText: 'Rahul Verma' }).getByRole('button', { name: 'Video' }).first().click();
  const doctorRoom = doctor.locator('.modal-content').filter({ hasText: 'Video consultation' });
  await expect(doctorRoom.locator('.tele-status')).toContainText('Waiting for Rahul Verma');

  // Join the very same appointment from the patient's side
  const title = await doctorRoom.locator('.modal-header h3').textContent();
  const appointmentNumber = title.split('·')[1].trim();

  await signInAs(patient, 'Patient');
  await patient.locator('.sidebar-nav').getByRole('button', { name: 'My Visits' }).click();
  await patient.locator('tr').filter({ hasText: appointmentNumber }).getByRole('button', { name: 'Join video' }).click();
  const patientRoom = patient.locator('.modal-content').filter({ hasText: 'Video consultation' });

  await expect(doctorRoom.locator('.tele-status')).toContainText('Connected', { timeout: 30_000 });
  await expect(patientRoom.locator('.tele-status')).toContainText('Connected', { timeout: 30_000 });

  // The remote video is actually playing frames
  const remoteWidth = (room) => room.locator('video.tele-remote').evaluate((v) => v.videoWidth);
  await expect.poll(() => remoteWidth(doctorRoom), { timeout: 15_000 }).toBeGreaterThan(0);
  await expect.poll(() => remoteWidth(patientRoom), { timeout: 15_000 }).toBeGreaterThan(0);

  // Chat goes both ways
  await patientRoom.getByRole('tab', { name: /Chat/ }).click();
  await patientRoom.getByLabel('Chat message').fill('Hello doctor, I can see you');
  await patientRoom.getByRole('button', { name: 'Send' }).click();
  await doctorRoom.getByRole('tab', { name: /Chat/ }).click();
  await expect(doctorRoom.getByText('Hello doctor, I can see you')).toBeVisible();

  // Notes save to the appointment
  await doctorRoom.getByRole('tab', { name: /Notes/ }).click();
  await doctorRoom.getByLabel('Consultation notes').fill('Seen on video. Rest and fluids, review in 3 days.');
  await doctorRoom.getByRole('button', { name: 'Save notes' }).click();
  await expect(toast(doctor, 'Consultation notes saved')).toBeVisible();

  // When the patient leaves, the doctor goes back to waiting
  await patientRoom.getByRole('button', { name: 'Leave call' }).click();
  await expect(doctorRoom.locator('.tele-status')).toContainText('Waiting for Rahul Verma', { timeout: 15_000 });

  await doctorCtx.close();
  await patientCtx.close();
});
