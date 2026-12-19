import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { obrigacoesVigentes } from '../folha/obrigacoes-tabela';
import {
  janelaDiasNaoUteis,
  obrigacoesDoMes,
} from '../folha/regras/obrigacoes';
import { diaParaData } from '../ponto/regras/datas-banco';
import { type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { diasNaoUteisDoEscritorio } from './dias-nao-uteis';
import {
  competenciaValida,
  diaDeReferenciaDaCompetencia,
  transicaoDeEstado,
  type EstadoObrigacao,
} from './regras/calendario';
import { RELOGIO, type Relogio } from './relogio';

type Linha = Prisma.ObrigacaoCalendarioGetPayload<{
  select: typeof SELECAO_LINHA;
}>;

const SELECAO_LINHA = {
  competencia: true,
  codigo: true,
  rotulo: true,
  vencimento: true,
  estado: true,
  responsavelId: true,
  substitutoId: true,
  conferidoEm: true,
  conferidoPorId: true,
  transmitidoEm: true,
  transmitidoPorId: true,
  atualizadoEm: true,
} satisfies Prisma.ObrigacaoCalendarioSelect;

type ObrigacaoEsperada = {
  codigo: string;
  rotulo: string;
  venceEm: string;
};

// Bloco E do DP: calendario de obrigacoes por empresa e competencia. A lista e os vencimentos
// veem da tabela OBRIGACOES (folha); aqui mora so o estado (A_FAZER -> CONFERIDO -> TRANSMITIDO)
// com responsavel e carimbos. Linha nasce sob demanda no primeiro acesso ao mes (padrao do
// checklist): sem cron. Rotulo e vencimento congelam na criacao: retificacao da tabela nao
// reescreve historico. Maquina de estados pura em regras/calendario.ts.
@Injectable()
export class CalendarioService {
  constructor(
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async painel(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
  ): Promise<{
    empresaClienteId: string;
    competencia: string;
    linhas: ReturnType<typeof serializar>[];
  }> {
    const comp = this.validaCompetencia(competencia);
    await this.confereEmpresa(tx, ator, empresaId);
    const linhas = await this.materializaMes(tx, ator, empresaId, comp);
    return {
      empresaClienteId: empresaId,
      competencia: comp,
      linhas: linhas.map(serializar),
    };
  }

  async definirEstado(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
    codigo: string,
    para: EstadoObrigacao,
  ): Promise<ReturnType<typeof serializar>> {
    const comp = this.validaCompetencia(competencia);
    await this.confereEmpresa(tx, ator, empresaId);
    const linha = await this.linhaObrigacao(tx, ator, empresaId, comp, codigo);
    const resultado = transicaoDeEstado(
      {
        estado: linha.estado as EstadoObrigacao,
        conferidoEm: linha.conferidoEm?.toISOString() ?? null,
        conferidoPorId: linha.conferidoPorId,
        transmitidoEm: linha.transmitidoEm?.toISOString() ?? null,
        transmitidoPorId: linha.transmitidoPorId,
      },
      para,
      ator.papel === 'ADMIN' ? 'ADMIN' : 'ANALISTA',
      ator.usuarioId,
      this.relogio().toISOString(),
    );
    if (resultado.tipo === 'mesmo') return serializar(linha);
    if (resultado.tipo === 'proibida') {
      throw new ConflictException(resultado.motivo);
    }
    const atualizada = await tx.obrigacaoCalendario.update({
      where: {
        empresaClienteId_escritorioId_competencia_codigo: {
          empresaClienteId: empresaId,
          escritorioId: ator.escritorioId,
          competencia: comp,
          codigo,
        },
      },
      data: {
        estado: resultado.dados.estado,
        conferidoEm: resultado.dados.conferidoEm,
        conferidoPorId: resultado.dados.conferidoPorId,
        transmitidoEm: resultado.dados.transmitidoEm,
        transmitidoPorId: resultado.dados.transmitidoPorId,
      },
      select: SELECAO_LINHA,
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'ALTEROU',
      'ObrigacaoCalendario',
      `${empresaId}:${comp}:${codigo}`,
    );
    return serializar(atualizada);
  }

  async definirResponsavel(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
    codigo: string,
    dados: { responsavelId?: string | null; substitutoId?: string | null },
  ): Promise<ReturnType<typeof serializar>> {
    const comp = this.validaCompetencia(competencia);
    await this.confereEmpresa(tx, ator, empresaId);
    const linha = await this.linhaObrigacao(tx, ator, empresaId, comp, codigo);
    for (const candidato of [dados.responsavelId, dados.substitutoId]) {
      if (!candidato) continue;
      const usuario = await tx.usuario.findFirst({
        where: { id: candidato, escritorioId: ator.escritorioId },
        select: { id: true },
      });
      if (!usuario) throw new BadRequestException('usuario invalido');
    }
    const proximoResponsavel =
      dados.responsavelId !== undefined
        ? dados.responsavelId
        : linha.responsavelId;
    const proximoSubstituto =
      dados.substitutoId !== undefined
        ? dados.substitutoId
        : linha.substitutoId;
    if (
      proximoResponsavel === linha.responsavelId &&
      proximoSubstituto === linha.substitutoId
    ) {
      return serializar(linha);
    }
    const atualizada = await tx.obrigacaoCalendario.update({
      where: {
        empresaClienteId_escritorioId_competencia_codigo: {
          empresaClienteId: empresaId,
          escritorioId: ator.escritorioId,
          competencia: comp,
          codigo,
        },
      },
      data: {
        responsavelId: proximoResponsavel,
        substitutoId: proximoSubstituto,
      },
      select: SELECAO_LINHA,
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'ALTEROU',
      'ObrigacaoCalendario',
      `${empresaId}:${comp}:${codigo}`,
    );
    return serializar(atualizada);
  }

  // ---- interno ----

  private validaCompetencia(competencia: string): string {
    if (!competenciaValida(competencia)) {
      throw new BadRequestException('competencia invalida');
    }
    return competencia;
  }

  private async confereEmpresa(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
  ): Promise<void> {
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: empresaId, escritorioId: ator.escritorioId },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('nao encontrado');
  }

  // Esperadas do mes: obrigacoes vigentes cuja data de vencimento cai na competencia
  // (referencia = mes anterior, como no painel do Início).
  private async esperadasDoMes(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    competencia: string,
  ): Promise<ObrigacaoEsperada[]> {
    const referencia = diaDeReferenciaDaCompetencia(competencia);
    const obrigacoes = await obrigacoesVigentes(tx, referencia);
    const diasNaoUteis = await diasNaoUteisDoEscritorio(
      tx,
      escritorioId,
      janelaDiasNaoUteis(referencia),
    );
    return obrigacoesDoMes(obrigacoes, referencia, diasNaoUteis);
  }

  // Materializa o que falta do mes e devolve todas as linhas (inclusive as de obrigacao que
  // saiu da tabela depois: historico nao se apaga).
  private async materializaMes(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
  ): Promise<Linha[]> {
    const linhas = await tx.obrigacaoCalendario.findMany({
      where: {
        empresaClienteId: empresaId,
        escritorioId: ator.escritorioId,
        competencia,
      },
      select: SELECAO_LINHA,
    });
    const esperadas = await this.esperadasDoMes(
      tx,
      ator.escritorioId,
      competencia,
    );
    for (const esperada of esperadas) {
      if (linhas.some((l) => l.codigo === esperada.codigo)) continue;
      try {
        const criada = await tx.obrigacaoCalendario.create({
          data: {
            empresaClienteId: empresaId,
            escritorioId: ator.escritorioId,
            competencia,
            codigo: esperada.codigo,
            rotulo: esperada.rotulo,
            vencimento: diaParaData(esperada.venceEm),
          },
          select: SELECAO_LINHA,
        });
        linhas.push(criada);
      } catch (e) {
        // Corrida com outro acesso ao mesmo mes: a linha ja esta la, read committed basta.
        if ((e as { code?: string }).code !== 'P2002') throw e;
      }
    }
    return linhas.sort(
      (a, b) =>
        a.vencimento.getTime() - b.vencimento.getTime() ||
        a.codigo.localeCompare(b.codigo),
    );
  }

  // Linha ja materializada OU materializavel agora (a tabela conhece o codigo neste mes).
  private async linhaObrigacao(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
    codigo: string,
  ): Promise<Linha> {
    const linhas = await this.materializaMes(tx, ator, empresaId, competencia);
    const linha = linhas.find((l) => l.codigo === codigo);
    if (!linha) throw new NotFoundException('nao encontrado');
    return linha;
  }
}

function serializar(linha: Linha) {
  return {
    competencia: linha.competencia,
    codigo: linha.codigo,
    rotulo: linha.rotulo,
    vencimento: diaCivil(linha.vencimento),
    estado: linha.estado,
    responsavelId: linha.responsavelId,
    substitutoId: linha.substitutoId,
    conferidoEm: linha.conferidoEm?.toISOString() ?? null,
    conferidoPorId: linha.conferidoPorId,
    transmitidoEm: linha.transmitidoEm?.toISOString() ?? null,
    transmitidoPorId: linha.transmitidoPorId,
    atualizadoEm: linha.atualizadoEm.toISOString(),
  };
}
