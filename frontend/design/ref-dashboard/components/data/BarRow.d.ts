export interface BarRowProps {
  /** Text legend (always present; charts never rely on color). */
  label: string;
  /** Optional status dot shape before the label. */
  shape?: import('../feedback/StatusPill').StatusShape;
  value: number;
  /** Value that fills the track. For diverging, the max absolute value. @default 100 */
  max?: number;
  /** Text shown at the right instead of value ("+6h"). */
  display?: React.ReactNode;
  /** Center-origin bar: positive black to the right, negative sky to the left. */
  diverging?: boolean;
  style?: React.CSSProperties;
}
export declare function BarRow(props: BarRowProps): JSX.Element;
