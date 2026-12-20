import type {
  FormaPilulaDp,
  TomPilulaDp,
} from '../../../compartilhado/pilula-status/pilula-status';
import type { ProcessoDesligamento } from '../dominio/desligamento';

export type PilulaSituacao = {
  rotulo: string;
  tom: TomPilulaDp;
  forma: FormaPilulaDp;
};

/** Situação do processo na tela: concluído, pagamento vencido ou em andamento. */
export function pilulaDaSituacao(
  processo: ProcessoDesligamento,
): PilulaSituacao {
  if (processo.estado === 'CONCLUIDO') {
    return { rotulo: 'Concluído', tom: 'oliva', forma: 'cheio' };
  }
  if (processo.vencido) {
    return { rotulo: 'Pagamento vencido', tom: 'rosa', forma: 'quadrado' };
  }
  return { rotulo: 'Em andamento', tom: 'amarelo', forma: 'anel' };
}
