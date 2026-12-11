export interface IconButtonProps {
  /** Lucide icon name. */
  icon: string;
  /** Required accessible label (pt-BR), e.g. "Fechar". */
  label: string;
  /** light = #F4F4F2 fill; dark = #1A1A1C on black; white = card fill; ghost = transparent. @default "light" */
  tone?: 'light' | 'dark' | 'white' | 'ghost';
  /** Diameter in px; never below 44 on touch. Header bell uses 48. @default 44 */
  size?: number;
  /** Shows the 9px sky notification dot. */
  badge?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}
export declare function IconButton(props: IconButtonProps): JSX.Element;
