'use client';
import type { ButtonHTMLAttributes } from 'react';
import { useFormStatus } from 'react-dom';

/**
 * A form's button that answers the tap straight away. While the form is being sent it dims, shows a small
 * spinner (see globals.css, button[data-pending]) and cannot be tapped twice. Outside a form, or on a form
 * that posts to a plain address, it behaves exactly like a normal button.
 */
export function FormButton({ disabled, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} disabled={disabled || pending} aria-busy={pending || undefined} data-pending={pending ? '' : undefined}>
      {children}
    </button>
  );
}
