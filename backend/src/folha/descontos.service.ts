import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { Ator } from '../comum/ator';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { CompetenciasService } from './competencias.service';
import type { CriarDescontoDto, ListarDescontosDto } from './descontos-dto';
import { RELOGIO, type Relogio } from './relogio';
import { autorizacaoValida, descricaoValida } from './regras/descontos';

type Tx = Prisma.TransactionClient;
type Campo = 'descricao' | 'autorizacaoRef';

const TABELA = 'DescontoFolha';
const SITUACAO_PROPOSTA = 'PROPOSTO';

export type ReciboDesconto = {
  id: string;
  competenciaId: string;
  vinculoId: string;
  tipo: string;
  valorCentavos: number;
  situacao: string;
};

export type ReciboSituacao = {
  id: string;
  situacao: string;
  aprovadoEm?: Date;
};

// Descontos em folha (UNIFORME, PLANO_SAUDE, OUTROS) por competencia. Proposta: ANALISTA ou ADMIN.
// Aprovar e cancelar: so ADMIN (a rota decide). Tudo passa pelo lock da competencia: em FECHADA
// nada muda. Descricao e referencia da autorizacao ficam cifradas e nunca vao para a auditoria.
@Injectable()
export class DescontosFolhaService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly competencias: CompetenciasService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async propor(
    tx: Tx,
    ator: Ator,
    dto: CriarDescontoDto,
  ): Promise<ReciboDesconto> {
    const competencia = await this.competencias.travarPara(
      tx,
      ator,
      dto.competenciaId,
      'calcular',
    );
    if (!descricaoValida(dto.tipo, dto.descricao)) {
      throw new BadRequestException('descricao obrigatoria no desconto OUTROS');
    }
    if (!autorizacaoValida(dto.autorizacaoEm, hojeEmSaoPaulo(this.relogio()))) {
      throw new BadRequestException('data da autorizacao invalida ou futura');
    }
    await this.exigirVinculoConsolidado(
      tx,
      ator.escritorioId,
      competencia.empresaClienteId,
      dto.competenciaId,
      dto.vinculoId,
    );
    const { escritorioId } = ator;
    const id = randomUUID();
    const criado = await tx.descontoFolha.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: competencia.empresaClienteId,
        competenciaId: dto.competenciaId,
        vinculoId: dto.vinculoId,
        tipo: dto.tipo,
        valorCentavos: dto.valorCentavos,
        descricao:
          dto.descricao === undefined
            ? null
            : this.cifrar(escritorioId, id, 'descricao', dto.descricao),
        autorizacaoEm: new Date(`${dto.autorizacaoEm}T00:00:00Z`),
        autorizacaoRef: this.cifrar(
          escritorioId,
          id,
          'autorizacaoRef',
          dto.autorizacaoRef,
        ),
        propostoPorId: ator.usuarioId,
      },
      select: {
        id: true,
        competenciaId: true,
        vinculoId: true,
        tipo: true,
        valorCentavos: true,
        situacao: true,
      },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'PROPOS_DESCONTO_FOLHA',
      'DescontoFolha',
      criado.id,
    );
    return criado;
  }

  async aprovar(tx: Tx, ator: Ator, id: string): Promise<ReciboSituacao> {
    const competenciaId = await this.competenciaDoDesconto(tx, ator, id);
    await this.competencias.travarPara(tx, ator, competenciaId, 'calcular');
    const aprovadoEm = this.relogio();
    const gravado = await tx.descontoFolha.updateMany({
      where: {
        id,
        escritorioId: ator.escritorioId,
        situacao: SITUACAO_PROPOSTA,
      },
      data: { situacao: 'APROVADO', aprovadoPorId: ator.usuarioId, aprovadoEm },
    });
    if (gravado.count === 0) {
      throw new ConflictException('desconto nao esta proposto');
    }
    await this.auditoria.registrar(
      tx,
      ator,
      'APROVOU_DESCONTO_FOLHA',
      'DescontoFolha',
      id,
    );
    return { id, situacao: 'APROVADO', aprovadoEm };
  }

  async cancelar(tx: Tx, ator: Ator, id: string): Promise<ReciboSituacao> {
    const competenciaId = await this.competenciaDoDesconto(tx, ator, id);
    await this.competencias.travarPara(tx, ator, competenciaId, 'calcular');
    const gravado = await tx.descontoFolha.updateMany({
      where: {
        id,
        escritorioId: ator.escritorioId,
        situacao: { in: [SITUACAO_PROPOSTA, 'APROVADO'] },
      },
      data: { situacao: 'CANCELADO' },
    });
    if (gravado.count === 0) {
      throw new ConflictException('desconto ja cancelado');
    }
    await this.auditoria.registrar(
      tx,
      ator,
      'CANCELOU_DESCONTO_FOLHA',
      'DescontoFolha',
      id,
    );
    return { id, situacao: 'CANCELADO' };
  }

  async listar(tx: Tx, ator: Ator, dto: ListarDescontosDto) {
    const { escritorioId } = ator;
    const competencia = await tx.competenciaFolha.findFirst({
      where: { id: dto.competenciaId, escritorioId },
      select: { id: true },
    });
    if (!competencia) throw new NotFoundException('competencia nao encontrada');
    const linhas = await tx.descontoFolha.findMany({
      where: {
        escritorioId,
        competenciaId: dto.competenciaId,
        ...(dto.vinculoId ? { vinculoId: dto.vinculoId } : {}),
      },
      orderBy: { criadoEm: 'asc' },
      select: {
        id: true,
        vinculoId: true,
        tipo: true,
        valorCentavos: true,
        descricao: true,
        autorizacaoEm: true,
        autorizacaoRef: true,
        situacao: true,
        aprovadoEm: true,
      },
    });
    return linhas.map((linha) => ({
      id: linha.id,
      vinculoId: linha.vinculoId,
      tipo: linha.tipo,
      valorCentavos: linha.valorCentavos,
      descricao:
        linha.descricao === null
          ? null
          : this.decifrar(escritorioId, linha.id, 'descricao', linha.descricao),
      autorizacaoEm: diaCivil(linha.autorizacaoEm),
      autorizacaoRef: this.decifrar(
        escritorioId,
        linha.id,
        'autorizacaoRef',
        linha.autorizacaoRef,
      ),
      situacao: linha.situacao,
      aprovadoEm: linha.aprovadoEm,
    }));
  }

  private async competenciaDoDesconto(
    tx: Tx,
    ator: Ator,
    id: string,
  ): Promise<string> {
    const desconto = await tx.descontoFolha.findFirst({
      where: { id, escritorioId: ator.escritorioId },
      select: { competenciaId: true },
    });
    if (!desconto) throw new NotFoundException('desconto nao encontrado');
    return desconto.competenciaId;
  }

  private async exigirVinculoConsolidado(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
    competenciaId: string,
    vinculoId: string,
  ): Promise<void> {
    const vinculo = await tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId, empresaClienteId },
      select: { id: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    const consolidacao = await tx.consolidacaoVinculo.findFirst({
      where: { competenciaId, escritorioId, vinculoId },
      select: { id: true },
    });
    if (!consolidacao) {
      throw new UnprocessableEntityException(
        'vinculo sem consolidacao na competencia',
      );
    }
  }

  private cifrar(
    escritorioId: string,
    id: string,
    campo: Campo,
    texto: string,
  ) {
    return this.criptografia.cifrar(
      escritorioId,
      texto,
      aadDe(TABELA, campo, id, escritorioId),
    );
  }

  private decifrar(
    escritorioId: string,
    id: string,
    campo: Campo,
    cifrado: string,
  ) {
    return this.criptografia.decifrar(
      escritorioId,
      cifrado,
      aadDe(TABELA, campo, id, escritorioId),
    );
  }
}
