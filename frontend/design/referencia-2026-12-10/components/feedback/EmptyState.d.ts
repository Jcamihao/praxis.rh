export interface EmptyStateProps {
  /** One sentence ending in a period ("Nenhuma admissão ainda. Crie a primeira."). */
  title: React.ReactNode;
  children?: React.ReactNode;
  /** Usually a Button: primary for empty, secondary "Tentar de novo" for errors. */
  action?: React.ReactNode;
  /** error adds an alert icon and role="alert". @default "empty" */
  tone?: 'empty' | 'error';
  style?: React.CSSProperties;
}
export declare function EmptyState(props: EmptyStateProps): JSX.Element;
