export interface NavItem { key: string; label: string; /** Lucide icon name */ icon?: string; }
export interface NavPillProps {
  items: NavItem[];
  active?: string;
  onChange?: (key: string) => void;
  size?: 'sm' | 'md';
  style?: React.CSSProperties;
}
export declare function NavPill(props: NavPillProps): JSX.Element;
