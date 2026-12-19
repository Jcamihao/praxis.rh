import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, type Checklist, type ChecklistPasso } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { podeMarcarPasso } from './regras/pode-marcar-passo';
import { diasNaoUteisDoEscritorio } from './dias-nao-uteis';
import {
  PARAMETRO_NEUTRO,
  TEMPLATE_ADMISSAO,
  TEMPLATE_DESLIGAMENTO,
  instanciar,
  type ParametroEmpresa,
  type PassoInstanciado,
} from './regras/checklist';
import { inicioMesSeguinte, parametroComEsocial } from './regras/desligamento';
import { travarVinculo } from './vinculo-trava';
import { feriadosDoPrazo } from './regras/feriados-nacionais';
import { RELOGIO, type Relogio } from './relogio';

type Tx = Prisma.TransactionClient;

export type PassoChecklistDto = {
  codigo: string;
  titulo: string;
  alvoEm: string;
  papel: 'ADMIN' | 'ANALISTA';
  feitoEm: string | null;
  feitoPorId: string | null;
  vencido: boolean;
};

export type ChecklistDto = {
  id: string;
  evento: string;
  eventoId: string;
  empresaClienteId: string;
  admissaoId: string | null;
  vinculoId: string | null;
  passos: PassoChecklistDto[];
};

export type EntradaDesligamento = {
  escritorioId: string;
  empresaClienteId: string;
  vinculoId: string;
  dataFato: string;
};

const LIMITE_CHECKLISTS = 100;
const LOTE_SINCRONO = 50;

// Checklist de admissao persistido (plano fase 1, task 6). Materializacao sync-on-demand, no
// padrao do motor 18: GET lista sincronizando antes (admissoes COMPLETA/EXPORTADA sem
// checklist viram instancias do template com o parametro da empresa), e so depois devolve.
// O estado do passo (pendente/vencido/concluido) deriva de alvoEm e feitoEm: nada congelado.
@Injectable()
export class ChecklistsService {
  private readonly logger = new Logger(ChecklistsService.name);

  constructor(
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async listar(
    tx: Tx,
    ator: Ator,
    dto: { evento?: 'ADMISSAO' | 'DESLIGAMENTO' },
  ): Promise<{ itens: ChecklistDto[]; ilegiveis: number }> {
    const sincronizados = await this.sincronizarAdmissao(tx, ator.escritorioId);
    if (sincronizados > 0) {
      this.logger.log(
        JSON.stringify({
          evento: 'checklists_sincronizados',
          quantidade: sincronizados,
        }),
      );
    }
    const linhas = await tx.checklist.findMany({
      where: {
        escritorioId: ator.escritorioId,
        ...(dto.evento ? { evento: dto.evento } : {}),
      },
      orderBy: { criadoEm: 'asc' },
      take: LIMITE_CHECKLISTS,
    });
    const passos = await tx.checklistPasso.findMany({
      where: {
        escritorioId: ator.escritorioId,
        checklistId: { in: linhas.map((l) => l.id) },
      },
      orderBy: [{ alvoEm: 'asc' }, { codigo: 'asc' }],
    });
    const hoje = hojeEmSaoPaulo(this.relogio());
    const itens = linhas.map((linha) =>
      paraChecklistDto(
        linha,
        passos.filter((p) => p.checklistId === linha.id),
        hoje,
      ),
    );
    if (itens.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Checklist');
    }
    return { itens, ilegiveis: 0 };
  }

  async marcarPasso(
    tx: Tx,
    ator: Ator & { papel: 'ADMIN' | 'ANALISTA' },
    checklistId: string,
    codigo: string,
    feito: boolean,
  ): Promise<PassoChecklistDto> {
    const { escritorioId, usuarioId } = ator;
    const passo = await tx.checklistPasso.findFirst({
      where: {
        escritorioId,
        checklistId,
        ...(REGRA_CODIGO.test(codigo) ? { codigo } : { codigo: '__nunca__' }),
      },
    });
    if (!passo) throw new NotFoundException('passo nao encontrado');
    if (!podeMarcarPasso(ator.papel, passo.papel as 'ADMIN' | 'ANALISTA')) {
      throw new ForbiddenException('papel sem permissao para este passo');
    }
    if (feito) {
      if (passo.feitoEm !== null)
        throw new ConflictException('passo ja concluido');
      await tx.checklistPasso.update({
        where: { id: passo.id },
        data: { feitoEm: this.relogio(), feitoPorId: usuarioId },
      });
      await this.auditoria.registrar(
        tx,
        ator,
        'CONCLUIU',
        'ChecklistPasso',
        passo.id,
      );
    } else {
      if (passo.feitoEm === null)
        throw new ConflictException('passo nao esta concluido');
      await tx.checklistPasso.update({
        where: { id: passo.id },
        data: { feitoEm: null, feitoPorId: null },
      });
      await this.auditoria.registrar(
        tx,
        ator,
        'REABRIU',
        'ChecklistPasso',
        passo.id,
      );
    }
    await this.auditoria.registrar(tx, ator, 'LEU', 'ChecklistPasso');
    const atualizado = await tx.checklistPasso.findUniqueOrThrow({
      where: { id: passo.id },
    });
    const alvoEm = diaCivil(atualizado.alvoEm);
    return {
      codigo: atualizado.codigo,
      titulo: atualizado.titulo,
      alvoEm,
      papel: atualizado.papel as 'ADMIN' | 'ANALISTA',
      feitoEm: atualizado.feitoEm ? atualizado.feitoEm.toISOString() : null,
      feitoPorId: atualizado.feitoPorId,
      vencido:
        atualizado.feitoEm === null && alvoEm < hojeEmSaoPaulo(this.relogio()),
    };
  }

  // Checklist do desligamento de um vinculo com fato. Serializa pelo lock da linha do vinculo:
  // antes de procurar, trava; depois findFirst; so entao create. Sem catch de unicidade: a
  // corrida nao chega ao banco, e uma transacao abortada nao pode consultar de novo.
  // Sem auditoria: e materializacao, como o sync de admissao.
  async garantirDesligamento(
    tx: Tx,
    entrada: EntradaDesligamento,
  ): Promise<string> {
    const { escritorioId, empresaClienteId, vinculoId, dataFato } = entrada;
    await travarVinculo(tx, escritorioId, vinculoId);
    const eventoId = `${vinculoId}#${dataFato}`;
    const existente = await tx.checklist.findFirst({
      where: {
        escritorioId,
        templateCodigo: TEMPLATE_DESLIGAMENTO.codigo,
        evento: 'DESLIGAMENTO',
        eventoId,
      },
      select: { id: true },
    });
    if (existente) return existente.id;
    const passos = await this.passosDoDesligamento(
      tx,
      escritorioId,
      empresaClienteId,
      dataFato,
      eventoId,
    );
    const criado = await tx.checklist.create({
      data: {
        escritorioId,
        empresaClienteId,
        vinculoId,
        templateCodigo: TEMPLATE_DESLIGAMENTO.codigo,
        evento: 'DESLIGAMENTO',
        eventoId,
        passos: { createMany: { data: this.passosParaCriar(passos) } },
      },
      select: { id: true },
    });
    return criado.id;
  }

  async resumoDoChecklist(
    tx: Tx,
    escritorioId: string,
    checklistId: string,
  ): Promise<ChecklistDto> {
    const linha = await tx.checklist.findFirstOrThrow({
      where: { id: checklistId, escritorioId },
    });
    const passos = await tx.checklistPasso.findMany({
      where: { escritorioId, checklistId },
      orderBy: [{ alvoEm: 'asc' }, { codigo: 'asc' }],
    });
    return paraChecklistDto(linha, passos, hojeEmSaoPaulo(this.relogio()));
  }

  private async passosDoDesligamento(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
    dataFato: string,
    eventoId: string,
  ): Promise<PassoInstanciado[]> {
    const parametro = await this.parametroDaEmpresa(
      tx,
      escritorioId,
      empresaClienteId,
      TEMPLATE_DESLIGAMENTO.codigo,
    );
    const feriados = feriadosDoPrazo(
      dataFato,
      await diasNaoUteisDoEscritorio(tx, escritorioId, [
        dataFato,
        inicioMesSeguinte(dataFato),
      ]),
    );
    return instanciar(
      { template: TEMPLATE_DESLIGAMENTO, eventoId, dataEvento: dataFato },
      parametroComEsocial(parametro, dataFato, feriados),
    );
  }

  // Instancia as admissoes COMPLETA/EXPORTADA que ainda nao tem checklist. Cada admissao e
  // travada (FOR NO KEY UPDATE) e relida antes do create: sync concorrente serializa e o segundo
  // ve o que o primeiro gravou. Sem catch de unicidade: erro no Postgres aborta a transacao
  // (25P02) e qualquer consulta depois dele falharia. A ordem por id evita deadlock entre syncs.
  private async sincronizarAdmissao(
    tx: Tx,
    escritorioId: string,
  ): Promise<number> {
    const semChecklist = await tx.admissao.findMany({
      where: {
        escritorioId,
        status: { in: ['COMPLETA', 'EXPORTADA'] },
        completaEm: { not: null },
        checklists: { none: {} },
      },
      select: { id: true, empresaClienteId: true, completaEm: true },
      orderBy: { id: 'asc' },
      take: LOTE_SINCRONO,
    });
    let criados = 0;
    for (const admissao of semChecklist) {
      if (!(await this.travarAdmissao(tx, escritorioId, admissao.id))) continue;
      if (await this.admissaoTemChecklist(tx, escritorioId, admissao.id)) {
        continue;
      }
      const parametro = await this.parametroDaEmpresa(
        tx,
        escritorioId,
        admissao.empresaClienteId,
        TEMPLATE_ADMISSAO.codigo,
      );
      const passos = instanciar(
        {
          template: TEMPLATE_ADMISSAO,
          eventoId: admissao.id,
          dataEvento: diaCivil(admissao.completaEm as Date),
        },
        parametro,
      );
      await tx.checklist.create({
        data: {
          id: randomUUID(),
          escritorioId,
          empresaClienteId: admissao.empresaClienteId,
          templateCodigo: TEMPLATE_ADMISSAO.codigo,
          admissaoId: admissao.id,
          evento: 'ADMISSAO',
          eventoId: admissao.id,
          passos: { createMany: { data: this.passosParaCriar(passos) } },
        },
      });
      criados += 1;
    }
    return criados;
  }

  private async travarAdmissao(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
  ): Promise<boolean> {
    const linhas = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id"
      FROM "Admissao"
      WHERE "id" = ${admissaoId} AND "escritorioId" = ${escritorioId}
      FOR NO KEY UPDATE`;
    return linhas.length === 1;
  }

  private async admissaoTemChecklist(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
  ): Promise<boolean> {
    const existente = await tx.checklist.findFirst({
      where: {
        escritorioId,
        templateCodigo: TEMPLATE_ADMISSAO.codigo,
        evento: 'ADMISSAO',
        eventoId: admissaoId,
      },
      select: { id: true },
    });
    return existente !== null;
  }

  private passosParaCriar(passos: readonly PassoInstanciado[]) {
    return passos.map((p) => ({
      id: randomUUID(),
      codigo: p.codigo,
      titulo: p.titulo,
      alvoEm: new Date(`${p.alvoEm}T00:00:00Z`),
      papel: p.papel,
    }));
  }

  private async parametroDaEmpresa(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
    templateCodigo: string,
  ): Promise<ParametroEmpresa> {
    const linha = await tx.checklistParametro.findFirst({
      where: {
        escritorioId,
        empresaClienteId,
        templateCodigo,
      },
      select: { desativados: true, offsetsDias: true },
    });
    if (!linha) return PARAMETRO_NEUTRO;
    const offsets = linha.offsetsDias as Record<string, number> | null;
    const offsetsDias: Record<string, number> = {};
    for (const [codigo, dias] of Object.entries(offsets ?? {})) {
      if (Number.isInteger(dias) && dias >= 0) offsetsDias[codigo] = dias;
    }
    return { desativados: linha.desativados, offsetsDias };
  }
}

const REGRA_CODIGO = /^[A-Z][A-Z0-9_]{1,60}$/;

function paraChecklistDto(
  linha: Checklist,
  passos: ChecklistPasso[],
  hoje: string,
): ChecklistDto {
  return {
    id: linha.id,
    evento: linha.evento,
    eventoId: linha.eventoId,
    empresaClienteId: linha.empresaClienteId,
    admissaoId: linha.admissaoId,
    vinculoId: linha.vinculoId,
    passos: passos.map((p) => paraPassoDto(p, hoje)),
  };
}

function paraPassoDto(passo: ChecklistPasso, hoje: string): PassoChecklistDto {
  const alvoEm = diaCivil(passo.alvoEm);
  return {
    codigo: passo.codigo,
    titulo: passo.titulo,
    alvoEm,
    papel: passo.papel as 'ADMIN' | 'ANALISTA',
    feitoEm: passo.feitoEm ? passo.feitoEm.toISOString() : null,
    feitoPorId: passo.feitoPorId,
    vencido: passo.feitoEm === null && alvoEm < hoje,
  };
}
