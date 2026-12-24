import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'main' | 'plain' | 'quiet';
  /** Why it cannot be used now. The button stays reachable, so the reason can be read. */
  why?: string | null;
  children: ReactNode;
}

export function Button({ tone = 'plain', why = null, className = '', onClick, children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`button ${tone} ${className}`}
      aria-disabled={why ? true : undefined}
      onClick={(event) => {
        if (!why) onClick?.(event);
      }}
      {...rest}
    >
      <span className="button-label">{children}</span>
      {why && <span className="why">{why}</span>}
    </button>
  );
}
