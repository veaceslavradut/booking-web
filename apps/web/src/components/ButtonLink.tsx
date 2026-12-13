import { Link, type LinkProps } from 'react-router';
import styles from './Button.module.css';

interface ButtonLinkProps extends LinkProps {
  variant?: 'primary' | 'secondary';
}

/** A router link that looks like a Button, for navigation actions. */
export function ButtonLink({ variant = 'primary', className, ...rest }: ButtonLinkProps) {
  return (
    <Link
      className={[styles.button, styles[variant], styles.link, className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
}
