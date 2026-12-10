import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { diaCivil } from '../comum/datas';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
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

export type ExcecaoLida = ExcecaoGravada & {
  dataDesligamento: string;
  motivo: string;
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

// Estabilidade do vinculo: janelas calculadas das licencas de maternidade e excecoes de desligamento.
// Motivo cifrado com AAD do proprio id; quem le a lista recebe o texto decifrado.
@Injectable()
export class EstabilidadeRepositorio {
  constructor(private readonly criptografia: CriptografiaService) {}

  async janelas(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<JanelaEstabilidade[]> {
    const linhas = await tx.ausencia.findMany({
      where: { escritorioId, vinculoId, tipo: 'LICENCA' },
      select: {
        tipo: true,
        especie: true,
        situacao: true,
        inicio: true,
        fim: true,
      },
    });
    return janelasDoVinculo(
      linhas.map((l) => ({
        tipo: l.tipo,
        especie: l.especie,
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
    return linhas.map((l) => ({
      id: l.id,
      tipo: l.tipo,
      motivo: this.criptografia.decifrar(
        escritorioId,
        l.motivo,
        aadDe('DesligamentoExcecao', 'motivo', l.id, escritorioId),
      ),
      dataDesligamento: diaCivil(l.dataDesligamento),
      janelaFim: diaCivil(l.janelaFim),
      criadoPorId: l.criadoPorId,
      criadoEm: l.criadoEm.toISOString(),
    }));
  }
}
