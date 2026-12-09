import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import { valorNaData, type AlteracaoVigente } from '../comum/vigencia';
import { LIMITE_VINCULOS, vinculosAtivosEm } from '../ponto/ponto-leitura';
import type { CampoAlterado } from './vinculo-alteracao-regras';
import {
  alteracaoParaDto,
  SELECAO_ALTERACAO,
  type AlteracaoDto,
} from './vinculo-dto';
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

export type VinculoNaData = {
  data: string;
  cargo: string | null;
  area: string | null;
  gestorVinculoId: string | null;
};

type AtualDoVinculo = {
  cargo: string;
  area: string | null;
  gestorVinculoId: string | null;
  dataAdmissao: string;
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

  // Historico de alteracoes do vinculo (cargo, area, gestor), em ordem de vigencia. 404 se nao e do escritorio.
  async historicoDoVinculo(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<AlteracaoDto[]> {
    await this.atualDoVinculo(tx, escritorioId, vinculoId);
    const linhas = await tx.vinculoAlteracao.findMany({
      where: { escritorioId, vinculoId },
      orderBy: [{ vigenteDesde: 'asc' }, { criadoEm: 'asc' }, { id: 'asc' }],
      select: SELECAO_ALTERACAO,
    });
    return linhas.map(alteracaoParaDto);
  }

  // Cargo, area e gestor como estavam na data (AAAA-MM-DD). Antes da admissao = 400.
  async valoresNaData(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    data: string,
  ): Promise<VinculoNaData> {
    const atual = await this.atualDoVinculo(tx, escritorioId, vinculoId);
    if (data < atual.dataAdmissao) {
      throw new BadRequestException('data anterior a admissao');
    }
    const linhas = await tx.vinculoAlteracao.findMany({
      where: { escritorioId, vinculoId },
      select: SELECAO_ALTERACAO,
    });
    const doCampo = (campo: CampoAlterado): AlteracaoVigente<string | null>[] =>
      linhas
        .filter((l) => l.campo === campo)
        .map((l) => ({
          vigenteDesde: alteracaoParaDto(l).vigenteDesde,
          valorAnterior: l.valorAnterior,
          valorNovo: l.valorNovo,
          criadoEm: l.criadoEm,
        }));
    return {
      data,
      cargo: valorNaData<string | null>(atual.cargo, doCampo('CARGO'), data),
      area: valorNaData(atual.area, doCampo('AREA'), data),
      gestorVinculoId: valorNaData(
        atual.gestorVinculoId,
        doCampo('GESTOR'),
        data,
      ),
    };
  }

  private async atualDoVinculo(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<AtualDoVinculo> {
    const achado = await tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId },
      select: {
        cargo: true,
        area: true,
        gestorVinculoId: true,
        dataAdmissao: true,
      },
    });
    if (!achado) throw new NotFoundException('nao encontrado');
    return { ...achado, dataAdmissao: diaCivil(achado.dataAdmissao) };
  }
}
