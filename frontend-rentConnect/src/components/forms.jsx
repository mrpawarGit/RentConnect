import { forwardRef, useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { Input } from './ui';
import { cn } from '../lib/utils';
import { z } from 'zod';

/** Same rules as the backend: 8-72 chars, at least one letter and one number. */
export const passwordRule = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .refine((v) => /[A-Za-z]/.test(v), 'Include at least one letter')
  .refine((v) => /\d/.test(v), 'Include at least one number');

export const PasswordInput = forwardRef(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={show ? 'text' : 'password'} className="pr-11" {...props} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-600"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});

export function PasswordRules({ value = '' }) {
  const rules = [
    ['8+ characters', value.length >= 8],
    ['A letter', /[A-Za-z]/.test(value)],
    ['A number', /\d/.test(value)],
  ];
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Password requirements">
      {rules.map(([label, ok]) => (
        <li key={label} className={cn('inline-flex items-center gap-1', ok ? 'text-emerald-600' : 'text-slate-400')}>
          <Check className="h-3.5 w-3.5" aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** Apply server-side field errors (from the API) onto react-hook-form fields. */
export function applyFieldErrors(setError, fieldErrors, known) {
  let applied = false;
  for (const [field, message] of Object.entries(fieldErrors || {})) {
    if (!known || known.includes(field)) {
      setError(field, { type: 'server', message });
      applied = true;
    }
  }
  return applied;
}
