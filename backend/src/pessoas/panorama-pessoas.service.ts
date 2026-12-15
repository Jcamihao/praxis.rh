import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { SITUACOES_QUE_OCUPAM } from '../ferias/regras';
import { SaldoFeriasService } from '../ferias/saldo-ferias.service';
import { AfastamentosService } from '../dp/afastamentos.service';
import { MarcacoesService } from '../ponto/marcacoes.service';
import { hojeEmSaoPaulo } from '../comum/datas';
import { ModulosService } from '../modulos/modulos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  type DetalhePessoa,
  PessoasCadastroService,
} from './pessoas-cadastro.service';
import { type Relogio, RELOGIO } from './relogio';

type Tx = Prisma.TransactionClient;

// Perfil 360 (item 15, onda 2): GET /pessoas/:id/panorama = o detalhe do cadastro (mesma
// auditoria LEU de Pessoa, mesmo 404) + um bloco por vinculo (P1). Modulo desligado ou
// bloco que nao se aplica ao vinculo = null, nunca erro (padrao do painel de pessoas).
// Holerites ficaram fora por motivo tecnico: FolhaModule importa PessoasModule, importar
// de volta e ciclo (registrado no contrato).

export type BlocoPonto = {
  referencia: string;
  trabalhadoMin: number;
  saldoMesMin: number;
  // Sempre o banco de horas de HOJE (mesma semantica do GET /ponto/:vinculoId, que
  // tambem mostra o saldo do mes pedido com banco corrente).
  saldoBancoMin: number;
  qtdPendencias: number;
};

export type BlocoFerias = {
  saldoDias: number;
  emFerias: boolean;
  // Pedidos de ausencia aguardando aceite de QUALQUER tipo (atestado/licenca inclusos),
  // mesma conta do resumo de ferias.
  pedidosPendentes: number;
};

export type BlocoAfastamentos = {
  abertos: {
    id: string;
    especie: string;
    inicio: string;
    fim: string | null;
    alertaCat: boolean;
  }[];
  ilegiveis: number;
};

export type PanoramaVinculo = {
  vinculoId: string;
  empresaClienteId: string;
  ponto: BlocoPonto | null;
  ferias: BlocoFerias | null;
  afastamentos: BlocoAfastamentos | null;
};

export type PanoramaPessoas = {
  data: string;
  porVinculo: PanoramaVinculo[];
};

type BaseTx = {
  modulos: { ponto: boolean; ferias: boolean; dp: boolean };
  saldos: Map<string, number>;
  emFerias: Set<string>;
  pedidosPendentes: Map<string, number>;
  afastamentos: Map<string, BlocoAfastamentos>;
};

@Injectable()
export class PanoramaPessoasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly cadastro: PessoasCadastroService,
    private readonly saldoFerias: SaldoFeriasService,
    private readonly afastamentos: AfastamentosService,
    private readonly marcacoes: MarcacoesService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async panorama(
    escritorioId: string,
    usuarioId: string,
    pessoaId: string,
    mes?: string,
  ): Promise<DetalhePessoa & { panorama: PanoramaPessoas }> {
    // P4: sem papel extra — quem le o cadastro le o panorama. O obter faz o LEU de Pessoa
    // e o 404; o panorama nao grava auditoria propria alem das que os services reusados ja
    // fazem no caminho deles.
    const detalhe = await this.cadastro.obter(
      escritorioId,
      usuarioId,
      pessoaId,
    );
    const hoje = hojeEmSaoPaulo(this.relogio());
    const referencia = mes ?? hoje.slice(0, 7);
    const ativos = detalhe.vinculos.filter((v) => v.situacao === 'ATIVO');
    // usuarioId no run: o listar de afastamentos audita LEU, e a RLS de Auditoria exige o
    // app.usuario_id do contexto.
    const base = await this.tenant.run(
      escritorioId,
      (tx) =>
        this.carregarBase(tx, escritorioId, usuarioId, hoje, detalhe, ativos),
      { usuarioId },
    );

    const porVinculo: PanoramaVinculo[] = [];
    for (const v of detalhe.vinculos) {
      const ehAtivo = v.situacao === 'ATIVO';
      const ponto =
        base.modulos.ponto && ehAtivo
          ? await this.blocoPonto(escritorioId, v.id, referencia)
          : null;
      porVinculo.push({
        vinculoId: v.id,
        empresaClienteId: v.empresaClienteId,
        ponto,
        ferias:
          base.modulos.ferias && ehAtivo
            ? {
                saldoDias: base.saldos.get(v.id) ?? 0,
                emFerias: base.emFerias.has(v.id),
                pedidosPendentes: base.pedidosPendentes.get(v.id) ?? 0,
              }
            : null,
        // P3: afastamento aberto interessa tambem em vinculo encerrado.
        afastamentos: base.modulos.dp
          ? (base.afastamentos.get(v.id) ?? { abertos: [], ilegiveis: 0 })
          : null,
      });
    }
    return { ...detalhe, panorama: { data: hoje, porVinculo } };
  }

  // P2: so totais. As marcacoes do mes (MarcacaoDto[]) nao sobem nunca — quem quer o dia
  // a dia chama GET /ponto/:vinculoId. O mes chega engessado pelo DTO (mes 01-12) e o
  // vinculo veio do detalhe; erro do ponto (ex.: marcacao que nao decifra) sobe junto,
  // de proposito: o panorama nao esconde 500 atras de bloco null.
  private async blocoPonto(
    escritorioId: string,
    vinculoId: string,
    referencia: string,
  ): Promise<BlocoPonto> {
    const vis = await this.marcacoes.mes(escritorioId, vinculoId, referencia);
    return {
      referencia,
      trabalhadoMin: vis.trabalhadoMin,
      saldoMesMin: vis.saldoMesMin,
      saldoBancoMin: vis.saldoBancoMin,
      qtdPendencias: vis.pendencias.length,
    };
  }

  // Saldos/ferias/pedidos saem em lote numa passada. Afastamentos: uma listar() por
  // vinculo (o service de DP nao tem variante em lote) — N+1 com N = vinculos da pessoa,
  // tipicamente 1-3; se algum dia uma pessoa tiver dezenas, o DP precisa de um listar em
  // lote ANTES de subir esse N (o timeout do tenant.run e de 5s). Ponto idem: um mes()
  // por vinculo ativo, cada um na sua tx.
  private async carregarBase(
    tx: Tx,
    escritorioId: string,
    usuarioId: string,
    hoje: string,
    detalhe: DetalhePessoa,
    ativos: DetalhePessoa['vinculos'],
  ): Promise<BaseTx> {
    const modulos = {
      ponto: await this.modulos.estaAtivo(tx, escritorioId, 'PONTO'),
      ferias: await this.modulos.estaAtivo(tx, escritorioId, 'FERIAS'),
      dp: await this.modulos.estaAtivo(tx, escritorioId, 'DP'),
    };
    const idsAtivos = ativos.map((v) => v.id);
    const hojeData = new Date(`${hoje}T00:00:00Z`);

    const saldos = modulos.ferias
      ? await this.saldoFerias.saldosEmLote(
          tx,
          escritorioId,
          ativos.map((v) => ({ id: v.id, dataAdmissao: v.dataAdmissao })),
          hoje,
        )
      : new Map<string, number>();

    let emFerias = new Set<string>();
    const pedidosPendentes = new Map<string, number>();
    if (modulos.ferias && idsAtivos.length > 0) {
      const [feriando, pedidos] = await Promise.all([
        tx.ausencia.findMany({
          where: {
            escritorioId,
            vinculoId: { in: idsAtivos },
            tipo: 'FERIAS',
            situacao: { in: SITUACOES_QUE_OCUPAM },
            inicio: { lte: hojeData },
            fim: { gte: hojeData },
          },
          select: { vinculoId: true },
        }),
        tx.ausencia.findMany({
          where: {
            escritorioId,
            vinculoId: { in: idsAtivos },
            origem: 'PEDIDO',
            situacao: 'PEDIDA',
          },
          select: { vinculoId: true },
        }),
      ]);
      emFerias = new Set(feriando.map((a) => a.vinculoId));
      for (const p of pedidos) {
        pedidosPendentes.set(
          p.vinculoId,
          (pedidosPendentes.get(p.vinculoId) ?? 0) + 1,
        );
      }
    }

    const afastamentos = new Map<string, BlocoAfastamentos>();
    if (modulos.dp) {
      for (const v of detalhe.vinculos) {
        const lista = await this.afastamentos.listar(
          tx,
          { escritorioId, usuarioId },
          { vinculoId: v.id, estado: 'aberto' },
        );
        afastamentos.set(v.id, {
          abertos: lista.itens.map((a) => ({
            id: a.id,
            especie: a.especie,
            inicio: a.inicio,
            fim: a.fim,
            alertaCat: a.alertaCat,
          })),
          ilegiveis: lista.ilegiveis,
        });
      }
    }
    return { modulos, saldos, emFerias, pedidosPendentes, afastamentos };
  }
}
