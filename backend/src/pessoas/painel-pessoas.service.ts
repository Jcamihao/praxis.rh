import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { hojeEmSaoPaulo } from '../comum/datas';
import { BancoHorasService } from '../ponto/banco-horas.service';
import { type ItemHoje, PainelHojeService } from '../ponto/painel-hoje.service';
import { ModulosService } from '../modulos/modulos.service';
import { SaldoFeriasService } from '../ferias/saldo-ferias.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PainelPessoasDto } from './dto';
import {
  agruparAreas,
  contadores,
  filtrarPainel,
  LinhaPainel,
  ModulosLigados,
  situacaoDaLinha,
} from './painel-regras';
import { type Relogio, RELOGIO } from './relogio';
import {
  VinculoAtivo,
  VinculosLeituraService,
} from './vinculos-leitura.service';

type Tx = Prisma.TransactionClient;

type BasePainel = {
  modulos: ModulosLigados;
  ativos: VinculoAtivo[];
  nomes: Map<string, { pessoaId: string; nome: string }>;
  saldos: Map<string, number> | null;
};

// Painel de pessoas: quem esta ativo hoje, com situacao do dia, saldos e area. Reusa os services de
// Ponto e Ferias; com o modulo desligado o campo vem null (nao erro).
@Injectable()
export class PainelPessoasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
    private readonly leitura: VinculosLeituraService,
    private readonly painelHoje: PainelHojeService,
    private readonly bancoHoras: BancoHorasService,
    private readonly saldoFerias: SaldoFeriasService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async painel(escritorioId: string, consulta: PainelPessoasDto) {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const empresa = consulta.empresaClienteId;
    const base = await this.tenant.run(escritorioId, (tx) =>
      this.carregarBase(tx, escritorioId, hoje, empresa),
    );
    const diaPorVinculo = new Map<string, ItemHoje>();
    const bancoPorVinculo = new Map<string, number>();
    if (base.modulos.ponto) {
      const dia = await this.painelHoje.hoje(escritorioId, empresa);
      for (const i of dia.itens) diaPorVinculo.set(i.vinculoId, i);
      const equipe = await this.bancoHoras.equipe(escritorioId, empresa);
      for (const i of equipe.itens)
        bancoPorVinculo.set(i.vinculoId, i.saldoMin);
    }
    const linhas = base.ativos.map((v) =>
      this.linhaDe(v, base, diaPorVinculo, bancoPorVinculo),
    );
    return {
      data: hoje,
      contadores: contadores(linhas, base.modulos),
      areas: agruparAreas(
        filtrarPainel(
          linhas,
          consulta.situacao ?? 'TODOS',
          consulta.busca ?? '',
        ),
        base.modulos,
      ),
    };
  }

  // Tudo que vem do banco num so contexto: modulos, vinculos (teto antes de decifrar), nomes, saldos.
  private async carregarBase(
    tx: Tx,
    escritorioId: string,
    hoje: string,
    empresa: string | undefined,
  ): Promise<BasePainel> {
    if (empresa !== undefined) {
      const achada = await tx.empresaCliente.findFirst({
        where: { id: empresa, escritorioId },
        select: { id: true },
      });
      if (!achada) throw new NotFoundException('nao encontrado');
    }
    const modulos: ModulosLigados = {
      ponto: await this.modulos.estaAtivo(tx, escritorioId, 'PONTO'),
      ferias: await this.modulos.estaAtivo(tx, escritorioId, 'FERIAS'),
    };
    const ativos = await this.leitura.ativos(tx, escritorioId, hoje, empresa);
    const ids = [
      ...ativos.map((v) => v.id),
      ...ativos.flatMap((v) => (v.gestorVinculoId ? [v.gestorVinculoId] : [])),
    ];
    const nomes = await this.leitura.nomesDeVinculos(tx, escritorioId, ids);
    const saldos = modulos.ferias
      ? await this.saldoFerias.saldosEmLote(tx, escritorioId, ativos, hoje)
      : null;
    return { modulos, ativos, nomes, saldos };
  }

  private linhaDe(
    v: VinculoAtivo,
    base: BasePainel,
    dias: Map<string, ItemHoje>,
    banco: Map<string, number>,
  ): LinhaPainel {
    const dia = dias.get(v.id);
    const nomeDe = (vinculoId: string) => base.nomes.get(vinculoId)?.nome ?? '';
    return {
      vinculoId: v.id,
      pessoaId: v.pessoaId,
      nome: nomeDe(v.id),
      cargo: v.cargo,
      area: v.area,
      dataAdmissao: v.dataAdmissao,
      gestor: v.gestorVinculoId
        ? { vinculoId: v.gestorVinculoId, nome: nomeDe(v.gestorVinculoId) }
        : null,
      situacaoDia: base.modulos.ponto
        ? situacaoDaLinha(dia?.situacao ?? null)
        : null,
      entrada: base.modulos.ponto ? (dia?.entrada ?? null) : null,
      atrasoMin: base.modulos.ponto ? (dia?.atrasoMin ?? 0) : null,
      saldoFeriasDias: base.saldos ? (base.saldos.get(v.id) ?? 0) : null,
      bancoHorasMin: base.modulos.ponto ? (banco.get(v.id) ?? 0) : null,
    };
  }
}
