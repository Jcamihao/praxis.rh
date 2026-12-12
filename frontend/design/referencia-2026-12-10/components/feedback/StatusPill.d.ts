export type StatusShape = 'outline' | 'dashed' | 'accent' | 'filled' | 'ring' | 'square' | 'hollowSq' | 'dash' | 'muted';
export type StatusPreset =
  | 'aguardando' | 'conferencia' | 'completa' | 'exportada' | 'cancelada'
  | 'falta' | 'conferir' | 'aprovado' | 'ilegivel' | 'enviado'
  | 'presente' | 'atrasado' | 'ausente' | 'ferias'
  | 'lembreteEnviado' | 'entregue' | 'falhou' | 'naoEnviado';
export interface StatusPillProps {
  /** Preset key; sets label + dot shape. */
  status?: StatusPreset;
  /** Override the label text. */
  label?: string;
  /** Override the dot shape. */
  shape?: StatusShape;
  /** pill = chip with background; plain = dot + text for table cells. @default "pill" */
  variant?: 'pill' | 'plain';
  /** Surface behind the pill: "card" (white → chip is #F4F4F2) or "page" (#F4F4F2 → chip is white). @default "card" */
  surface?: 'card' | 'page';
  size?: 'sm' | 'md';
  style?: React.CSSProperties;
}
export declare function StatusPill(props: StatusPillProps): JSX.Element;
export declare function StatusDot(props: { shape?: StatusShape; style?: React.CSSProperties }): JSX.Element;
export declare const STATUS_PRESETS: Record<StatusPreset, [string, StatusShape]>;
