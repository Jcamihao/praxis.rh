export interface ChoiceChipsProps {
  options: (string | { value: string; label: string })[];
  value?: string;
  onChange?: (value: string) => void;
  /** aria-label of the group. */
  label?: string;
  /** separate = loose pills with border (tipo de ausência); joined = segmented track (Creditar / Compensar). @default "separate" */
  tone?: 'separate' | 'joined';
  style?: React.CSSProperties;
}
export declare function ChoiceChips(props: ChoiceChipsProps): JSX.Element;
