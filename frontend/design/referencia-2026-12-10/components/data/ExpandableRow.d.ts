export interface ExpandableRowProps {
  /** Display Bold 24px name. */
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Inline cells between title and "+" (entry time, StatusPill…). */
  meta?: React.ReactNode;
  open?: boolean;
  onToggle?: () => void;
  /** Detail grid shown when open (use <DetailGrid>). */
  children?: React.ReactNode;
  style?: React.CSSProperties;
}
export declare function ExpandableRow(props: ExpandableRowProps): JSX.Element;
