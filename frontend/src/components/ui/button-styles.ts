// Classes do botão, separadas do componente para links com cara de botão (<Link>) usarem também.
export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:opacity-90',
  secondary: 'border border-border bg-surface text-text hover:bg-bg',
  ghost: 'text-primary-text hover:bg-surface',
};

export function buttonClasses(variant: ButtonVariant = 'primary', className = '') {
  // faisca-btn: gancho das animações vivas (DEC-146, index.css).
  return `faisca-btn inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${className}`;
}
