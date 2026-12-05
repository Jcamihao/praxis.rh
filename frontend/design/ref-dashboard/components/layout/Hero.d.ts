export interface HeroProps {
  /** Page title without final period (dot is added). */
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Back-link label, e.g. "Admissões". */
  back?: string;
  onBack?: () => void;
  /** Right-aligned buttons (SearchField + primary Button). */
  actions?: React.ReactNode;
  /** Bottom row: <StatRow> and/or <FilterTabs>. */
  children?: React.ReactNode;
  compact?: boolean;
}
export declare function Hero(props: HeroProps): JSX.Element;
