import { test, expect } from '@playwright/test';
import { signInAs, toast } from './helpers';

test('doctor writes medicines and the patient sees them', async ({ page }) => {
  await signInAs(page, 'Doctor');
  await expect(page.getByText('How to see your patients')).toBeVisible();

  const row = page.locator('tr').filter({ hasText: 'Alex Johnson' }).first();
  await row.getByRole('button', { name: 'Prescribe' }).click();

  const dialog = page.locator('.modal-content').filter({ hasText: 'Write medicines' });
  await dialog.getByPlaceholder('e.g. Essential Hypertension, Bronchitis').fill('Seasonal flu');

  // A half-filled medicine is caught with a clear message
  await dialog.getByPlaceholder('Medicine name').first().fill('Paracetamol');
  await dialog.getByRole('button', { name: 'Save medicines' }).click();
  await expect(toast(page, 'Please fill dose')).toBeVisible();

  await dialog.getByPlaceholder('Dose (e.g. 500mg)').first().fill('500mg');
  await dialog.getByPlaceholder('How often (1-0-1)').first().fill('1-0-1');
  await dialog.getByPlaceholder('How many days').first().fill('3 Days');
  await dialog.getByRole('button', { name: 'Save medicines' }).click();
  await expect(toast(page, 'Medicines saved')).toBeVisible();

  await page.locator('.demo-role-buttons').getByRole('button', { name: /Patient/ }).click();
  await expect(page.getByText('Welcome, Alex Johnson')).toBeVisible();
  await page.locator('.sidebar-nav').getByRole('button', { name: 'My Medicines' }).click();
  await expect(page.getByText('Seasonal flu').first()).toBeVisible();
});
