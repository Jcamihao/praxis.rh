import type { Prisma } from '@prisma/client';
import {
  dadosPreenchidos,
  type PessoasService,
} from '../pessoas/pessoas.service';
import {
  calcularStatus,
  type StatusAdmissao,
  type StatusDocumento,
} from './estado-admissao';

type Tx = Prisma.TransactionClient;

export type AdmissaoEmJogo = {
  escritorioId: string;
  admissaoId: string;
  pessoaId: string;
  status: StatusAdmissao;
};

// Recalcula o estado a partir de dados e documentos e grava so se mudou. Quem chama ja travou a
// admissao (travarAdmissao) na mesma transacao: painel e rota publica usam este mesmo caminho.
export async function recalcularEstado(
  tx: Tx,
  pessoas: Pick<PessoasService, 'ler'>,
  admissao: AdmissaoEmJogo,
  agora: Date = new Date(),
): Promise<StatusAdmissao> {
  const { escritorioId, admissaoId, pessoaId, status: atual } = admissao;
  const pessoa = await pessoas.ler(tx, escritorioId, pessoaId);
  const documentos = await tx.documentoEnviado.findMany({
    where: { admissaoId, escritorioId },
    select: { obrigatorio: true, status: true },
  });
  const status = calcularStatus({
    atual,
    dadosPreenchidos: dadosPreenchidos(pessoa),
    documentos: documentos.map((d) => ({
      obrigatorio: d.obrigatorio,
      status: d.status as StatusDocumento,
    })),
  });
  if (status !== atual) {
    await tx.admissao.updateMany({
      where: { id: admissaoId, escritorioId, status: { not: 'COMPLETA' } },
      data: dadosDaMudanca(status, agora),
    });
  }
  return status;
}

// Ao completar, a data entra na mesma gravacao do status. Estado final nao volta aqui (calcularStatus).
export function dadosDaMudanca(
  status: StatusAdmissao,
  agora: Date,
): { status: StatusAdmissao; completaEm?: Date } {
  return status === 'COMPLETA' ? { status, completaEm: agora } : { status };
}
