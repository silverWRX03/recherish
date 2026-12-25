/** "About" in the app itself: its version, and the licenses that have to go wherever it goes. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { FOLDER, newBox, test } from './app.ts';

test('“About” says the program’s own version, and the licenses come with it', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 1);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'About' }).click();

  const ask = [
    '-NoProfile',
    '-Command',
    '(Get-Item -LiteralPath $env:EXE).VersionInfo.FileVersion',
  ];
  const env = { ...process.env, EXE: join(FOLDER, 'recherish.exe') };
  const version = String(execFileSync('powershell', ask, { env, windowsHide: true })).trim();
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  await expect(page.getByText(`Version ${version}`, { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Licenses' }).click();
  const beside = readFileSync(join(FOLDER, 'licenses.txt'), 'utf8');
  expect(beside).toContain('tauri 2.');
  await expect.poll(() => page.locator('.about-text').textContent()).toBe(beside);
});
