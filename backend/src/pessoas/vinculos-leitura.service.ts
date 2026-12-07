import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import { LIMITE_VINCULOS, vinculosAtivosEm } from '../ponto/ponto-leitura';
import { PessoasService } from './pessoas.service';

type Tx = Prisma.TransactionClient;

export type VinculoAtivo = {
  id: string;
  pessoaId: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  area: string | null;
  gestorVinculoId: string | null;
};

// Leitura de vinculos para o painel e o inicio. Nomes so depois do teto (nunca decifra acima de LIMITE_VINCULOS).
@Injectable()
export class VinculosLeituraService {
  constructor(private readonly pessoas: PessoasService) {}

  // Vinculos ativos hoje (mesma regra do Ponto). Acima do teto = 422, antes de qualquer decifra.
  async ativos(
    tx: Tx,
    escritorioId: string,
    hoje: string,
    empresaClienteId?: string,
  ): Promise<VinculoAtivo[]> {
    const brutos = await tx.vinculo.findMany({
      where: { ...vinculosAtivosEm(hoje, empresaClienteId), escritorioId },
      orderBy: [{ dataAdmissao: 'asc' }, { id: 'asc' }],
      take: LIMITE_VINCULOS + 1,
      select: {
        id: true,
        pessoaId: true,
        empresaClienteId: true,
        cargo: true,
        dataAdmissao: true,
        area: true,
        gestorVinculoId: true,
      },
    });
    if (brutos.length > LIMITE_VINCULOS) {
      throw new UnprocessableEntityException(
        'muitos vinculos: filtre por empresa',
      );
    }
    return brutos.map((v) => ({
      ...v,
      dataAdmissao: diaCivil(v.dataAdmissao),
    }));
  }

  // Nome de quem tem cada vinculo, em lote: 1 consulta de vinculos e 1 de pessoas (lerNomes).
  async nomesDeVinculos(
    tx: Tx,
    escritorioId: string,
    vinculoIds: string[],
  ): Promise<Map<string, { pessoaId: string; nome: string }>> {
    const ids = [...new Set(vinculoIds)];
    if (ids.length === 0) return new Map();
    const linhas = await tx.vinculo.findMany({
      where: { escritorioId, id: { in: ids } },
      select: { id: true, pessoaId: true },
    });
    const nomes = await this.pessoas.lerNomes(tx, escritorioId, [
      ...new Set(linhas.map((l) => l.pessoaId)),
    ]);
    return new Map(
      linhas.map((l) => [
        l.id,
        { pessoaId: l.pessoaId, nome: nomes.get(l.pessoaId) ?? '' },
      ]),
    );
  }
}
