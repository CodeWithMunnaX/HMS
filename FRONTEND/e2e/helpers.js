import { expect } from '@playwright/test';

// Sign in with one of the quick demo buttons on the sign-in page
export const signInAs = async (page, role) => {
  await page.goto('/login');
  await page.locator('.cp-quick-demo button', { hasText: role }).click();
  await expect(page).toHaveURL(/\/app\//);
};

export const toast = (page, text) => page.locator('.toast-item').filter({ hasText: text });
