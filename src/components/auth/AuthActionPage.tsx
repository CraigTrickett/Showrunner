import React, { useEffect, useId, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import type { AuthAction } from '@/lib/authAction';
import { APP_NAME, checkNewPassword, MIN_PASSWORD_LENGTH } from '@/lib/authAction';
import { completePasswordReset, verifyResetCode } from '@/lib/firebase';
import { usePageFocus } from '@/lib/hooks';
import { formFieldClass } from '@/components/common/StakeholderSelect';

interface AuthActionPageProps {
  action: AuthAction;
  /** Called when the person is finished and should go on to sign in. */
  onDone: () => void;
}

type Phase = { name: 'checking' } | { name: 'ready'; email: string } | { name: 'invalid'; message: string } | { name: 'saved'; email: string };

/**
 * Where an invitation or reset link opens: Showrunner's own page, in Showrunner's own look and words,
 * instead of the generic page Firebase hosts for every app in the project.
 */
export const AuthActionPage: React.FC<AuthActionPageProps> = ({ action, onDone }) => {
  const uid = useId();
  const ref = usePageFocus<HTMLElement>();
  const [phase, setPhase] = useState<Phase>({ name: 'checking' });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    verifyResetCode(action.oobCode).then((result) => {
      if (cancelled) return;
      setPhase(result.ok === false ? { name: 'invalid', message: result.error } : { name: 'ready', email: result.email });
    });
    return () => {
      cancelled = true;
    };
  }, [action.oobCode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phase.name !== 'ready' || saving) return;
    const problem = checkNewPassword(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setSaving(true);
    const result = await completePasswordReset(action.oobCode, password);
    setSaving(false);
    if (result.ok === false) {
      // A code that has stopped working cannot be retried; anything else (a weak password, a dropped connection) can.
      if (/expired|already been used|no account|disabled/.test(result.error)) setPhase({ name: 'invalid', message: result.error });
      else setError(result.error);
      return;
    }
    setPassword('');
    setConfirm('');
    setPhase({ name: 'saved', email: phase.email });
  };

  const title = phase.name === 'saved' ? 'Your password is set' : action.invited ? `Welcome to ${APP_NAME}` : `Reset your ${APP_NAME} password`;
  const toggle = (
    <button
      type="button"
      onClick={() => setShow((v) => !v)}
      aria-pressed={show}
      aria-label={show ? 'Hide passwords' : 'Show passwords'}
      className="focus-ring absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-[#46535e] hover:text-[#0063a3]"
    >
      {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <section ref={ref} tabIndex={-1} aria-labelledby={`${uid}-title`} className="space-y-5 rounded border border-[#d8dce0] bg-white p-6 shadow-xs focus:outline-hidden">
        <div>
          <h1 id={`${uid}-title`} className="text-lg font-bold tracking-tight text-[#252a2e]">
            {title}
          </h1>
        </div>

        {phase.name === 'checking' && (
          <p role="status" className="flex items-center gap-2 text-xs text-[#46535e]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0063a3]" aria-hidden="true" />
            Checking your link
          </p>
        )}

        {phase.name === 'invalid' && (
          <div className="space-y-4">
            <p role="alert" className="text-xs leading-relaxed text-[#9e1b16]">
              {phase.message}
            </p>
            <button type="button" onClick={onDone} className="focus-ring cursor-pointer rounded bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005084]">
              Go to sign in
            </button>
          </div>
        )}

        {phase.name === 'ready' && (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <p className="text-xs leading-relaxed text-[#46535e]">
              {action.invited ? (
                <>
                  Set a password for <span className="font-semibold text-[#252a2e]">{phase.email}</span> to finish setting up your {APP_NAME} account.
                </>
              ) : (
                <>
                  Choose a new password for <span className="font-semibold text-[#252a2e]">{phase.email}</span>.
                </>
              )}
            </p>
            <div>
              <label htmlFor={`${uid}-p`} className="mb-1 block text-xs font-semibold text-[#252a2e]">
                New password
              </label>
              <div className="relative">
                <input
                  id={`${uid}-p`}
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={`${uid}-hint`}
                  className={`${formFieldClass} pr-9`}
                />
                {toggle}
              </div>
              <p id={`${uid}-hint`} className="mt-1 text-[11px] text-[#46535e]">
                At least {MIN_PASSWORD_LENGTH} characters.
              </p>
            </div>
            <div>
              <label htmlFor={`${uid}-c`} className="mb-1 block text-xs font-semibold text-[#252a2e]">
                Confirm password
              </label>
              <input id={`${uid}-c`} type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={formFieldClass} />
            </div>
            {error && (
              <p role="alert" className="text-xs font-semibold text-[#9e1b16]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="focus-ring flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-[#0063a3] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#005084] disabled:cursor-default disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {action.invited ? 'Set password' : 'Save password'}
            </button>
          </form>
        )}

        {phase.name === 'saved' && (
          <div className="space-y-4">
            <p role="status" className="text-xs leading-relaxed text-[#46535e]">
              You can now sign in to {APP_NAME} with <span className="font-semibold text-[#252a2e]">{phase.email}</span>.
            </p>
            <button type="button" onClick={onDone} className="focus-ring cursor-pointer rounded bg-[#0063a3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005084]">
              Sign in
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
