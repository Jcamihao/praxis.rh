import React from 'react';
import { Icon } from '../brand/Icon.jsx';
const H = { sm: 40, md: 46, lg: 52, xl: 60 };
const FS = { sm: 14, md: 15, lg: 16, xl: 17 };
const V = {
  primary:   { background: 'var(--praxis-sky)', color: 'var(--praxis-black)', border: '0', fontWeight: 700 },
  secondary: { background: 'transparent', color: 'var(--praxis-black)', border: '1px solid var(--border-control)', fontWeight: 500 },
  dark:      { background: 'var(--praxis-black)', color: 'var(--praxis-white)', border: '0', fontWeight: 700 },
  inverse:   { background: 'transparent', color: 'var(--praxis-white)', border: '1px solid var(--border-inverse-control)', fontWeight: 500 },
  light:     { background: 'var(--praxis-white)', color: 'var(--praxis-black)', border: '0', fontWeight: 700 },
  link:      { background: 'transparent', color: 'inherit', border: '0', fontWeight: 500, textDecoration: 'underline', textUnderlineOffset: 3, padding: 0 },
};
/** Pill button. Primary = sky blue with black text. */
export function Button({ children, variant = 'primary', size = 'md', icon, iconRight, fullWidth, disabled, loading, type = 'button', onClick, style, ...rest }) {
  const [hover, setHover] = React.useState(false);
  const v = V[variant] || V.primary;
  const off = disabled || loading;
  const hoverBorder = hover && !off && (variant === 'secondary' ? { borderColor: 'var(--praxis-black)' } : variant === 'inverse' ? { borderColor: 'var(--praxis-white)' } : null);
  return React.createElement('button', {
    type, disabled: off, onClick, onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false), 'aria-busy': loading || undefined, ...rest,
    style: { display: fullWidth ? 'flex' : 'inline-flex', width: fullWidth ? '100%' : undefined, alignItems: 'center', justifyContent: 'center', gap: 8,
      height: variant === 'link' ? undefined : H[size], minHeight: variant === 'link' ? 44 : undefined, padding: variant === 'link' ? 0 : '0 ' + (size === 'sm' ? 16 : 20) + 'px',
      borderRadius: 999, fontFamily: 'var(--font-text)', fontSize: FS[size], whiteSpace: 'nowrap', cursor: off ? 'not-allowed' : 'pointer', opacity: off ? 0.5 : 1,
      ...v, ...hoverBorder, ...style },
  },
    loading ? React.createElement('span', { 'aria-hidden': true, style: { width: 16, height: 16, borderRadius: '50%', border: '2.5px solid currentColor', borderRightColor: 'transparent', boxSizing: 'border-box', animation: 'praxis-spin .8s linear infinite' } }) : icon ? React.createElement(Icon, { name: icon, size: 17 }) : null,
    children,
    iconRight ? React.createElement(Icon, { name: iconRight, size: 16 }) : null);
}
