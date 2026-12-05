export interface DetailGridProps {
  items: { label: string; value?: React.ReactNode; /** span all columns */ full?: boolean }[];
  /** Min column width in px. @default 160 */
  min?: number;
  /** Placeholder for empty values. @default "Ainda não preenchido" */
  empty?: string;
  style?: React.CSSProperties;
}
export declare function DetailGrid(props: DetailGridProps): JSX.Element;
