export interface TagProps {
  /** Text always present; the color only reinforces it. */
  children: React.ReactNode;
  /** blue = concluído/ok · yellow = pendente · pink = alerta/erro · periwinkle = grupo · gray = neutro. @default "blue" */
  tone?: 'blue' | 'yellow' | 'pink' | 'periwinkle' | 'gray';
  /** Dashed outline pill for "não existe ainda" (ex.: "Sem consentimento"). */
  dashed?: boolean;
  style?: React.CSSProperties;
}
export declare function Tag(props: TagProps): JSX.Element;
