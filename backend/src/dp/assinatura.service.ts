import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { CriptografiaService } from '../criptografia/criptografia.service';
import {
  conteudoCanonico,
  hashDoConteudo,
  mensagemDoSelo,
  type CamposAssinaveis,
  type TipoAssinavel,
} from './regras/assinatura';
import { RELOGIO, type Relogio } from './relogio';

type Tx = Prisma.TransactionClient;

export type MotivoInvalida = 'CONTEUDO_ALTERADO' | 'SELO_INVALIDO';

export type AssinaturaDto = {
  id: string;
  tipo: TipoAssinavel;
  alvoId: string;
  hashConteudo: string;
  assinadoPorId: string;
  assinadoPorNome: string;
  assinadoEm: string;
  valida: boolean;
  motivo: MotivoInvalida | null;
};

export type SituacaoAssinatura = {
  hashAtual: string;
  assinatura: AssinaturaDto | null;
};

function motivoInvalida(
  seloConfere: boolean,
  conteudoIgual: boolean,
): MotivoInvalida | null {
  if (!seloConfere) return 'SELO_INVALIDO';
  return conteudoIgual ? null : 'CONTEUDO_ALTERADO';
}

const RECURSO_DO_TIPO = { ASO: 'Aso', PGR: 'PgrResumo' } as const;

// Assinatura eletronica simples (Lei 14.063/2020): grava quem, quando, o hash SHA-256 do
// conteudo e o selo HMAC. Imutavel; o conteudo assinado e decifrado pelo dono do alvo (ASO ou
// PGR) e chega aqui como campos. Nenhum campo clinico e gravado: so o hash e o selo.
@Injectable()
export class AssinaturaService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async assinar(
    tx: Tx,
    ator: Ator,
    tipo: TipoAssinavel,
    alvoId: string,
    campos: CamposAssinaveis,
    hashEsperado: string,
  ): Promise<AssinaturaDto> {
    const { escritorioId, usuarioId } = ator;
    const hashConteudo = hashDoConteudo(conteudoCanonico(tipo, alvoId, campos));
    if (hashConteudo !== hashEsperado) {
      throw new ConflictException('conteudo mudou desde a leitura');
    }
    const assinadoEm = this.relogio();
    const selo = this.criptografia.selar(
      escritorioId,
      mensagemDoSelo({
        escritorioId,
        tipo,
        alvoId,
        hashConteudo,
        assinadoPorId: usuarioId,
        assinadoEm: assinadoEm.toISOString(),
      }),
    );
    const id = randomUUID();
    const { count } = await tx.assinaturaDocumento.createMany({
      data: [
        {
          id,
          escritorioId,
          tipo,
          alvoId,
          hashConteudo,
          selo,
          assinadoPorId: usuarioId,
          assinadoEm,
        },
      ],
      skipDuplicates: true,
    });
    if (count === 0) throw new ConflictException('conteudo ja assinado');
    await this.auditoria.registrar(
      tx,
      ator,
      'ASSINOU',
      RECURSO_DO_TIPO[tipo],
      alvoId,
    );
    const linha = await tx.assinaturaDocumento.findUniqueOrThrow({
      where: { id },
    });
    return this.paraDto(tx, escritorioId, linha, hashConteudo);
  }

  // Hash do conteudo de agora (o que o usuario confirma ao assinar) e a assinatura que vale
  // para ele, se houver. assinatura null = nunca assinado.
  async situacao(
    tx: Tx,
    escritorioId: string,
    tipo: TipoAssinavel,
    alvoId: string,
    campos: CamposAssinaveis,
  ): Promise<SituacaoAssinatura> {
    const hashAtual = hashDoConteudo(conteudoCanonico(tipo, alvoId, campos));
    // Primeiro a assinatura do conteudo de agora (A, editado para B e de volta para A, volta a
    // valer); sem ela, a mais recente, que aparece como invalida.
    const linha =
      (await tx.assinaturaDocumento.findFirst({
        where: { escritorioId, tipo, alvoId, hashConteudo: hashAtual },
      })) ??
      (await tx.assinaturaDocumento.findFirst({
        where: { escritorioId, tipo, alvoId },
        orderBy: [{ assinadoEm: 'desc' }, { id: 'desc' }],
      }));
    if (!linha) return { hashAtual, assinatura: null };
    return {
      hashAtual,
      assinatura: await this.paraDto(tx, escritorioId, linha, hashAtual),
    };
  }

  private async paraDto(
    tx: Tx,
    escritorioId: string,
    linha: Prisma.AssinaturaDocumentoGetPayload<object>,
    hashAtual: string,
  ): Promise<AssinaturaDto> {
    const tipo = linha.tipo as TipoAssinavel;
    const seloConfere = this.criptografia.verificarSelo(
      escritorioId,
      mensagemDoSelo({
        escritorioId,
        tipo,
        alvoId: linha.alvoId,
        hashConteudo: linha.hashConteudo,
        assinadoPorId: linha.assinadoPorId,
        assinadoEm: linha.assinadoEm.toISOString(),
      }),
      linha.selo,
    );
    const conteudoIgual = linha.hashConteudo === hashAtual;
    const motivo = motivoInvalida(seloConfere, conteudoIgual);
    const usuario = await tx.usuario.findFirst({
      where: { id: linha.assinadoPorId, escritorioId },
      select: { nome: true },
    });
    return {
      id: linha.id,
      tipo,
      alvoId: linha.alvoId,
      hashConteudo: linha.hashConteudo,
      assinadoPorId: linha.assinadoPorId,
      assinadoPorNome: usuario?.nome ?? '',
      assinadoEm: linha.assinadoEm.toISOString(),
      valida: motivo === null,
      motivo,
    };
  }
}
