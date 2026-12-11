import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { diaCivil } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import type { CriarAsoDto } from './dto-aso';
import {
  RESULTADOS_ASO,
  TIPOS_ASO,
  cifrarEmissor,
  cifrarObservacao,
  cifrarResultado,
  decifrarEmissor,
  decifrarObservacao,
  decifrarResultado,
  type ResultadoAso,
  type TipoAso,
} from './campos-aso';
import { contemConteudoClinico } from './regras/conteudo-clinico';

type Tx = Prisma.TransactionClient;

export type AsoDto = {
  id: string;
  vinculoId: string;
  tipo: TipoAso;
  realizadaEm: string;
  resultado: ResultadoAso;
  emissor: string;
  observacao: string | null;
  arquivoId: string | null;
  corrigida: boolean;
  corrigindoId: string | null;
};

type LinhaAso = Prisma.AsoGetPayload<object>;

// ASO como objeto do DP (design fase 2, task 3): resultado/emissor/observacao cifrados no
// banco, correcao por append (a corrigida nunca e apagada nem regrava; a nova linha aponta
// corrigindoId e audita ALTEROU na original). Ilegivel na decifragem = erro, nunca dado chumbado.
@Injectable()
export class AsoService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
  ) {}

  async criar(tx: Tx, ator: Ator, dto: CriarAsoDto): Promise<AsoDto> {
    const { escritorioId } = ator;
    if (dto.observacao && contemConteudoClinico(dto.observacao)) {
      throw new BadRequestException('observacao com conteudo clinico');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: dto.vinculoId, escritorioId },
      select: { id: true, empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    if (dto.corrigindoId) {
      const original = await tx.aso.findFirst({
        where: { id: dto.corrigindoId, escritorioId },
        select: { id: true, vinculoId: true },
      });
      if (!original || original.vinculoId !== dto.vinculoId) {
        throw new NotFoundException('aso nao encontrado');
      }
    }
    const id = randomUUID();
    await tx.aso.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: vinculo.empresaClienteId,
        vinculoId: vinculo.id,
        tipo: dto.tipo,
        realizadaEm: new Date(`${dto.realizadaEm}T00:00:00Z`),
        resultadoCifrada: cifrarResultado(
          this.criptografia,
          escritorioId,
          id,
          dto.resultado,
        ),
        emissorCifrada: cifrarEmissor(
          this.criptografia,
          escritorioId,
          id,
          dto.emissor,
        ),
        observacaoCifrada:
          dto.observacao !== undefined && dto.observacao.length > 0
            ? cifrarObservacao(
                this.criptografia,
                escritorioId,
                id,
                dto.observacao,
              )
            : null,
        corrigindoId: dto.corrigindoId ?? null,
        criadoPorId: ator.usuarioId,
      },
    });
    await this.auditoria.registrar(tx, ator, 'CRIOU', 'Aso', id);
    if (dto.corrigindoId) {
      await this.auditoria.registrar(
        tx,
        ator,
        'ALTEROU',
        'Aso',
        dto.corrigindoId,
      );
    }
    const linha = await tx.aso.findUniqueOrThrow({ where: { id } });
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return this.paraResposta(tx, escritorioId, linha);
  }

  async obter(tx: Tx, ator: Ator, id: string): Promise<AsoDto> {
    const linha = await tx.aso.findFirst({
      where: { id, escritorioId: ator.escritorioId },
    });
    if (!linha) throw new NotFoundException('aso nao encontrado');
    await this.auditoria.registrar(tx, ator, 'LEU', 'Aso');
    return this.paraResposta(tx, ator.escritorioId, linha);
  }

  private async paraResposta(
    tx: Tx,
    escritorioId: string,
    linha: LinhaAso,
  ): Promise<AsoDto> {
    const tipo = linha.tipo as TipoAso;
    if (!TIPOS_ASO.includes(tipo)) {
      throw new Error('tipo fora da lista');
    }
    const resultado = decifrarResultado(
      this.criptografia,
      escritorioId,
      linha.id,
      linha.resultadoCifrada,
    ) as ResultadoAso;
    if (!RESULTADOS_ASO.includes(resultado)) {
      throw new Error('resultado fora da lista');
    }
    const emissor = decifrarEmissor(
      this.criptografia,
      escritorioId,
      linha.id,
      linha.emissorCifrada,
    );
    const observacao = linha.observacaoCifrada
      ? decifrarObservacao(
          this.criptografia,
          escritorioId,
          linha.id,
          linha.observacaoCifrada,
        )
      : null;
    const corrigida = await tx.aso.count({
      where: { escritorioId, corrigindoId: linha.id },
    });
    return {
      id: linha.id,
      vinculoId: linha.vinculoId,
      tipo,
      realizadaEm: diaCivil(linha.realizadaEm),
      resultado,
      emissor,
      observacao,
      arquivoId: linha.arquivoId,
      corrigida: corrigida > 0,
      corrigindoId: linha.corrigindoId,
    };
  }
}
