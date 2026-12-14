import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { hojeEmSaoPaulo } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import {
  TIPOS_CAT,
  cifrarNatureza,
  decifrarNatureza,
  type TipoCat,
} from './campos-cat';
import type { CriarCatDto, ListarCatsDto } from './dto-cat';
import { RELOGIO, type Relogio } from './relogio';
import { contemConteudoClinico } from './regras/conteudo-clinico';
import { diasNaoUteisDoEscritorio } from './dias-nao-uteis';
import { prazoEnvioCat } from './regras/prazo-cat';

type Tx = Prisma.TransactionClient;

export type CatDto = {
  id: string;
  empresaClienteId: string;
  vinculoId: string;
  afastamentoId: string | null;
  ocorridoEm: string;
  tipo: TipoCat;
  natureza: string;
  prazoEnvio: string;
  enviadoEm: string | null;
};

type LinhaCat = Prisma.CatGetPayload<object>;

const LIMITE_CATS = 100;

// CAT (design fase 2, task 8): o prazo de envio e o 1º dia util seguinte ao da ocorrencia,
// derivado na resposta (nunca coluna apodrecida); enviar e carimbo one-shot (409 na segunda).
@Injectable()
export class CatService {
  private readonly logger = new Logger(CatService.name);

  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async criar(tx: Tx, ator: Ator, dto: CriarCatDto): Promise<CatDto> {
    const { escritorioId } = ator;
    if (contemConteudoClinico(dto.natureza)) {
      throw new BadRequestException('natureza com conteudo clinico');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: dto.vinculoId, escritorioId },
      select: { id: true, empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    if (dto.afastamentoId) {
      const afastamento = await tx.afastamento.findFirst({
        where: { id: dto.afastamentoId, escritorioId },
        select: { id: true },
      });
      if (!afastamento) {
        throw new NotFoundException('referencia nao encontrada');
      }
    }
    const id = randomUUID();
    const criado = await tx.cat.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: vinculo.empresaClienteId,
        vinculoId: vinculo.id,
        ocorridoEm: new Date(`${dto.ocorridoEm}:00Z`),
        tipo: dto.tipo,
        naturezaCifrada: cifrarNatureza(
          this.criptografia,
          escritorioId,
          id,
          dto.natureza,
        ),
        afastamentoId: dto.afastamentoId ?? null,
        criadoPorId: ator.usuarioId,
      },
    });
    await this.auditoria.registrar(tx, ator, 'CRIOU', 'Cat', id);
    await this.auditoria.registrar(tx, ator, 'LEU', 'Cat');
    return this.paraResposta(
      escritorioId,
      criado,
      await this.diasNaoUteis(tx, escritorioId, [criado]),
    );
  }

  async enviar(tx: Tx, ator: Ator, id: string): Promise<CatDto> {
    const { escritorioId } = ator;
    const linha = await tx.cat.findFirst({
      where: { id, escritorioId },
    });
    if (!linha) throw new NotFoundException('cat nao encontrada');
    if (linha.enviadoEm !== null) {
      throw new ConflictException('cat ja enviada');
    }
    const gravado = await tx.cat.update({
      where: { id },
      data: {
        enviadoEm: new Date(`${hojeEmSaoPaulo(this.relogio())}T00:00:00Z`),
      },
    });
    await this.auditoria.registrar(tx, ator, 'ALTEROU', 'Cat', id);
    await this.auditoria.registrar(tx, ator, 'LEU', 'Cat');
    return this.paraResposta(
      escritorioId,
      gravado,
      await this.diasNaoUteis(tx, escritorioId, [gravado]),
    );
  }

  async listar(
    tx: Tx,
    ator: Ator,
    dto: ListarCatsDto,
  ): Promise<{ itens: CatDto[]; ilegiveis: number }> {
    const { escritorioId } = ator;
    const linhas = await tx.cat.findMany({
      where: {
        escritorioId,
        ...(dto.estado === 'aberta'
          ? { enviadoEm: null }
          : dto.estado === 'enviada'
            ? { enviadoEm: { not: null } }
            : {}),
      },
      orderBy: { criadoEm: 'asc' },
      take: LIMITE_CATS,
    });
    const diasNaoUteis = await this.diasNaoUteis(tx, escritorioId, linhas);
    const itens: CatDto[] = [];
    let ilegiveis = 0;
    for (const linha of linhas) {
      try {
        itens.push(this.paraResposta(escritorioId, linha, diasNaoUteis));
      } catch {
        ilegiveis += 1;
        this.logger.warn(
          JSON.stringify({ evento: 'cat_ilegivel', id: linha.id }),
        );
      }
    }
    if (itens.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Cat');
    }
    return { itens, ilegiveis };
  }

  private diasNaoUteis(
    tx: Tx,
    escritorioId: string,
    linhas: readonly LinhaCat[],
  ): Promise<string[]> {
    return diasNaoUteisDoEscritorio(
      tx,
      escritorioId,
      linhas.map((l) => l.ocorridoEm.toISOString().slice(0, 10)),
    );
  }

  private paraResposta(
    escritorioId: string,
    linha: LinhaCat,
    diasNaoUteis: readonly string[],
  ): CatDto {
    const tipo = linha.tipo as TipoCat;
    if (!TIPOS_CAT.includes(tipo)) {
      throw new Error('tipo fora da lista');
    }
    const ocorridoEm = linha.ocorridoEm.toISOString();
    return {
      id: linha.id,
      empresaClienteId: linha.empresaClienteId,
      vinculoId: linha.vinculoId,
      afastamentoId: linha.afastamentoId,
      ocorridoEm,
      tipo,
      natureza: decifrarNatureza(
        this.criptografia,
        escritorioId,
        linha.id,
        linha.naturezaCifrada,
      ),
      prazoEnvio: prazoEnvioCat(ocorridoEm.slice(0, 10), diasNaoUteis),
      enviadoEm: linha.enviadoEm
        ? linha.enviadoEm.toISOString().slice(0, 10)
        : null,
    };
  }
}
