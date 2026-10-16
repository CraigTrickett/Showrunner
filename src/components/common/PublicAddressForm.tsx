import React, { useId, useState } from 'react';
import { setStoredPublicOrigin } from '@/lib/appAddress';
import { formFieldClass } from '@/components/common/StakeholderSelect';

/**
 * Asks for the address of the published app. Shown where links are made, when the admin is in AI Studio's
 * private preview, because a link made from there opens only for them and shows everyone else a 403 error.
 */
export const PublicAddressForm: React.FC<{ onSaved: (origin: string) => void }> = ({ onSaved }) => {
  const uid = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const result = setStoredPublicOrigin(value);
    if (result.ok === false) {
      setError(result.error);
      return;
    }
    setError('');
    onSaved(result.origin);
  };

  return (
    <form onSubmit={save} noValidate className="space-y-2 rounded border border-[#f0c36d] bg-[#fff8e5] p-3">
      <p className="text-[11px] leading-relaxed text-[#5c3d00]">
        <span className="font-semibold">You are in AI Studio&rsquo;s private preview.</span> A link made from here opens only for you, and shows everyone else a 403 error. Enter the address of the published app and links will use it instead.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[220px] flex-1">
          <label htmlFor={`${uid}-addr`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">
            Published app address
          </label>
          <input
            id={`${uid}-addr`}
            type="url"
            inputMode="url"
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="https://your-app.ai.studio"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-err` : undefined}
            className={formFieldClass}
          />
        </div>
        <button type="submit" className="focus-ring cursor-pointer rounded bg-[#0063a3] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#005084]">
          Use this address
        </button>
      </div>
      {error && (
        <p id={`${uid}-err`} role="alert" className="text-[11px] font-semibold text-[#9e1b16]">
          {error}
        </p>
      )}
    </form>
  );
};
