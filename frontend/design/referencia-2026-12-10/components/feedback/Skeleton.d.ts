export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  /** light #EDEDEA (inside cards) · medium #E6E6E2 (on page) · dark #2A2A2D (on black). @default "light" */
  tone?: 'light' | 'medium' | 'dark';
  style?: React.CSSProperties;
}
export declare function Skeleton(props: SkeletonProps): JSX.Element;
