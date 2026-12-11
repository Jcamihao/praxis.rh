export interface FilterTabsProps {
  items: { key: string; label: string; count?: number }[];
  active?: string;
  onChange?: (key: string) => void;
  /** aria-label of the tablist. @default "Filtrar" */
  label?: string;
  style?: React.CSSProperties;
}
export declare function FilterTabs(props: FilterTabsProps): JSX.Element;
