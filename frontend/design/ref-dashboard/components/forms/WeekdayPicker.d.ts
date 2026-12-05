export interface WeekdayPickerProps {
  /** Seven booleans, Monday to Sunday. @default seg–sex on */
  value?: boolean[];
  onChange?: (next: boolean[]) => void;
  /** e.g. "Escolha pelo menos um dia útil." */
  error?: string;
  style?: React.CSSProperties;
}
export declare function WeekdayPicker(props: WeekdayPickerProps): JSX.Element;
