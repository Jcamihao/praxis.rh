export interface MenuProps {
  header?: { title: string; subtitle?: string };
  items: { label: string; icon?: string; onClick?: () => void; separator?: boolean }[];
  style?: React.CSSProperties;
}
export declare function Menu(props: MenuProps): JSX.Element;
