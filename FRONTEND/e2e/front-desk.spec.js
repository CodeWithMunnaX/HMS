import { test, expect } from '@playwright/test';
import { signInAs, toast } from './helpers';

test.describe('front desk', () => {
  test('makes a bill and records the payment', async ({ page }) => {
    await signInAs(page, 'Receptionist');
    await expect(page.getByText('How to help a patient at the desk')).toBeVisible();
    await page.locator('.sidebar-nav').getByRole('button', { name: 'Bills & Payments' }).click();

    await page.getByRole('button', { name: 'Create Invoice' }).click();
    const dialog = page.locator('.modal-content').filter({ hasText: 'Select Patient' });
    const patientSelect = dialog.locator('select').first();
    await patientSelect.selectOption(await patientSelect.locator('option', { hasText: 'Sophia Martinez' }).getAttribute('value'));
    await dialog.getByPlaceholder('Description').first().fill('Blood test');
    await dialog.getByPlaceholder('Price (₹)').first().fill('400');
    await dialog.getByRole('button', { name: 'Save bill' }).click();
    await expect(toast(page, /invoice|bill/i)).toBeVisible();

    const row = page.locator('tr').filter({ hasText: 'Sophia Martinez' }).filter({ has: page.getByRole('button', { name: 'Record payment' }) }).first();
    await row.getByRole('button', { name: 'Record payment' }).click();
    const pay = page.locator('.modal-content').filter({ hasText: 'Payment Amount' });
    await pay.getByRole('button', { name: /Record|Confirm|Pay/ }).last().click();
    await expect(toast(page, /payment/i)).toBeVisible();
  });

  test('gives a bed and frees it when the patient goes home', async ({ page }) => {
    await signInAs(page, 'Receptionist');
    await page.locator('.sidebar-nav').getByRole('button', { name: 'Beds' }).click();

    await page.getByRole('button', { name: 'Give bed' }).first().click();
    const dialog = page.locator('.modal-content').filter({ hasText: 'Admit Patient to Bed' });
    await dialog.getByRole('combobox').first().click();
    await dialog.getByRole('option', { name: /Emily Chen/ }).click();
    await dialog.getByRole('button', { name: /Admit|Confirm|Allocate/ }).last().click();
    await expect(toast(page, 'is admitted to bed')).toBeVisible();

    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Patient going home' }).first().click();
    await expect(toast(page, 'has gone home')).toBeVisible();
  });
});

test('a visitor can ask the help chat without signing in', async ({ page }) => {
  await page.goto('/');
  const answer = await page.request.post('http://127.0.0.1:5000/api/chatbot/query', { data: { message: 'which doctors are there?' } });
  expect(answer.ok()).toBeTruthy();
  expect((await answer.json()).reply).toContain('Dr.');
});

test('a new person signs up and lands in the patient area', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel(/full name/i).fill('Ravi Kumar');
  await page.getByLabel(/email/i).fill(`ravi${Date.now()}@example.com`);
  await page.getByLabel(/phone/i).fill('98765 43210');
  await page.getByLabel(/^password/i).first().fill('Ravi@12345');
  const confirm = page.getByLabel(/confirm/i);
  if (await confirm.count()) await confirm.fill('Ravi@12345');
  await page.getByRole('button', { name: /create|sign up|register/i }).last().click();
  await expect(page).toHaveURL(/\/app\/overview/);
  await expect(page.getByText('Welcome, Ravi Kumar')).toBeVisible();
});
