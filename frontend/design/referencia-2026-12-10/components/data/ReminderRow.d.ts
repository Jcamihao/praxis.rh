export interface ReminderRowProps {
  /** Up to 120 characters. */
  title: string;
  /** "Atrasado há 2 dias" · "Hoje" · "Ter, 08/12". */
  dateLabel: string;
  /** late = yellow tag · today = blue pastel tag · next/done = plain text. @default "next" */
  tone?: 'late' | 'today' | 'next' | 'done';
  /** Candidate name of the linked admission, if any. */
  admission?: string;
  createdBy?: string;
  done?: boolean;
  onToggle?: () => void;
  onEdit?: () => void;
  /** Parent decides: confirm dialog, or serious notice when an analyst tries to delete someone else's reminder. */
  onDelete?: () => void;
  onOpenAdmission?: () => void;
  /** No top divider. */
  first?: boolean;
  style?: React.CSSProperties;
}
export declare function ReminderRow(props: ReminderRowProps): JSX.Element;
