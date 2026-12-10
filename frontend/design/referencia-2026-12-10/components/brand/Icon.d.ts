export interface IconProps {
  /** Lucide icon name, kebab-case (e.g. "users", "calendar", "circle-alert"). */
  name: string;
  /** Pixel size. 16 inline, 18–22 in buttons/tabs. @default 20 */
  size?: number;
  /** Any CSS color. @default "currentColor" */
  color?: string;
  /** Accessible label; omit for decorative icons. */
  label?: string;
  style?: React.CSSProperties;
}
export declare function Icon(props: IconProps): JSX.Element;
