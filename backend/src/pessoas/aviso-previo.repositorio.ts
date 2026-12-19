import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import {
  type DadosAvisoPrevio,
  type ReducaoAvisoPrevio,
  type TipoAvisoPrevio,
} from './aviso-previo-regras';
import { diaComoData } from './regras';

type Tx = Prisma.TransactionClient;

export type AvisoPrevioDto = {
  id: string;
  vinculoId: string;
  tipo: TipoAvisoPrevio;
  inicio: string;
  fim: string;
  reducao: ReducaoAvisoPrevio;
  criadoPorId: string;
  criadoEm: string;
};

const SELECAO = {
  id: true,
  vinculoId: true,
  tipo: true,
  inicio: true,
  fim: true,
  reducao: true,
  criadoPorId: true,
  criadoEm: true,
} as const;

type Linha = Prisma.AvisoPrevioGetPayload<{ select: typeof SELECAO }>;

function paraDto(l: Linha): AvisoPrevioDto {
  return {
    id: l.id,
    vinculoId: l.vinculoId,
    tipo: l.tipo as TipoAvisoPrevio,
    inicio: diaCivil(l.inicio),
    fim: diaCivil(l.fim),
    reducao: l.reducao as ReducaoAvisoPrevio,
    criadoPorId: l.criadoPorId,
    criadoEm: l.criadoEm.toISOString(),
  };
}

// Unico lugar que grava e le AvisoPrevio. Roda dentro da transacao do chamador.
@Injectable()
export class AvisoPrevioRepositorio {
  // Um aviso por vinculo: trocar e apagar e inserir. `substituiu` diz se havia um antes.
  async substituir(
    tx: Tx,
    dados: {
      escritorioId: string;
      vinculoId: string;
      criadoPorId: string;
      aviso: DadosAvisoPrevio;
    },
  ): Promise<{ aviso: AvisoPrevioDto; substituiu: boolean }> {
    const { escritorioId, vinculoId, aviso } = dados;
    const { count } = await tx.avisoPrevio.deleteMany({
      where: { escritorioId, vinculoId },
    });
    const gravado = await tx.avisoPrevio.create({
      data: {
        escritorioId,
        vinculoId,
        tipo: aviso.tipo,
        inicio: diaComoData(aviso.inicio),
        fim: diaComoData(aviso.fim),
        reducao: aviso.reducao,
        criadoPorId: dados.criadoPorId,
      },
      select: SELECAO,
    });
    return { aviso: paraDto(gravado), substituiu: count > 0 };
  }

  async remover(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<boolean> {
    const { count } = await tx.avisoPrevio.deleteMany({
      where: { escritorioId, vinculoId },
    });
    return count > 0;
  }

  // Avisos que começam ate o fim do periodo, por vinculo (um aviso por vinculo). Sem filtro de fim:
  // o banco de horas e calculado desde a admissao, e um aviso ja encerrado ainda reduz dias antigos.
  async doVinculosAtePeriodo(
    tx: Tx,
    escritorioId: string,
    vinculoIds: string[],
    periodo: { ate: string },
  ): Promise<Map<string, AvisoPrevioDto>> {
    const linhas = await tx.avisoPrevio.findMany({
      where: {
        escritorioId,
        vinculoId: { in: vinculoIds },
        inicio: { lte: diaComoData(periodo.ate) },
      },
      select: SELECAO,
    });
    return new Map(linhas.map((l) => [l.vinculoId, paraDto(l)]));
  }

  async doVinculo(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
  ): Promise<AvisoPrevioDto | null> {
    const linha = await tx.avisoPrevio.findFirst({
      where: { escritorioId, vinculoId },
      select: SELECAO,
    });
    return linha === null ? null : paraDto(linha);
  }
}
