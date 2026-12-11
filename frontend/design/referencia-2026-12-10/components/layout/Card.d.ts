export interface CardProps {
  children: React.ReactNode;
  padding?: number | string;
  /** Hover = inset 1.5px black outline. */
  interactive?: boolean;
  /** Inset 2px black outline (selected radio cards). */
  selected?: boolean;
  onClick?: () => void;
  /** black for highlight cards on the light body. @default "white" */
  tone?: 'white' | 'black';
  style?: React.CSSProperties;
}
export declare function Card(props: CardProps): JSX.Element;
