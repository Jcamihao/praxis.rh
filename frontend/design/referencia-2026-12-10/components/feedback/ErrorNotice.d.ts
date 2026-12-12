export interface ErrorNoticeProps {
  /** Message ending in a period. Says what to do; never repeats the typed value. */
  children: React.ReactNode;
  /** Optional button, usually <Button variant="secondary">Tentar de novo</Button>. */
  action?: React.ReactNode;
  /** md = inline form/dialog error; lg = full error state of a screen (big Display sentence). @default "md" */
  size?: 'md' | 'lg';
  style?: React.CSSProperties;
}
export declare function ErrorNotice(props: ErrorNoticeProps): JSX.Element;
