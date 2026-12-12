export interface DotTitleProps {
  /** Title text WITHOUT the final period — the blue dot is appended. */
  children: React.ReactNode;
  /** hero = page hero (clamp 44–76px); display 96; title 56; section 36; md 30. @default "section" */
  size?: 'hero' | 'display' | 'title' | 'section' | 'md';
  as?: 'h1' | 'h2' | 'h3' | 'span';
  color?: string;
  style?: React.CSSProperties;
}
export declare function DotTitle(props: DotTitleProps): JSX.Element;
