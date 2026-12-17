import { Inject, Injectable, Logger } from '@nestjs/common';
import { type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { hojeEmSaoPaulo } from '../comum/datas';
import { iniciais } from '../comum/iniciais';
import { PedidosAusenciaService } from '../ferias/pedidos-ausencia.service';
import { ResumoAusenciasService } from '../ferias/resumo-ausencias.service';
import {
  type CustoEscritorio,
  IndicadoresFolhaService,
} from '../folha/indicadores-folha.service';
import { obrigacoesDoMesDoEscritorio } from '../folha/obrigacoes-tabela';
import { LembretesService } from '../lembretes/lembretes.service';
import { ResumoFolhaService } from '../folha/resumo-folha.service';
import { ModulosService } from '../modulos/modulos.service';
import { type ItemHoje, PainelHojeService } from '../ponto/painel-hoje.service';
import { PendenciasService } from '../ponto/pendencias.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { VinculosLeituraService } from '../pessoas/vinculos-leitura.service';
import { type Relogio, RELOGIO } from '../pessoas/relogio';

// Quantos itens entram em cada lista do inicio (pedidos e pendencias). Chegadas: todas as de hoje.
export const LIMITE_LISTAS_INICIO = 10;

export type InicioDto = Awaited<ReturnType<InicioService['inicio']>>;

const logger = new Logger('InicioService');

// Tela inicial: agrega services dos modulos. Modulo desligado = campo null (ou lista vazia), sem erro.
@Injectable()
export class InicioService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly painelHoje: PainelHojeService,
    private readonly pendencias: PendenciasService,
    private readonly resumoAusencias: ResumoAusenciasService,
    private readonly pedidos: PedidosAusenciaService,
    private readonly lembretes: LembretesService,
    private readonly leitura: VinculosLeituraService,
    private readonly indicadoresFolha: IndicadoresFolhaService,
    private readonly resumoFolha: ResumoFolhaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async inicio(
    escritorioId: string,
    usuarioId: string,
    papel: UsuarioAutenticado['papel'],
  ) {
    const data = hojeEmSaoPaulo(this.relogio());
    const { ligados, obrigacoes } = await this.tenant.run(
      escritorioId,
      async (tx) => {
        // Modulos efetivos DO USUARIO: sem FOLHA liberada para ele, folha e custo ficam null.
        const efetivos = await this.modulos.ativosDoUsuario(tx, {
          escritorioId,
          usuarioId,
          papel,
        });
        const ligados = {
          ponto: efetivos.includes('PONTO'),
          ferias: efetivos.includes('FERIAS'),
          folha: efetivos.includes('FOLHA'),
        };
        const obrigacoes = ligados.folha
          ? await obrigacoesDoMesDoEscritorio(tx, escritorioId, data)
          : null;
        return { ligados, obrigacoes };
      },
    );
    // Custo e dinheiro: so ADMIN, e so com FOLHA ligada. ANALISTA nem consulta as tabelas.
    const custo =
      ligados.folha && papel === 'ADMIN'
        ? await this.custoSeguro(escritorioId, usuarioId, data)
        : null;

    const dia = ligados.ponto ? await this.painelHoje.hoje(escritorioId) : null;
    const chegadasBrutas = (dia?.itens ?? [])
      .filter((i) => i.entrada !== null)
      .sort(
        (a, b) =>
          (a.entrada ?? '').localeCompare(b.entrada ?? '') ||
          a.vinculoId.localeCompare(b.vinculoId),
      );
    const pendenciasBrutas = ligados.ponto
      ? (await this.pendencias.pendencias(escritorioId)).filter(
          (p) => !p.lembrado,
        )
      : [];
    const pedidosBrutos = ligados.ferias
      ? (
          await this.pedidos.listar(
            escritorioId,
            usuarioId,
            { situacao: 'PEDIDA' },
            LIMITE_LISTAS_INICIO,
          )
        ).itens
      : [];
    const resumoFerias = ligados.ferias
      ? await this.resumoAusencias.resumo(escritorioId, {})
      : null;
    const lembretes = await this.lembretes.resumo(escritorioId);
    const folha = ligados.folha
      ? await this.resumoFolha.resumoPorEmpresa(escritorioId, data)
      : null;

    const pedidosTop = pedidosBrutos.slice(0, LIMITE_LISTAS_INICIO);
    const pendenciasTop = pendenciasBrutas.slice(0, LIMITE_LISTAS_INICIO);

    // Nomes em lote, so para quem entra na resposta (depois de todos os limites).
    const nomes = await this.tenant.run(escritorioId, (tx) =>
      this.leitura.nomesDeVinculos(tx, escritorioId, [
        ...chegadasBrutas.map((i) => i.vinculoId),
        ...pedidosTop.map((p) => p.vinculoId),
        ...pendenciasTop.map((p) => p.vinculoId),
      ]),
    );
    const nomeDe = (vinculoId: string) => nomes.get(vinculoId)?.nome ?? '';

    return {
      data,
      naEmpresa: dia
        ? { presentes: dia.entradas, total: dia.itens.length }
        : null,
      atrasos: dia ? dia.atrasos : null,
      ausentes: dia ? dia.ausentes : null,
      pedidos: resumoFerias ? resumoFerias.pedidos : null,
      chegadas: chegadasBrutas.map((i) => chegadaDe(i, nomeDe(i.vinculoId))),
      pedidosPendentes: pedidosTop.map((p) => ({
        id: p.id,
        vinculoId: p.vinculoId,
        nome: nomeDe(p.vinculoId),
        tipo: p.tipo,
        inicio: p.inicio,
        fim: p.fim,
        dias: p.dias,
        motivo: p.observacao,
      })),
      pendenciasPonto: pendenciasTop.map((p) => ({
        vinculoId: p.vinculoId,
        nome: nomeDe(p.vinculoId),
        dia: p.dia,
        descricao: p.semRegistro ? 'Sem registro' : 'Entrada sem saída',
      })),
      lembretes,
      custo,
      folha,
      obrigacoes,
    };
  }
  // Falha no calculo do custo nao derruba o Inicio: devolve null e registra o erro.
  private async custoSeguro(
    escritorioId: string,
    usuarioId: string,
    data: string,
  ): Promise<CustoEscritorio | null> {
    try {
      return await this.tenant.run(
        escritorioId,
        (tx) =>
          this.indicadoresFolha.custoDoEscritorio(
            tx,
            { escritorioId, usuarioId },
            data,
          ),
        { usuarioId },
      );
    } catch (erro) {
      logger.error(
        'custo do Inicio indisponivel',
        erro instanceof Error ? erro.stack : String(erro),
      );
      return null;
    }
  }
}

function chegadaDe(i: ItemHoje, nome: string) {
  return {
    vinculoId: i.vinculoId,
    nome,
    iniciais: iniciais(nome),
    entrada: i.entrada,
    atrasado: i.situacao === 'ATRASADO',
  };
}
