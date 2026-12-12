export interface SearchFieldProps {
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** e.g. "Nome, cargo ou ID". @default "Buscar" */
  placeholder?: string;
  label?: string;
  /** dark = #1A1A1C pill on black hero; light = white pill on #F4F4F2. @default "light" */
  tone?: 'light' | 'dark';
  disabled?: boolean;
  style?: React.CSSProperties;
}
export declare function SearchField(props: SearchFieldProps): JSX.Element;
