import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { diaCivil } from '../comum/datas';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { aadDaEspecie } from '../ferias/campos';
import { SITUACOES_QUE_OCUPAM } from '../ferias/regras';
import {
  janelasDoVinculo,
  type JanelaEstabilidade,
} from './estabilidade-maternidade';
import { diaComoData } from './regras';

type Tx = Prisma.TransactionClient;

export const TIPO_EXCECAO_ESTABILIDADE = 'ESTABILIDADE_MATERNIDADE';

// Pedido de bypass ja validado pela regra: so grava se o desligamento passou pela estabilidade.
export type PedidoExcecao = {
  dataDesligamento: string;
  janelaFim: string;
  motivo: string;
};

export type ExcecaoGravada = { id: string; tipo: string; janelaFim: string };

// motivo null + ilegivel true: linha cujo texto nao decifra (o resto da lista segue).
export type ExcecaoLida = ExcecaoGravada & {
  dataDesligamento: string;
  motivo: string | null;
  ilegivel: boolean;
  criadoPorId: string;
  criadoEm: string;
};

const SELECAO_EXCECAO = {
  id: true,
  tipo: true,
  motivo: true,
  dataDesligamento: true,
  janelaFim: true,
  criadoPorId: true,
  criadoEm: true,
} as const;

const ORDEM_EXCECAO = [{ criadoEm: 'asc' }, { id: 'asc' }] as const;

// Estabilidade do vinculo: janelas das licencas de maternidade e excecoes de desligamento.
// Especie da licenca e CIFRADA (AAD da propria linha): filtra-se no banco por tipo e situacao e
// decifra-se no app. Falha de decifragem na regra = erro (fail-closed): nunca vira "sem janela".
@Injectable()
export class EstabilidadeRepositorio {
  private readonly log = new Logger(EstabilidadeRepositorio.name);

  constructor(private readonly criptografia: CriptografiaService) {}

  async janelas(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<JanelaEstabilidade[]> {
    const linhas = await tx.ausencia.findMany({
      where: {
        escritorioId,
        vinculoId,
        tipo: 'LICENCA',
        situacao: { in: [...SITUACOES_QUE_OCUPAM] },
        especie: { not: null },
      },
      select: {
        id: true,
        especie: true,
        situacao: true,
        inicio: true,
        fim: true,
      },
    });
    return janelasDoVinculo(
      linhas.map((l) => ({
        tipo: 'LICENCA',
        especie: this.especieDe(escritorioId, l.id, l.especie ?? ''),
        situacao: l.situacao,
        inicio: diaCivil(l.inicio),
        fim: diaCivil(l.fim),
      })),
    );
  }

  async gravarExcecao(
    tx: Tx,
    dados: PedidoExcecao & {
      escritorioId: string;
      vinculoId: string;
      criadoPorId: string;
    },
  ): Promise<ExcecaoGravada> {
    const { escritorioId } = dados;
    const id = randomUUID();
    const motivoCifrado = this.criptografia.cifrar(
      escritorioId,
      dados.motivo,
      aadDe('DesligamentoExcecao', 'motivo', id, escritorioId),
    );
    await tx.desligamentoExcecao.create({
      data: {
        id,
        escritorioId,
        vinculoId: dados.vinculoId,
        tipo: TIPO_EXCECAO_ESTABILIDADE,
        motivo: motivoCifrado,
        dataDesligamento: diaComoData(dados.dataDesligamento),
        janelaFim: diaComoData(dados.janelaFim),
        criadoPorId: dados.criadoPorId,
      },
    });
    return { id, tipo: TIPO_EXCECAO_ESTABILIDADE, janelaFim: dados.janelaFim };
  }

  // Linha ilegivel nao derruba a lista: motivo null, ilegivel true e um aviso sem dado pessoal.
  async listarExcecoes(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<ExcecaoLida[]> {
    const linhas = await tx.desligamentoExcecao.findMany({
      where: { escritorioId, vinculoId },
      orderBy: [...ORDEM_EXCECAO],
      select: SELECAO_EXCECAO,
    });
    return linhas.map((l) => {
      const motivo = this.motivoLegivel(escritorioId, l.id, l.motivo);
      return {
        id: l.id,
        tipo: l.tipo,
        motivo: motivo.texto,
        ilegivel: motivo.ilegivel,
        dataDesligamento: diaCivil(l.dataDesligamento),
        janelaFim: diaCivil(l.janelaFim),
        criadoPorId: l.criadoPorId,
        criadoEm: l.criadoEm.toISOString(),
      };
    });
  }

  private especieDe(escritorioId: string, id: string, cifrada: string): string {
    return this.criptografia.decifrar(
      escritorioId,
      cifrada,
      aadDaEspecie(id, escritorioId),
    );
  }

  private motivoLegivel(
    escritorioId: string,
    id: string,
    cifrado: string,
  ): { texto: string | null; ilegivel: boolean } {
    try {
      return {
        texto: this.criptografia.decifrar(
          escritorioId,
          cifrado,
          aadDe('DesligamentoExcecao', 'motivo', id, escritorioId),
        ),
        ilegivel: false,
      };
    } catch {
      this.log.warn(
        JSON.stringify({ evento: 'excecao_motivo_ilegivel', excecaoId: id }),
      );
      return { texto: null, ilegivel: true };
    }
  }
}
