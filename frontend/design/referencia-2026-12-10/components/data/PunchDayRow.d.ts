export interface PunchDayRowProps {
  /** "03" */
  day: string;
  /** "ter" */
  weekday: string;
  /** [entrada, saída p/ intervalo, retorno, saída] as HH:MM, or undefined when there is no record. */
  punches?: [string, string, string, string];
  /** "8h 12min" */
  hours?: string;
  /** ok = normal workday · folga = non-working day · feriado · ausencia · pendente = workday with no record (shows Ajustar). @default "ok" */
  kind?: 'ok' | 'folga' | 'feriado' | 'ausencia' | 'pendente';
  /** Tag text: "Feriado · Finados", "Atestado", "Folga", "Sem registro". */
  label?: string;
  onAdjust?: () => void;
  /** Mobile layout: punches on one line, tag and hours below. */
  compact?: boolean;
  style?: React.CSSProperties;
}
export declare function PunchDayRow(props: PunchDayRowProps): JSX.Element;
