/**
 * @startingPoint section="Actions" subtitle="Pill buttons: primary sky, secondary outline, dark, inverse" viewport="700x260"
 */
export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'style'> {
  children?: React.ReactNode;
  /** primary = sky bg + black 700 text (main action, max one per area). secondary = outline #C9C9C5. dark = black fill (confirm in dialogs). inverse = outline on black. light = white fill on black. link = underlined text. @default "primary" */
  variant?: 'primary' | 'secondary' | 'dark' | 'inverse' | 'light' | 'link';
  /** sm 40 · md 46 · lg 52 · xl 60 px high. @default "md" */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Lucide icon name before the label. */
  icon?: string;
  /** Lucide icon name after the label (e.g. "arrow-right"). */
  iconRight?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  /** Shows a spinner and disables; pair with a gerund label ("Salvando…"). */
  loading?: boolean;
  style?: React.CSSProperties;
}
export declare function Button(props: ButtonProps): JSX.Element;
