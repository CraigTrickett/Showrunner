/**
 * The pieces of the invitation and password flow that need no browser: reading the link, what the
 * invitation says, and what counts as a good enough password.
 */
export const APP_NAME = 'Showrunner';
export const MIN_PASSWORD_LENGTH = 8;

export interface AuthAction {
  mode: 'resetPassword';
  /** The one-time code Firebase made for this link. */
  oobCode: string;
  /** True for a first-time invitation, false for a reset by someone who already had a password. */
  invited: boolean;
}

/** What an address such as "/?mode=resetPassword&oobCode=...&invited=1" is asking for, or null if it is not one. */
export function parseAuthAction(search: string): AuthAction | null {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  if (params.get('mode') !== 'resetPassword') return null;
  const oobCode = (params.get('oobCode') || '').trim();
  if (!oobCode || oobCode.length > 512 || /\s/.test(oobCode)) return null;
  return { mode: 'resetPassword', oobCode, invited: params.get('invited') === '1' };
}

/** Why a password is not acceptable, or null if it is. */
export function checkNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password !== confirm) return 'The two passwords do not match.';
  return null;
}

/** A plain-language reason for a failed code check or password save, from Firebase's error code. */
export function describeResetError(code: string): string {
  if (code.includes('expired-action-code')) return 'This link has expired. Ask the person who invited you to send a new one.';
  if (code.includes('invalid-action-code')) {
    return 'This link has already been used, or it is not valid. If you have already set a password, sign in. Otherwise ask for a new link.';
  }
  if (code.includes('user-disabled')) return 'This account has been disabled. Ask an administrator for help.';
  if (code.includes('user-not-found')) return 'There is no account for this link any more. Ask for a new invitation.';
  if (code.includes('weak-password')) return `Choose a stronger password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (code.includes('network') || code.includes('unavailable')) return 'Could not reach the server. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}

export interface InviteMessage {
  subject: string;
  body: string;
}

/** The note an admin sends with an invitation link. Worded for Showrunner, and for someone new to it. */
export function inviteMessage({ email, link, invitedBy }: { email: string; link: string; invitedBy?: string }): InviteMessage {
  const who = invitedBy || 'An administrator';
  return {
    subject: `You have been given access to ${APP_NAME}`,
    body: [
      'Hello,',
      '',
      `${who} has given you admin access to ${APP_NAME}, our event planning and staffing tool.`,
      '',
      'Set your password to get started:',
      link,
      '',
      `Then sign in with ${email}.`,
      '',
      'The link can be used once and stops working after a short time. If it has stopped working, ask for a new one.',
    ].join('\n'),
  };
}

/** A mailto: link that opens the sender's own mail app with the invitation written out. */
export function inviteMailto(to: string, message: InviteMessage): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.body)}`;
}

/**
 * A link that opens a new message in Gmail on the web, to the person, already written. A mailto: link
 * hands over to whatever mail app the browser has registered, and when that is Gmail on the web inside
 * a frame (as in AI Studio's preview) Gmail refuses to load. This one is meant to be opened in a new tab.
 */
export function inviteGmailCompose(to: string, message: InviteMessage): string {
  const params = new URLSearchParams({ view: 'cm', fs: '1', to, su: message.subject, body: message.body });
  return `https://mail.google.com/mail/?${params.toString()}`;
}
