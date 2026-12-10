export interface TextFieldProps {
  /** Visible label above the field (always shown; never placeholder-only). */
  label?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  placeholder?: string;
  /** Error text. Never repeat the user's invalid value in it. */
  error?: string;
  hint?: string;
  /** Read-only renders on #EDEDEA without border (e.g. candidate name). */
  readOnly?: boolean;
  disabled?: boolean;
  /** Shows a "n/max" counter in the label row. */
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  type?: string;
  inputMode?: 'text' | 'numeric' | 'tel' | 'email';
  id?: string;
  /** md = 52px (painel), lg = 54px (celular). @default "md" */
  size?: 'md' | 'lg';
  style?: React.CSSProperties;
}
export declare function TextField(props: TextFieldProps): JSX.Element;
