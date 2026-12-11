/**
 * @startingPoint section="Brand" subtitle="praxis wordmark and product lockup" viewport="700x200"
 */
export interface LogoProps {
  /** Product suffix (e.g. "rh", "notta"). Omit for the institutional "praxis." mark. */
  suffix?: string;
  /** Font size in px. Desktop header 34, mobile 26–28. Minimum 80px wide institutional / 120px lockup. @default 34 */
  size?: number;
  /** "dark" = black letters (on white/light gray); "light" = white letters (on black). @default "dark" */
  tone?: 'dark' | 'light';
  as?: 'span' | 'div' | 'h1';
  onClick?: () => void;
  style?: React.CSSProperties;
}
export declare function Logo(props: LogoProps): JSX.Element;
