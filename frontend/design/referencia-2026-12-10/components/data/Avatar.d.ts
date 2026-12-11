export interface AvatarProps {
  name?: string;
  initials?: string;
  /** 30 timeline · 34 table · 40 list · 48 header · 72 profile. @default 40 */
  size?: number;
  /** pastel = color derived from the name (same person, same color) · light #EDEDEA · dark black · white (on black) · ink #2A2A2D (on black) · accent sky. @default "pastel" */
  tone?: 'pastel' | 'light' | 'dark' | 'white' | 'ink' | 'accent';
  style?: React.CSSProperties;
}
export declare function Avatar(props: AvatarProps): JSX.Element;
