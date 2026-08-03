import type { JSX } from 'preact';

type Variant = 'default' | 'primary' | 'danger' | 'ghost';

interface ButtonProps extends Omit<JSX.HTMLAttributes<HTMLButtonElement>, 'class'> {
  variant?: Variant;
  block?: boolean;
  class?: string;
}

const variantClass: Record<Variant, string> = {
  default: 'wa-btn',
  primary: 'wa-btn wa-btn-primary',
  danger: 'wa-btn wa-btn-danger',
  ghost: 'wa-btn wa-btn-ghost',
};

export function Button({ variant = 'default', block, class: cls, ...rest }: ButtonProps) {
  const base = variantClass[variant] || 'wa-btn';
  const classes = [base, block ? 'wa-btn-block' : '', cls].filter(Boolean).join(' ');
  return <button class={classes} {...rest} />;
}
