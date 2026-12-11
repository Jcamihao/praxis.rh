export interface SwitchProps {
  checked?: boolean;
  onChange?: (next: boolean) => void;
  /** Text beside the track; prefer the state ("Obrigatório" / "Opcional"). */
  label?: React.ReactNode;
  /** md 46×28, lg 56×34. @default "md" */
  size?: 'md' | 'lg';
  disabled?: boolean;
  style?: React.CSSProperties;
}
export declare function Switch(props: SwitchProps): JSX.Element;
