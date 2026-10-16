import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// The app reaches every callable function in one configured region. A callable declared without it
// would be deployed to the default region and then not be found. This checks each one names it.
const source = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');

describe('callable functions', () => {
  const callables = [...source.matchAll(/exports\.(\w+) = onCall\(([\s\S]*?)(?:async \(request\)|\n\s*async)/g)];

  it('finds every callable the app uses', () => {
    expect(callables.map((m) => m[1]).sort()).toEqual(
      ['adminUpdateEvent', 'createAdminInvite', 'deleteEvent', 'disconnectGoogleCalendar', 'exchangeGoogleAuthCode', 'grantAdminUser', 'listAdminUsers', 'revokeAdminUser'].sort()
    );
  });

  it('each one runs in the configured region', () => {
    for (const [, name, options] of callables) expect(options, name).toContain('region: REGION');
  });

  it('the region comes from FUNCTIONS_REGION and defaults to us-central1', () => {
    expect(source).toMatch(/const REGION = process\.env\.FUNCTIONS_REGION \|\| 'us-central1';/);
  });

  it('the Firestore trigger is not moved to that region, since it must stay with the database', () => {
    const trigger = source.slice(source.indexOf('onDocumentWritten('));
    expect(trigger.slice(0, 400)).not.toContain('region: REGION');
  });
});
