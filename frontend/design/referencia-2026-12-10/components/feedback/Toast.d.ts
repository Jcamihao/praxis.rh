export interface ToastProps {
  /** Short past-tense confirmation, ends in a period ("Link copiado."). */
  children: React.ReactNode;
  /** "fixed" for pages; "absolute" inside a device frame; "static" for previews. @default "fixed" */
  position?: 'fixed' | 'absolute' | 'static';
  bottom?: number;
  style?: React.CSSProperties;
}
export declare function Toast(props: ToastProps): JSX.Element;
