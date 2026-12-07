import { AlertCircle, Check, ChevronDown, LoaderCircle, Search } from 'lucide-react';

export function Button({
  children,
  variant = 'secondary',
  type = 'button',
  disabled = false,
  loading = false,
  className = '',
  as: Element = 'button',
  ...props
}) {
  return (
    <Element
      className={`nb-button nb-button--${variant} ${className}`.trim()}
      {...(Element === 'button' ? { type, disabled: disabled || loading, 'aria-busy': loading || undefined } : {})}
      {...props}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="icon-spin" size={18} /> : children}
    </Element>
  );
}

export function Card({ children, className = '', as: Element = 'section', ...props }) {
  return (
    <Element className={`nb-card ${className}`.trim()} {...props}>
      {children}
    </Element>
  );
}

export function Pill({ children, tone = 'neutral', className = '' }) {
  return <span className={`nb-pill nb-pill--${tone} ${className}`.trim()}>{children}</span>;
}

export function Input({ label, error, id, ...props }) {
  const inputId = id || props.name;
  return (
    <label className="field" htmlFor={inputId}>
      <span className="field__label">{label}</span>
      <input id={inputId} className={error ? 'field__control field__control--error' : 'field__control'} aria-invalid={Boolean(error)} {...props} />
      {error && <span className="field__error">{error}</span>}
    </label>
  );
}

export function Select({ label, children, id, ...props }) {
  const inputId = id || props.name;
  return (
    <label className="field" htmlFor={inputId}>
      <span className="field__label">{label}</span>
      <span className="field__select-wrap">
        <select id={inputId} className="field__control" {...props}>{children}</select>
        <ChevronDown aria-hidden="true" size={18} />
      </span>
    </label>
  );
}

export function Checkbox({ label, ...props }) {
  return (
    <label className="checkbox">
      <input type="checkbox" {...props} />
      <span className="checkbox__box" aria-hidden="true"><Check size={14} /></span>
      <span>{label}</span>
    </label>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`.trim()} aria-hidden="true" />;
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="state-box" role="status">
      <Search size={24} aria-hidden="true" />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', children, action }) {
  return (
    <div className="state-box state-box--error" role="alert">
      <AlertCircle size={24} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{children || 'Please try again in a moment.'}</p>
      {action}
    </div>
  );
}

export function ProgressBar({ value, label }) {
  const safeValue = Math.max(0, Math.min(100, value));
  return (
    <div className="progress">
      <div className="progress__track" role="progressbar" aria-label={label} aria-valuenow={safeValue} aria-valuemin="0" aria-valuemax="100">
        <span style={{ width: `${safeValue}%` }} />
      </div>
      <span className="progress__label">{safeValue}%</span>
    </div>
  );
}

export function SearchIcon() {
  return <Search aria-hidden="true" size={18} />;
}
