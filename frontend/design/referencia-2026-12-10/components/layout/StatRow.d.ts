export interface StatRowProps {
  /** accent = number in sky blue (use for the one figure that needs attention). */
  items: { value: React.ReactNode; label: string; accent?: boolean; onClick?: () => void }[];
  style?: React.CSSProperties;
}
export declare function StatRow(props: StatRowProps): JSX.Element;
