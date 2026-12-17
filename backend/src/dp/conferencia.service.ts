import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { IndicadorMes, Prisma } from '@prisma/client';
import {
  diaCivil,
  hojeEmSaoPaulo,
  numeroDoDia,
  somarDias,
} from '../comum/datas';
import { type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { ModulosService } from '../modulos/modulos.service';
import { ultimoDiaDoMes } from '../folha/regras/obrigacoes';
import { diaParaData } from '../ponto/regras/datas-banco';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { decifrarEspecie } from './campos-afastamento';
import { AsoService } from './aso.service';
import {
  prazoCorrente,
  ESPECIES_AFASTAMENTO,
  type EspecieAfastamento,
  type LinhaPrazo,
} from './regras/prazos';
import { competenciaValida } from './regras/calendario';
import {
  montarChecagens,
  resumirChecagens,
  type Checagem,
  type InsumosConferencia,
} from './regras/conferencia';
import { RELOGIO, type Relogio } from './relogio';

// 30 dias cobrem o atrasado (que interessa) sem arrastar historia velha para o scorecard.
const JANELA_DESLIGAMENTOS_DIAS = 30;
const JANELA_ATRASADO_DIAS = 30;
const STATUS_DOCUMENTO_VENCIVEL = 'APROVADO';
const MESES_PADRAO = 12;
const MESES_MAXIMOS = 36;
// Mesma faixa do CHECK de ano na migration de IndicadorMes: fora dela e 400, nunca 500.
const ANO_MINIMO = 2000;
const ANO_MAXIMO = 2100;

// Conferencia antes do fechamento (DP fase 3, bloco G): scorecard derivado na hora (zero
// tabela de estado) com checagens tipadas, severidade e o objeto do conserto. Roda com ou
// sem FOLHA: sem FOLHA e fechamento administrativo; com FOLHA entram mestre, convencao e
// consolidacao do ponto. O registro (POST) congela o retrato do mes em IndicadorMes.
@Injectable()
export class ConferenciaService {
  constructor(
    private readonly asos: AsoService,
    private readonly modulos: ModulosService,
    private readonly criptografia: CriptografiaService,
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async conferir(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
  ): Promise<{
    empresaClienteId: string;
    competencia: string;
    hoje: string;
    resumo: ReturnType<typeof resumirChecagens>;
    checagens: Checagem[];
  }> {
    const { fim, hoje, empresa } = await this.contexto(
      tx,
      ator,
      empresaId,
      competencia,
    );
    const insumos = await this.insumos(tx, ator, empresaId, fim, hoje, empresa);
    const checagens = montarChecagens(insumos);
    return {
      empresaClienteId: empresaId,
      competencia,
      hoje,
      resumo: resumirChecagens(checagens),
      checagens,
    };
  }

  async registrar(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
  ): Promise<Record<string, unknown>> {
    const { fim, hoje, empresa } = await this.contexto(
      tx,
      ator,
      empresaId,
      competencia,
    );
    const ano = Number(competencia.slice(0, 4));
    const mes = Number(competencia.slice(5, 7));
    const insumos = await this.insumos(tx, ator, empresaId, fim, hoje, empresa);
    const checagens = montarChecagens(insumos);
    const resumo = resumirChecagens(checagens);
    const comFolha = await this.modulos.estaAtivo(
      tx,
      ator.escritorioId,
      'FOLHA',
    );
    const competenciaFolha = comFolha
      ? await tx.competenciaFolha.findUnique({
          where: {
            empresaClienteId_ano_mes_escritorioId: {
              empresaClienteId: empresaId,
              escritorioId: ator.escritorioId,
              ano,
              mes,
            },
          },
          select: { id: true, estado: true },
        })
      : null;
    const reprocessadas = competenciaFolha
      ? await tx.consolidacaoVinculo.count({
          where: {
            competenciaId: competenciaFolha.id,
            corrigidoEm: { not: null },
          },
        })
      : 0;
    const eventosForaPrazo = checagens.filter(
      (c) =>
        c.codigo === 'AFASTADO_PRAZO_VENCIDO' ||
        c.codigo === 'DESLIGAMENTO_PAGAMENTO_ATRASADO',
    ).length;
    const porCodigo = new Map<
      string,
      { codigo: string; severidade: string; qtd: number }
    >();
    for (const c of checagens) {
      const atual = porCodigo.get(c.codigo) ?? {
        codigo: c.codigo,
        severidade: c.severidade,
        qtd: 0,
      };
      atual.qtd += 1;
      porCodigo.set(c.codigo, atual);
    }
    // "Pendencias abertas ao fechar" (spec): as pendencias do motor 18 da empresa que
    // ainda nao foram resolvidas nem dispensadas na hora do registro.
    const pendenciasAbertas = await tx.pendenciaRegra.count({
      where: {
        escritorioId: ator.escritorioId,
        empresaClienteId: empresaId,
        estado: { in: ['SUGERIDA', 'ACEITA'] },
      },
    });
    // fechadaNoPrazo: com FOLHA exige competencia FECHADA e zero bloqueios; sem FOLHA o
    // fechamento e administrativo (so zero bloqueios). Registrado pelo escritorio, nao pelo sistema.
    const fechadaNoPrazo =
      resumo.bloqueios === 0 &&
      (!comFolha || competenciaFolha?.estado === 'FECHADA');
    const linha = await tx.indicadorMes.upsert({
      where: {
        empresaClienteId_escritorioId_ano_mes: {
          empresaClienteId: empresaId,
          escritorioId: ator.escritorioId,
          ano,
          mes,
        },
      },
      create: {
        empresaClienteId: empresaId,
        escritorioId: ator.escritorioId,
        ano,
        mes,
        fechadaNoPrazo,
        reprocessadas,
        eventosForaPrazo,
        pendenciasAbertas,
        bloqueios: resumo.bloqueios,
        avisos: resumo.avisos,
        itens: [...porCodigo.values()],
        registradoPorId: ator.usuarioId,
      },
      update: {
        fechadaNoPrazo,
        reprocessadas,
        eventosForaPrazo,
        pendenciasAbertas,
        bloqueios: resumo.bloqueios,
        avisos: resumo.avisos,
        itens: [...porCodigo.values()],
        registradoPorId: ator.usuarioId,
      },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'REGISTROU',
      'IndicadorMes',
      `${empresaId}:${competencia}`,
    );
    return serializarIndicador(linha);
  }

  async indicadores(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    meses?: number,
  ): Promise<{ empresaClienteId: string; itens: Record<string, unknown>[] }> {
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: empresaId, escritorioId: ator.escritorioId },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('nao encontrado');
    const quantidade =
      typeof meses === 'number' && Number.isInteger(meses)
        ? Math.min(Math.max(meses, 1), MESES_MAXIMOS)
        : MESES_PADRAO;
    const linhas = await tx.indicadorMes.findMany({
      where: { empresaClienteId: empresaId, escritorioId: ator.escritorioId },
      orderBy: [{ ano: 'desc' }, { mes: 'desc' }],
      take: quantidade,
    });
    return {
      empresaClienteId: empresaId,
      itens: linhas.map(serializarIndicador),
    };
  }

  // ---- interno ----

  private async contexto(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    competencia: string,
  ): Promise<{
    fim: string;
    hoje: string;
    empresa: { id: string; convencaoPadraoId: string | null };
  }> {
    if (!competenciaValida(competencia)) {
      throw new BadRequestException('competencia invalida');
    }
    // competenciaValida aceita qualquer ano de 4 digitos; o CHECK de IndicadorMes limita
    // 2000..2100. Validar aqui garante 400 na porta em vez de 500 no INSERT.
    const ano = Number(competencia.slice(0, 4));
    if (ano < ANO_MINIMO || ano > ANO_MAXIMO) {
      throw new BadRequestException('ano da competencia fora da faixa');
    }
    const empresa = await tx.empresaCliente.findFirst({
      where: { id: empresaId, escritorioId: ator.escritorioId },
      select: { id: true, convencaoPadraoId: true },
    });
    if (!empresa) throw new NotFoundException('nao encontrado');
    const hoje = hojeEmSaoPaulo(this.relogio());
    return {
      fim: ultimoDiaDoMes(`${competencia}-15`),
      hoje,
      empresa,
    };
  }

  private async insumos(
    tx: Prisma.TransactionClient,
    ator: UsuarioAutenticado,
    empresaId: string,
    fim: string,
    hoje: string,
    empresa: { id: string; convencaoPadraoId: string | null },
  ): Promise<InsumosConferencia> {
    // Ativo pela regra do repo (pessoas/regras.ts): sem desligamento ou desligamento
    // hoje ou depois (desligamento agendado ainda conta na folha).
    const vinculos = await tx.vinculo.findMany({
      where: {
        empresaClienteId: empresaId,
        escritorioId: ator.escritorioId,
        dataAdmissao: { lte: diaParaData(fim) },
        OR: [
          { dataDesligamento: null },
          { dataDesligamento: { gte: diaParaData(hoje) } },
        ],
      },
      select: { id: true },
    });
    const ativos = vinculos.map((v) => v.id);
    const ativosSet = new Set(ativos);

    const semAsoHoje = await this.asos.ativosSemAso(tx, ator);
    const semAso = semAsoHoje.itens
      .map((item) => item.vinculoId)
      .filter((id) => ativosSet.has(id));

    // Documento so importa no vinculo ativo e na janela de 30 dias do atrasado para frente
    // (mesmo criterio de urgencia dos desligamentos): vencido ha anos nao grita para sempre.
    const documentos = await tx.documentoEnviado.findMany({
      where: {
        escritorioId: ator.escritorioId,
        status: STATUS_DOCUMENTO_VENCIVEL,
        validade: {
          not: null,
          gte: diaParaData(somarDias(hoje, -JANELA_ATRASADO_DIAS)),
          lte: diaParaData(fim),
        },
        admissao: {
          vinculo: {
            is: {
              empresaClienteId: empresaId,
              OR: [
                { dataDesligamento: null },
                { dataDesligamento: { gte: diaParaData(hoje) } },
              ],
            },
          },
        },
      },
      select: { id: true, tipo: true },
      orderBy: [{ validade: 'asc' }, { id: 'asc' }],
    });

    const afastamentos = await tx.afastamento.findMany({
      where: {
        empresaClienteId: empresaId,
        escritorioId: ator.escritorioId,
        fim: null,
        inicio: { lte: diaParaData(fim) },
      },
      select: { id: true, inicio: true, especieCifrada: true },
      orderBy: { id: 'asc' },
    });
    const tabelaPrazos = afastamentos.length
      ? ((await tx.tabelaPrazoAfastamento.findMany({
          orderBy: { codigo: 'asc' },
        })) as unknown as LinhaPrazo[])
      : [];
    const afastadosSemFim = afastamentos.map((a) => {
      const inicioDia = diaCivil(a.inicio);
      let especie: EspecieAfastamento = 'OUTRA';
      try {
        const decifrada = decifrarEspecie(
          this.criptografia,
          ator.escritorioId,
          a.id,
          a.especieCifrada,
        );
        if (ESPECIES_AFASTAMENTO.includes(decifrada as EspecieAfastamento)) {
          especie = decifrada as EspecieAfastamento;
        }
      } catch {
        especie = 'OUTRA';
      }
      const prazo = prazoCorrente(
        {
          especie,
          inicio: inicioDia,
          fim: null,
          diasAcumulados: Math.max(
            1,
            numeroDoDia(hoje) - numeroDoDia(inicioDia) + 1,
          ),
          novaDoencaAposRetorno: null,
          retornoEm: null,
        },
        tabelaPrazos,
      );
      return {
        afastamentoId: a.id,
        prazoVencido: prazo !== null && prazo.venceEm < hoje,
      };
    });

    // Vencido = alvo estritamente antes de hoje (mesma regra de checklists.service.ts),
    // cortado pelo fim da competencia: passo com alvo depois de hoje nao e cobrado.
    const corteChecklist = fim < hoje ? fim : somarDias(hoje, -1);
    const checklists = await tx.checklist.findMany({
      where: {
        empresaClienteId: empresaId,
        escritorioId: ator.escritorioId,
        passos: {
          some: { feitoEm: null, alvoEm: { lte: diaParaData(corteChecklist) } },
        },
      },
      select: { id: true, templateCodigo: true },
    });

    // Art. 477 corre do desligamento, nao da competencia: janela propria de 30 dias
    // atras de hoje, independente do mes que esta sendo conferido.
    const desligados = await tx.vinculo.findMany({
      where: {
        empresaClienteId: empresaId,
        escritorioId: ator.escritorioId,
        dataDesligamento: {
          gte: diaParaData(somarDias(hoje, -JANELA_DESLIGAMENTOS_DIAS)),
          lte: diaParaData(hoje),
        },
      },
      select: { id: true, dataDesligamento: true },
      orderBy: { id: 'asc' },
    });
    const desligamentos = desligados
      .filter((v) => v.dataDesligamento !== null)
      .map((v) => ({
        vinculoId: v.id,
        diasDesde:
          numeroDoDia(hoje) - numeroDoDia(diaCivil(v.dataDesligamento!)),
      }))
      .filter(
        (d) => d.diasDesde >= 0 && d.diasDesde <= JANELA_DESLIGAMENTOS_DIAS,
      );

    const comFolha = await this.modulos.estaAtivo(
      tx,
      ator.escritorioId,
      'FOLHA',
    );
    let semMestre: string[] = [];
    let semConvencao: string[] = [];
    let semConsolidacao: string[] = [];
    if (comFolha) {
      const mestres = await tx.mestreFolha.findMany({
        where: { vinculoId: { in: ativos }, escritorioId: ator.escritorioId },
        select: { vinculoId: true, convencaoFolhaId: true },
      });
      const porVinculo = new Map(mestres.map((m) => [m.vinculoId, m]));
      semMestre = ativos.filter((id) => !porVinculo.has(id));
      if (empresa.convencaoPadraoId === null) {
        semConvencao = ativos.filter(
          (id) =>
            porVinculo.has(id) && porVinculo.get(id)!.convencaoFolhaId === null,
        );
      }
      const comPonto = await this.modulos.estaAtivo(
        tx,
        ator.escritorioId,
        'PONTO',
      );
      if (comPonto) {
        const [ano, mes] = [Number(fim.slice(0, 4)), Number(fim.slice(5, 7))];
        const competenciaFolha = await tx.competenciaFolha.findUnique({
          where: {
            empresaClienteId_ano_mes_escritorioId: {
              empresaClienteId: empresaId,
              escritorioId: ator.escritorioId,
              ano,
              mes,
            },
          },
          select: { id: true, estado: true },
        });
        if (competenciaFolha && competenciaFolha.estado !== 'FECHADA') {
          const consolidados = await tx.consolidacaoVinculo.findMany({
            where: {
              competenciaId: competenciaFolha.id,
              vinculoId: { in: ativos },
            },
            select: { vinculoId: true },
          });
          const vistos = new Set(consolidados.map((c) => c.vinculoId));
          semConsolidacao = ativos.filter((id) => !vistos.has(id));
        }
      }
    }

    return {
      semAso,
      documentosVencendo: documentos.map((d) => ({
        documentoId: d.id,
        tipo: d.tipo,
      })),
      afastadosSemFim,
      semMestre,
      semConvencao,
      checklistVencido: checklists.map((c) => ({
        checklistId: c.id,
        templateCodigo: c.templateCodigo,
      })),
      semConsolidacao,
      desligamentos,
    };
  }
}

function serializarIndicador(linha: IndicadorMes) {
  return {
    competencia: `${linha.ano}-${String(linha.mes).padStart(2, '0')}`,
    fechadaNoPrazo: linha.fechadaNoPrazo,
    reprocessadas: linha.reprocessadas,
    eventosForaPrazo: linha.eventosForaPrazo,
    pendenciasAbertas: linha.pendenciasAbertas,
    bloqueios: linha.bloqueios,
    avisos: linha.avisos,
    itens: linha.itens,
    registradoPorId: linha.registradoPorId,
    registradoEm: linha.registradoEm.toISOString(),
  };
}
