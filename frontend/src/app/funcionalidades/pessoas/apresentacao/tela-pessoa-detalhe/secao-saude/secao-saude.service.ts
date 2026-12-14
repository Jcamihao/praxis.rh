import { computed, inject, Injectable, signal } from '@angular/core';
import { isoParaBr } from '../../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../../compartilhado/mensagem-erro';
import { ListarAfastamentosUseCase } from '../../../../dp/aplicacao/afastamentos.use-cases';
import { ListarAsosUseCase } from '../../../../dp/aplicacao/asos.use-cases';
import { ListarCatsUseCase } from '../../../../dp/aplicacao/cats.use-cases';
import {
  ROTULOS_ESPECIE,
  rotuloEstadoAfastamento,
  type AfastamentoDto,
} from '../../../../dp/dominio/afastamento';
import {
  ROTULOS_RESULTADO_ASO,
  ROTULOS_TIPO_ASO,
  type AsoListaItem,
  type ResultadoAso,
} from '../../../../dp/dominio/aso';
import {
  ROTULOS_TIPO_CAT,
  ocorrenciaDaCat,
  rotuloEstadoCat,
  type CatDto,
} from '../../../../dp/dominio/cat';

export type LinhaAfastamentoPessoa = {
  id: string;
  especie: string;
  periodo: string;
  rotuloEstado: string;
  aberto: boolean;
};

export type LinhaAsoPessoa = {
  id: string;
  tipo: string;
  realizadaEm: string;
  validade: string;
  resultado: ResultadoAso;
  rotuloResultado: string;
};

export type LinhaCatPessoa = {
  id: string;
  tipo: string;
  ocorrencia: string;
  rotuloEstado: string;
  enviada: boolean;
};

const SEM_VALOR = '—';
const FALHA_CARREGAR =
  'Não deu para carregar a saúde da pessoa. Tente de novo.';

/** Aba "Saúde e afastamentos": ASO, afastamentos e CAT do vínculo, só leitura. */
@Injectable()
export class SecaoSaudeService {
  private readonly listarAsos = inject(ListarAsosUseCase);
  private readonly listarAfastamentos = inject(ListarAfastamentosUseCase);
  private readonly listarCats = inject(ListarCatsUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly ilegiveis = signal(0);
  private readonly asos = signal<AsoListaItem[]>([]);
  private readonly afastamentos = signal<AfastamentoDto[]>([]);
  private readonly cats = signal<CatDto[]>([]);

  /** ASO corrigido fica guardado no servidor; a pessoa vê só o registro que vale, do mais recente ao mais antigo. */
  readonly linhasAso = computed<LinhaAsoPessoa[]>(() =>
    this.asos()
      .filter((aso) => !aso.corrigida)
      .sort((a, b) => b.realizadaEm.localeCompare(a.realizadaEm))
      .map((aso) => ({
        id: aso.id,
        tipo: ROTULOS_TIPO_ASO[aso.tipo],
        realizadaEm: isoParaBr(aso.realizadaEm),
        validade: aso.derive.venceEm
          ? isoParaBr(aso.derive.venceEm)
          : SEM_VALOR,
        resultado: aso.resultado,
        rotuloResultado: ROTULOS_RESULTADO_ASO[aso.resultado],
      })),
  );

  readonly linhasAfastamento = computed<LinhaAfastamentoPessoa[]>(() =>
    [...this.afastamentos()]
      .sort((a, b) => b.inicio.localeCompare(a.inicio))
      .map((a) => ({
        id: a.id,
        especie: ROTULOS_ESPECIE[a.especie],
        periodo: a.fim
          ? `${isoParaBr(a.inicio)} a ${isoParaBr(a.fim)}`
          : `Desde ${isoParaBr(a.inicio)}`,
        rotuloEstado: rotuloEstadoAfastamento(a.fim),
        aberto: a.fim === null,
      })),
  );

  readonly linhasCat = computed<LinhaCatPessoa[]>(() =>
    [...this.cats()]
      .sort((a, b) => b.ocorridoEm.localeCompare(a.ocorridoEm))
      .map((cat) => ({
        id: cat.id,
        tipo: ROTULOS_TIPO_CAT[cat.tipo],
        ocorrencia: ocorrenciaDaCat(cat.ocorridoEm),
        rotuloEstado: rotuloEstadoCat(cat),
        enviada: cat.enviadoEm !== null,
      })),
  );

  async carregar(vinculoId: string): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const [asos, afastamentos, cats] = await Promise.all([
        this.listarAsos.executar({ vinculoId }),
        this.listarAfastamentos.executar({ vinculoId }),
        this.listarCats.executar(),
      ]);
      this.asos.set(asos.itens);
      this.afastamentos.set(afastamentos.itens);
      this.cats.set(cats.itens.filter((cat) => cat.vinculoId === vinculoId));
      this.ilegiveis.set(
        asos.ilegiveis + afastamentos.ilegiveis + cats.ilegiveis,
      );
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }
}
