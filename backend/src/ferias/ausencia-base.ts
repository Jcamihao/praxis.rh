import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import type { AuditoriaService } from '../auditoria/auditoria.service';
import type { CriptografiaService } from '../criptografia/criptografia.service';
import {
  AusenciaDto,
  LinhaAusencia,
  ausenciaParaDto,
  PedidoDto,
  pedidoParaDto,
  SELECAO_AUSENCIA,
} from './ausencia-dto';
import { aadDaEspecie, aadDaObservacao, aadDoMotivoRecusa } from './campos';
import { SITUACOES_QUE_OCUPAM, TipoAusencia, VinculoDatas } from './regras';

// Peca comum do modulo FERIAS: travas, leitura de ausencias e cifra. Usada por AusenciasService e pela aceitacao de pedidos.
export type Tx = Prisma.TransactionClient;
export type Ator = { escritorioId: string; usuarioId: string };

// Trava o vinculo (SELECT ... FOR UPDATE): duas ausencias do mesmo vinculo rodam em serie.
// Sem isso, duas transacoes veem a agenda livre e as duas gravam periodos que se cruzam.
// Vinculo de outro escritorio = 404 generico (a RLS ja esconde a linha).
export async function travarVinculo(
  tx: Tx,
  escritorioId: string,
  vinculoId: string,
): Promise<VinculoDatas> {
  const [linha] = await tx.$queryRaw<
    { dataAdmissao: Date; dataDesligamento: Date | null }[]
  >`SELECT "dataAdmissao", "dataDesligamento" FROM "Vinculo"
    WHERE "id" = ${vinculoId} AND "escritorioId" = ${escritorioId} FOR UPDATE`;
  if (!linha) throw new NotFoundException('nao encontrado');
  return {
    dataAdmissao: diaCivil(linha.dataAdmissao),
    dataDesligamento: linha.dataDesligamento
      ? diaCivil(linha.dataDesligamento)
      : null,
  };
}

// Ausencias que OCUPAM o vinculo (PREVISTA e REGISTRADA): a base da sobreposicao e do fracionamento.
// Pedido pendente ou recusado nao entra.
export async function ausenciasQueOcupam(
  tx: Tx,
  escritorioId: string,
  vinculoId: string,
) {
  const linhas = await tx.ausencia.findMany({
    where: {
      escritorioId,
      vinculoId,
      situacao: { in: SITUACOES_QUE_OCUPAM },
    },
    select: { id: true, tipo: true, inicio: true, fim: true },
  });
  return linhas.map((l) => ({
    id: l.id,
    tipo: l.tipo as TipoAusencia,
    inicio: diaCivil(l.inicio),
    fim: diaCivil(l.fim),
  }));
}

export async function exigirAusencia(
  tx: Tx,
  escritorioId: string,
  id: string,
): Promise<LinhaAusencia> {
  const linha = await tx.ausencia.findFirst({
    where: { id, escritorioId },
    select: SELECAO_AUSENCIA,
  });
  if (!linha) throw new NotFoundException('nao encontrado');
  return linha;
}

// Leitura de texto de saude (observacao, motivo ou especie) deixa rastro: uma linha LEU por resposta que trouxe algum.
export async function auditarLeituraDeTexto(
  auditoria: AuditoriaService,
  tx: Tx,
  ator: Ator,
  itens: {
    observacao: string | null;
    motivoRecusa?: string | null;
    especie?: string | null;
  }[],
): Promise<void> {
  if (
    itens.some((i) => i.observacao !== null || !!i.motivoRecusa || !!i.especie)
  ) {
    await auditoria.registrar(tx, ator, 'LEU', 'Ausencia');
  }
}

// Cifra e decifra com o AAD canonico de cada coluna (valor copiado para outra linha nao decifra).
export function decifrarObservacao(
  cripto: CriptografiaService,
  escritorioId: string,
  linha: LinhaAusencia,
): string | null {
  if (linha.observacao === null) return null;
  return cripto.decifrar(
    escritorioId,
    linha.observacao,
    aadDaObservacao(linha.id, escritorioId),
  );
}

export function decifrarEspecie(
  cripto: CriptografiaService,
  escritorioId: string,
  linha: LinhaAusencia,
): string | null {
  if (linha.especie === null) return null;
  return cripto.decifrar(
    escritorioId,
    linha.especie,
    aadDaEspecie(linha.id, escritorioId),
  );
}

export function cifrarEspecie(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaEspecie(id, escritorioId));
}

export function cifrarObservacao(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaObservacao(id, escritorioId));
}

export function cifrarMotivoRecusa(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(
    escritorioId,
    texto,
    aadDoMotivoRecusa(id, escritorioId),
  );
}

export function paraDtoAusencia(
  cripto: CriptografiaService,
  escritorioId: string,
  linha: LinhaAusencia,
): AusenciaDto {
  return ausenciaParaDto(
    linha,
    decifrarObservacao(cripto, escritorioId, linha),
    decifrarEspecie(cripto, escritorioId, linha),
  );
}

export function paraDtoPedido(
  cripto: CriptografiaService,
  escritorioId: string,
  linha: LinhaAusencia,
): PedidoDto {
  const motivo =
    linha.motivoRecusa === null
      ? null
      : cripto.decifrar(
          escritorioId,
          linha.motivoRecusa,
          aadDoMotivoRecusa(linha.id, escritorioId),
        );
  return pedidoParaDto(
    linha,
    decifrarObservacao(cripto, escritorioId, linha),
    motivo,
    decifrarEspecie(cripto, escritorioId, linha),
  );
}

// Ausencia de ferias coletivas so muda pela campanha: a rota individual responde 409 com texto fixo.
export function exigirNaoColetiva(linha: { origem: string }): void {
  if (linha.origem === 'COLETIVA') {
    throw new ConflictException(
      'Ausência de férias coletivas: altere pela campanha.',
    );
  }
}

// Pedido ja decidido de forma oposta ou cancelado nao recebe a acao (409). Ausencia lancada direto nao e pedido.
export function exigirPedido(linha: LinhaAusencia): void {
  if (linha.origem !== 'PEDIDO') {
    throw new ConflictException('ausencia nao e pedido');
  }
}
