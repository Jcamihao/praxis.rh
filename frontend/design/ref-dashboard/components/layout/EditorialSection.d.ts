/**
 * @startingPoint section="Layout" subtitle="Numbered editorial section (01 · Title. · content)" viewport="1000x320"
 */
export interface EditorialSectionProps {
  /** "01", "02"… */
  num?: string;
  /** Short title; the blue dot is added. */
  title: React.ReactNode;
  /** One-line explanation under the title. */
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  /** Omit the bottom divider. */
  last?: boolean;
  style?: React.CSSProperties;
}
export declare function EditorialSection(props: EditorialSectionProps): JSX.Element;
