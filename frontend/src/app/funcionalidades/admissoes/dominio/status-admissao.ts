/** Estados da admissão (CONTRATO-R1 §2.1 + EXPORTADA do R2) com rótulos de TELAS. */
export type StatusAdmissao =
  | 'AGUARDANDO_CANDIDATO'
  | 'EM_CONFERENCIA'
  | 'COMPLETA'
  | 'EXPORTADA'
  | 'CANCELADA';

export const STATUS_OPCOES: ReadonlyArray<{
  valor: StatusAdmissao;
  rotulo: string;
}> = [
  { valor: 'AGUARDANDO_CANDIDATO', rotulo: 'Aguardando candidato' },
  { valor: 'EM_CONFERENCIA', rotulo: 'Em conferência' },
  { valor: 'COMPLETA', rotulo: 'Completa' },
  { valor: 'EXPORTADA', rotulo: 'Exportada' },
  { valor: 'CANCELADA', rotulo: 'Cancelada' },
];

export function rotuloStatus(status: StatusAdmissao): string {
  return (
    STATUS_OPCOES.find((opcao) => opcao.valor === status)?.rotulo ?? status
  );
}

/** Estados nos quais a admissão ainda vive (indicador de "abertas" da lista). */
export function estaAberta(status: StatusAdmissao): boolean {
  return status === 'AGUARDANDO_CANDIDATO' || status === 'EM_CONFERENCIA';
}

/** Opções do filtro por estado, lidas pelo componente da lista. */
export function opcoesStatus(): ReadonlyArray<{
  valor: StatusAdmissao;
  rotulo: string;
}> {
  return STATUS_OPCOES;
}
