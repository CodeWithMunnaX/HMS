import { test, expect } from '@playwright/test';
import { signInAs, toast } from './helpers';

test.describe('patient', () => {
  test('sees the plain guide and books, then cancels, a visit', async ({ page }) => {
    await signInAs(page, 'Patient');
    await expect(page.getByText('How to see a doctor')).toBeVisible();

    await page.getByRole('button', { name: 'Book a visit' }).first().click();
    const dialog = page.locator('.modal-content, [role="dialog"]').filter({ hasText: 'Step 1: Choose a doctor' });
    await expect(dialog).toBeVisible();

    await dialog.locator('.portal-doctor-picker button').nth(1).click();
    // pick a day a week ahead so the test never meets an already-booked time
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await dialog.locator('input[type="date"]').fill(day);
    await expect(dialog.getByText('Chosen')).toBeVisible();
    await dialog.getByRole('button', { name: '+ Fever & Chills' }).click();
    await dialog.getByRole('button', { name: 'Book visit' }).click();

    await expect(toast(page, 'Token #')).toBeVisible();

    await page.locator('.sidebar-nav').getByRole('button', { name: 'My Visits' }).click();
    const row = page.locator('tr').filter({ hasText: 'Fever' }).first();
    await expect(row).toBeVisible();

    page.once('dialog', (dlg) => dlg.accept());
    await row.getByRole('button', { name: 'Cancel' }).click();
    await expect(toast(page, 'Your visit is cancelled')).toBeVisible();
    await expect(row.getByText('Cancelled')).toBeVisible();
  });

  test('cannot open staff pages by typing their address', async ({ page }) => {
    await signInAs(page, 'Patient');
    await page.goto('/app/billing');
    await expect(page.getByText('My Bills').first()).toBeVisible();
    await page.goto('/app/wards');
    await expect(page).toHaveURL(/\/app\/overview/);
  });
});
