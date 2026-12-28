import { Inject, Injectable } from '@nestjs/common';
import { hojeEmSaoPaulo } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { type Relogio, RELOGIO } from './relogio';
import {
  efeitoDoDiaDo,
  pendenciasDo,
  PontoLeitura,
  saldoBancoDo,
  visaoDoVinculo,
  vinculosAtivosEm,
} from './ponto-leitura';
import { somarDias } from './regras/dias';
import { minutoDoDiaEmSaoPaulo, minutosParaHora } from './regras/hora';
import { atrasoMin, trabalhadoMin } from './regras/marcacao';
import { SituacaoDia, situacaoDoDia } from './regras/situacao';
import { JANELA_PENDENCIAS_DIAS } from './pendencias.service';

export type ItemHoje = {
  vinculoId: string;
  situacao: SituacaoDia;
  entrada: string | null;
  saidaIntervalo: string | null;
  retornoIntervalo: string | null;
  saida: string | null;
  atrasoMin: number;
  trabalhadoHojeMin: number | null;
};

export type PainelHoje = {
  data: string;
  entradas: number;
  atrasos: number;
  ausentes: number;
  emFerias: number;
  pendencias: number;
  bancoEquipeMin: number;
  itens: ItemHoje[];
};

const horaOuNula = (min: number | null): string | null =>
  min === null ? null : minutosParaHora(min);

// Painel do dia: so vinculos ativos, so ids (nomes vem de Pessoas). Consultas em lote, calculo em memoria.
@Injectable()
export class PainelHojeService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly leitura: PontoLeitura,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  hoje(escritorioId: string, empresaClienteId?: string): Promise<PainelHoje> {
    const agora = this.relogio();
    const hoje = hojeEmSaoPaulo(agora);
    const agoraMin = minutoDoDiaEmSaoPaulo(agora);
    const de = somarDias(hoje, -JANELA_PENDENCIAS_DIAS);
    const ate = somarDias(hoje, -1);
    return this.tenant.run(escritorioId, async (tx) => {
      const l = await this.leitura.carregar(
        tx,
        escritorioId,
        vinculosAtivosEm(hoje, empresaClienteId),
        hoje,
      );
      const painel: PainelHoje = {
        data: hoje,
        entradas: 0,
        atrasos: 0,
        ausentes: 0,
        emFerias: 0,
        pendencias: 0,
        bancoEquipeMin: 0,
        itens: [],
      };
      for (const v of l.vinculos) {
        const vis = visaoDoVinculo(l, v);
        const m = vis.marcacoes.get(hoje) ?? null;
        const efeito = efeitoDoDiaDo(vis, hoje);
        const abonado = efeito.diaAbonado;
        const atraso = m
          ? atrasoMin(m.entrada, vis.jornada.entradaPrevistaMin, efeito)
          : 0;
        const situacao = situacaoDoDia(
          m ? m.entrada : null,
          atraso,
          hoje,
          vis.jornada,
          vis.ctx,
          abonado,
        );
        const item: ItemHoje = {
          vinculoId: v.id,
          situacao,
          entrada: m ? minutosParaHora(m.entrada) : null,
          saidaIntervalo: horaOuNula(m ? m.saidaIntervalo : null),
          retornoIntervalo: m ? horaOuNula(m.retornoIntervalo) : null,
          saida: m ? horaOuNula(m.saida) : null,
          atrasoMin: atraso,
          trabalhadoHojeMin: m ? trabalhadoMin(m, agoraMin) : null,
        };
        painel.itens.push(item);
        if (m) painel.entradas += 1;
        if (situacao === 'ATRASADO') painel.atrasos += 1;
        if (situacao === 'AUSENTE') painel.ausentes += 1;
        if (situacao === 'EM_FERIAS') painel.emFerias += 1;
        painel.pendencias += pendenciasDo(vis, de, ate).length;
        painel.bancoEquipeMin += saldoBancoDo(vis, hoje);
      }
      return painel;
    });
  }
}
