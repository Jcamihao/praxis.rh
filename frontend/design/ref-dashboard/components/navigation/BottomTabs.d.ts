export interface BottomTabsProps {
  /** Up to 4 items; a 5th module goes into "Mais" (icon "ellipsis"). */
  items: { key: string; label: string; icon: string }[];
  active?: string;
  onChange?: (key: string) => void;
  style?: React.CSSProperties;
}
export declare function BottomTabs(props: BottomTabsProps): JSX.Element;
