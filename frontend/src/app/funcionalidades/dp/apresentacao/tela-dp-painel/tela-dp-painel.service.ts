import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { ListarAfastamentosUseCase } from '../../aplicacao/afastamentos.use-cases';
import { ListarAsosUseCase } from '../../aplicacao/asos.use-cases';
import { ListarAtivosSemAsoUseCase } from '../../aplicacao/ativos-sem-aso.use-cases';
import { ListarCatsUseCase } from '../../aplicacao/cats.use-cases';
import {
  PessoasDoDp,
  type MapaPessoasDoDp,
} from '../../aplicacao/pessoas-do-dp';
import {
  ROTULOS_PRAZO,
  type ListaAfastamentos,
} from '../../dominio/afastamento';
import {
  ROTULOS_CAUSA_ADIAMENTO,
  ROTULOS_TIPO_ASO,
  type JanelaAso,
  type ListaAsos,
} from '../../dominio/aso';
import {
  ROTULOS_MOTIVO_SEM_ASO,
  type ListaAtivosSemAso,
} from '../../dominio/ativos-sem-aso';
import type { ListaCats } from '../../dominio/cat';
import { hojeIso } from '../../dominio/data-dp';
import {
  urgenciaDoPrazo,
  type UrgenciaPrazo,
} from '../../dominio/urgencia-prazo';
import type { EstatisticaFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';

const SEM_VALOR = '—';
const PESSOA_DESCONHECIDA = 'Pessoa';
const FALHA_GERAL = 'Não foi possível carregar o painel de saúde.';

export type LinhaSemAso = {
  vinculoId: string;
  nome: string;
  cargo: string;
  motivo: string;
};

export type LinhaVencendo = {
  id: string;
  nome: string;
  cargo: string;
  tipo: string;
  vencimento: string;
  adiamento: string;
  urgencia: UrgenciaPrazo | null;
};

export type LinhaPrazo = {
  chave: string;
  nome: string;
  cargo: string;
  prazo: string;
  data: string;
  urgencia: UrgenciaPrazo;
  afastamentoId: string | null;
};

/** DP1 Painel de saúde: indicadores e listas compostos no cliente; falha de uma fonte não derruba as outras. */
@Injectable()
export class TelaDpPainelService {
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly listarSemAso = inject(ListarAtivosSemAsoUseCase);
  private readonly listarAsos = inject(ListarAsosUseCase);
  private readonly listarAfastamentos = inject(ListarAfastamentosUseCase);
  private readonly listarCats = inject(ListarCatsUseCase);
  private readonly hoje = hojeIso();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly janela = signal<JanelaAso>('30');
  readonly carregandoJanela = signal(false);

  private readonly pessoas = signal<MapaPessoasDoDp | null>(null);
  private readonly semAso = signal<ListaAtivosSemAso | null>(null);
  private readonly asos = signal<Partial<Record<JanelaAso, ListaAsos | null>>>(
    {},
  );
  private readonly afastamentosAbertos = signal<ListaAfastamentos | null>(null);
  private readonly catsAbertas = signal<ListaCats | null>(null);

  readonly fontesComFalha = computed(() => {
    const falhas: string[] = [];
    if (!this.semAso()) falhas.push('ativos sem ASO');
    if (!this.asos()['30']) falhas.push('ASO vencendo');
    if (!this.afastamentosAbertos()) falhas.push('afastamentos');
    if (!this.catsAbertas()) falhas.push('CAT');
    if (!this.pessoas()) falhas.push('nomes das pessoas');
    return falhas;
  });

  readonly estatisticas = computed<EstatisticaFolha[]>(() => {
    const contar = (lista: { length: number } | undefined): string =>
      lista ? String(lista.length) : SEM_VALOR;
    const em7 = this.asos()['7']?.itens;
    return [
      {
        valor: contar(this.asos()['30']?.itens),
        rotulo: 'ASO vencendo em 30 dias',
      },
      {
        valor: contar(em7),
        rotulo: 'ASO vencendo em 7 dias',
        destaque: (em7?.length ?? 0) > 0,
      },
      {
        valor: this.semAso() ? String(this.semAso()?.total) : SEM_VALOR,
        rotulo: 'Ativos sem ASO',
      },
      {
        valor: contar(this.afastamentosAbertos()?.itens),
        rotulo: 'Afastamentos abertos',
      },
      { valor: contar(this.catsAbertas()?.itens), rotulo: 'CAT em aberto' },
    ];
  });

  readonly linhasSemAso = computed<LinhaSemAso[] | null>(() => {
    const lista = this.semAso();
    if (!lista) return null;
    return lista.itens.map((item) => ({
      vinculoId: item.vinculoId,
      ...this.quem(item.vinculoId),
      motivo: ROTULOS_MOTIVO_SEM_ASO[item.motivo],
    }));
  });

  readonly linhasVencendo = computed<LinhaVencendo[] | null>(() => {
    const lista = this.asos()[this.janela()];
    if (!lista) return null;
    return [...lista.itens]
      .sort((a, b) =>
        (a.derive.venceEm ?? '').localeCompare(b.derive.venceEm ?? ''),
      )
      .map((aso) => {
        const venceEm = aso.derive.venceEm;
        const causa = aso.derive.causaAdiamento;
        return {
          id: aso.id,
          ...this.quem(aso.vinculoId),
          tipo: ROTULOS_TIPO_ASO[aso.tipo],
          vencimento: venceEm ? isoParaBr(venceEm) : SEM_VALOR,
          adiamento:
            aso.derive.adiadoPara && causa
              ? `Adiado para ${isoParaBr(aso.derive.adiadoPara)} (${ROTULOS_CAUSA_ADIAMENTO[causa]})`
              : '',
          urgencia: venceEm ? urgenciaDoPrazo(venceEm, this.hoje) : null,
        };
      });
  });

  readonly linhasPrazos = computed<LinhaPrazo[] | null>(() => {
    const afastamentos = this.afastamentosAbertos();
    const cats = this.catsAbertas();
    if (!afastamentos && !cats) return null;
    const dosAfastamentos = (afastamentos?.itens ?? []).flatMap(
      (afastamento) =>
        afastamento.prazo
          ? [
              this.linhaPrazo(
                'a' + afastamento.id,
                afastamento.vinculoId,
                ROTULOS_PRAZO[afastamento.prazo.codigo],
                afastamento.prazo.venceEm,
                afastamento.id,
              ),
            ]
          : [],
    );
    const dasCats = (cats?.itens ?? []).map((cat) =>
      this.linhaPrazo(
        'c' + cat.id,
        cat.vinculoId,
        'Prazo da CAT',
        cat.prazoEnvio,
        null,
      ),
    );
    return [...dosAfastamentos, ...dasCats].sort(
      (a, b) => a.urgencia.dias - b.urgencia.dias,
    );
  });

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    const [pessoas, semAso, em30, em7, afastamentos, cats] =
      await Promise.allSettled([
        this.pessoasDoDp.carregar(),
        this.listarSemAso.executar(),
        this.listarAsos.executar({ janela: '30' }),
        this.listarAsos.executar({ janela: '7' }),
        this.listarAfastamentos.executar({ estado: 'aberto' }),
        this.listarCats.executar('aberta'),
      ]);
    this.pessoas.set(valorOuNulo(pessoas));
    this.semAso.set(valorOuNulo(semAso));
    this.asos.set({ '30': valorOuNulo(em30), '7': valorOuNulo(em7) });
    this.afastamentosAbertos.set(valorOuNulo(afastamentos));
    this.catsAbertas.set(valorOuNulo(cats));
    const fontes = [semAso, em30, em7, afastamentos, cats];
    if (fontes.every((fonte) => fonte.status === 'rejected')) {
      this.erro.set(
        mensagemDeErro(
          fontes[0].status === 'rejected' ? fontes[0].reason : null,
          FALHA_GERAL,
        ),
      );
    }
    this.carregando.set(false);
  }

  async escolherJanela(valor: string): Promise<void> {
    const janela = valor as JanelaAso;
    this.janela.set(janela);
    if (this.asos()[janela] !== undefined) return;
    this.carregandoJanela.set(true);
    try {
      const lista = await this.listarAsos.executar({ janela });
      this.asos.update((atual) => ({ ...atual, [janela]: lista }));
    } catch {
      this.asos.update((atual) => ({ ...atual, [janela]: null }));
    } finally {
      this.carregandoJanela.set(false);
    }
  }

  private quem(vinculoId: string): { nome: string; cargo: string } {
    const pessoa = this.pessoas()?.porVinculo.get(vinculoId);
    return {
      nome: pessoa?.nome ?? PESSOA_DESCONHECIDA,
      cargo: pessoa?.cargo ?? '',
    };
  }

  private linhaPrazo(
    chave: string,
    vinculoId: string,
    prazo: string,
    venceEm: string,
    afastamentoId: string | null,
  ): LinhaPrazo {
    return {
      chave,
      ...this.quem(vinculoId),
      prazo,
      data: isoParaBr(venceEm),
      urgencia: urgenciaDoPrazo(venceEm, this.hoje),
      afastamentoId,
    };
  }
}

function valorOuNulo<T>(resultado: PromiseSettledResult<T>): T | null {
  return resultado.status === 'fulfilled' ? resultado.value : null;
}
