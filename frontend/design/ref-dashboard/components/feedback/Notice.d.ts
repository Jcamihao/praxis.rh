export interface NoticeProps {
  /** info = white · ok = pastel blue (sucesso) · error = pastel pink (falha de carga, erro) · serious = black + sky icon (dado sensível, ação sem volta). @default "info" */
  tone?: 'info' | 'ok' | 'error' | 'serious';
  /** Lucide icon override (e.g. "lock", "clock", "triangle-alert"). */
  icon?: string;
  title?: React.ReactNode;
  children: React.ReactNode;
  /** Optional trailing button. */
  action?: React.ReactNode;
  style?: React.CSSProperties;
}
export declare function Notice(props: NoticeProps): JSX.Element;
