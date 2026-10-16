import { describe, it, expect } from 'vitest';
import { APP_NAME, checkNewPassword, describeResetError, inviteGmailCompose, inviteMailto, inviteMessage, MIN_PASSWORD_LENGTH, parseAuthAction } from './authAction';

describe('parseAuthAction', () => {
  it('reads an invitation link', () => {
    expect(parseAuthAction('?mode=resetPassword&oobCode=abc123&invited=1')).toEqual({ mode: 'resetPassword', oobCode: 'abc123', invited: true });
  });
  it('reads a plain reset link, which has no invited flag', () => {
    expect(parseAuthAction('?mode=resetPassword&oobCode=abc123&apiKey=k&lang=en')).toEqual({ mode: 'resetPassword', oobCode: 'abc123', invited: false });
  });
  it('accepts the query with or without its leading question mark', () => {
    expect(parseAuthAction('mode=resetPassword&oobCode=x')).not.toBeNull();
  });
  it('decodes the code', () => {
    expect(parseAuthAction('?mode=resetPassword&oobCode=a%2Fb%26c')!.oobCode).toBe('a/b&c');
  });
  it('is null for anything else, so ordinary visits are untouched', () => {
    for (const q of ['', '?', '?utm_source=x', '?mode=verifyEmail&oobCode=x', '?mode=recoverEmail&oobCode=x', '?mode=resetPassword', '?mode=resetPassword&oobCode=', '?oobCode=x']) {
      expect(parseAuthAction(q), q).toBeNull();
    }
  });
  it('refuses a code that is far too long or has spaces in it', () => {
    expect(parseAuthAction(`?mode=resetPassword&oobCode=${'a'.repeat(600)}`)).toBeNull();
    expect(parseAuthAction('?mode=resetPassword&oobCode=a%20b')).toBeNull();
  });
  it('treats only the exact value 1 as an invitation', () => {
    expect(parseAuthAction('?mode=resetPassword&oobCode=x&invited=true')!.invited).toBe(false);
    expect(parseAuthAction('?mode=resetPassword&oobCode=x&invited=0')!.invited).toBe(false);
  });
});

describe('checkNewPassword', () => {
  it('accepts a long enough password that matches', () => {
    expect(checkNewPassword('correct horse', 'correct horse')).toBeNull();
    expect(checkNewPassword('x'.repeat(MIN_PASSWORD_LENGTH), 'x'.repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });
  it('refuses one that is too short, before checking the match', () => {
    expect(checkNewPassword('short', 'short')).toBe('Use at least 8 characters.');
    expect(checkNewPassword('', '')).toBe('Use at least 8 characters.');
  });
  it('refuses two that differ', () => {
    expect(checkNewPassword('correct horse', 'correct horsE')).toBe('The two passwords do not match.');
  });
  it('counts a password of only spaces as a password: it is the person\'s choice', () => {
    expect(checkNewPassword('        ', '        ')).toBeNull();
  });
});

describe('describeResetError', () => {
  it('explains an expired, used, disabled, missing or weak case in plain words', () => {
    expect(describeResetError('auth/expired-action-code')).toMatch(/expired/);
    expect(describeResetError('auth/invalid-action-code')).toMatch(/already been used/);
    expect(describeResetError('auth/user-disabled')).toMatch(/disabled/);
    expect(describeResetError('auth/user-not-found')).toMatch(/no account/);
    expect(describeResetError('auth/weak-password')).toMatch(/stronger/);
  });
  it('tells a network problem from the rest', () => {
    expect(describeResetError('auth/network-request-failed')).toMatch(/connection/);
  });
  it('has an answer for anything else, and never shows a raw code', () => {
    expect(describeResetError('auth/something-new')).toBe('Something went wrong. Please try again.');
    expect(describeResetError('')).not.toMatch(/auth\//);
  });
});

describe('the invitation message', () => {
  const link = 'https://app.example.com/?mode=resetPassword&oobCode=abc&invited=1';
  const msg = inviteMessage({ email: 'new@example.com', link, invitedBy: 'Craig Trickett' });

  it('says it is for Showrunner, who sent it, and that they are new', () => {
    expect(msg.subject).toBe('You have been given access to Showrunner');
    expect(msg.body).toContain('Craig Trickett has given you admin access to Showrunner');
    expect(msg.body).toContain('Set your password to get started');
    expect(msg.body).toContain('Then sign in with new@example.com');
  });
  it('contains the link, on a line of its own so mail apps make it clickable', () => {
    expect(msg.body.split('\n')).toContain(link);
  });
  it('never mentions another app or the project\'s default name', () => {
    expect(msg.subject + msg.body).not.toMatch(/Google Chat|Firebase|Expo Staffing/i);
    expect(APP_NAME).toBe('Showrunner');
  });
  it('is warned about expiry, without promising a time it cannot know', () => {
    expect(msg.body).toMatch(/can be used once and stops working after a short time/);
  });
  it('falls back to a plain sender when none is given', () => {
    expect(inviteMessage({ email: 'a@b.co', link }).body).toContain('An administrator has given you');
  });

  it('builds a mailto link that survives the characters in the link', () => {
    const href = inviteMailto('new@example.com', msg);
    expect(href.startsWith('mailto:new%40example.com?subject=')).toBe(true);
    const url = new URL(href.replace('mailto:', 'http://x/'));
    expect(url.searchParams.get('subject')).toBe(msg.subject);
    expect(url.searchParams.get('body')).toBe(msg.body);
  });
  it('encodes an address with a plus sign', () => {
    expect(inviteMailto('a+b@example.com', msg)).toContain('mailto:a%2Bb%40example.com');
  });
});


describe('inviteGmailCompose', () => {
  const link = 'https://app.example.com/?mode=resetPassword&oobCode=a%2Fb&invited=1';
  const msg = inviteMessage({ email: 'a+b@example.com', link, invitedBy: 'Craig' });
  const url = new URL(inviteGmailCompose('a+b@example.com', msg));

  it('opens a new message in Gmail on the web', () => {
    expect(url.origin + url.pathname).toBe('https://mail.google.com/mail/');
    expect(url.searchParams.get('view')).toBe('cm');
  });
  it('is addressed to the person, with the subject and body written, whatever characters they hold', () => {
    expect(url.searchParams.get('to')).toBe('a+b@example.com');
    expect(url.searchParams.get('su')).toBe(msg.subject);
    expect(url.searchParams.get('body')).toBe(msg.body);
    expect(url.searchParams.get('body')).toContain(link);
  });
});
