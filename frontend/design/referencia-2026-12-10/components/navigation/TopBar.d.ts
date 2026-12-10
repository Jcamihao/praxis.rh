import { NavItem } from './NavPill';
/**
 * @startingPoint section="Navigation" subtitle="Black product header with nav pill, bell and user" viewport="1200x100"
 */
export interface TopBarProps {
  /** Product suffix for the lockup. @default "rh" */
  suffix?: string;
  items?: NavItem[];
  active?: string;
  onNavigate?: (key: string) => void;
  user?: { name: string; role: string; initials: string };
  /** Shows the sky dot on the bell. */
  notifications?: boolean;
  onBell?: () => void;
  onUser?: () => void;
  onLogo?: () => void;
  /** Mobile: logo + avatar only; navigation moves to BottomTabs. */
  compact?: boolean;
  /** Hero content rendered inside the same black band (use <Hero>). */
  children?: React.ReactNode;
}
export declare function TopBar(props: TopBarProps): JSX.Element;
