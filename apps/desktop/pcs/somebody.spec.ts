/** One evening of somebody whose name on the PC has spaces and accents, and who isn't its administrator. */
import { homedir } from 'node:os';
import { expect, test } from '@playwright/test';
import { fromSetup, fromStore, powershell } from '../store/real.ts';
import { evening } from './evening.ts';
import { install, never, packageOf, setupFile } from './versions.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

test.beforeAll(() => {
  console.log(`at home in ${homedir()}`);
  const may =
    '[Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()';
  expect(powershell('-Command', `(${may}).IsInRole('Administrators')`)).toBe('False');
});

test('with the app from the Store', async () => {
  never();
  expect(install(packageOf('older', 'waits'))).toBe('');
  await evening(fromStore, 'Łucja 李');
});

test('with the app from the setup file', async () => {
  never();
  powershell('-Command', `Start-Process '${setupFile('older')}' '/S' -Wait`);
  await evening(fromSetup, 'Łucja 李');
});
