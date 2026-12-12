export interface DurationValue { sign: '+' | '-'; hours: string; minutes: string; }
export interface DurationFieldProps {
  sign?: '+' | '-';
  hours?: string;
  minutes?: string;
  onChange?: (next: DurationValue) => void;
  /** "Informe horas ou minutos." · "O ajuste vai até 12 horas. Diminua o valor." · "Minutos vão de 0 a 59." */
  error?: string;
  style?: React.CSSProperties;
}
export declare function DurationField(props: DurationFieldProps): JSX.Element;
