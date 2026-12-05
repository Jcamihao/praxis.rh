export interface DialogProps {
  open?: boolean;
  /** Short title; blue dot appended ("Exportar CSV."). */
  title: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons, right-aligned: secondary "Voltar/Cancelar" then the confirm action. */
  actions?: React.ReactNode;
  onClose?: () => void;
  /** Bottom sheet for mobile. */
  sheet?: boolean;
  /** "absolute" inside a device frame. @default "fixed" */
  position?: 'fixed' | 'absolute';
  width?: number;
}
export declare function Dialog(props: DialogProps): JSX.Element | null;
