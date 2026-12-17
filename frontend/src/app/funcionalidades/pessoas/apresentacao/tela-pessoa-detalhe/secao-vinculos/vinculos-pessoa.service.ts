import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../../compartilhado/mensagem-erro';
import { hojeIsoSaoPaulo } from '../../../../../compartilhado/dominio/data-sao-paulo';
import {
  EstabilidadeVinculoUseCase,
  ExcecoesVinculoUseCase,
  HistoricoVinculoUseCase,
  ValoresNaDataUseCase,
} from '../../../aplicacao/vinculos-pessoa.use-cases';
import {
  dataConsultaIso,
  estabilidadeAteHoje,
  eventosDoHistorico,
  linhasDasExcecoes,
  type AlteracaoHistorico,
  type EventoHistorico,
  type LinhaExcecao,
} from '../../../dominio/vinculos-leitura';
import { TelaPessoaDetalheService } from '../tela-pessoa-detalhe.service';

export type ConsultaNaData = {
  data: string;
  cargo: string;
  area: string;
  gestor: string;
};

const SEM_GESTOR_NOME = 'Gestor definido';
export const TEXTO_SEM_ACESSO_EXCECOES =
  'Só administradores e analistas veem as exceções.';
const FALHA_HISTORICO = 'Não deu para carregar o histórico. Tente de novo.';
const FALHA_EXCECOES = 'Não deu para carregar as exceções. Tente de novo.';

/** Falha de acesso (403) é tratada por bloco, não como erro da tela inteira. */
function ehSemAcesso(falha: unknown): boolean {
  return (falha as { status?: number } | null)?.status === 403;
}

/**
 * Leitura do vínculo atual para a aba Vínculos: faixa de estabilidade, histórico contratual,
 * exceções (motivo só ao clicar) e "Como era neste dia". Cada bloco tem o próprio erro.
 */
@Injectable()
export class VinculosPessoaService {
  private readonly historicoUseCase = inject(HistoricoVinculoUseCase);
  private readonly estabilidadeUseCase = inject(EstabilidadeVinculoUseCase);
  private readonly excecoesUseCase = inject(ExcecoesVinculoUseCase);
  private readonly naDataUseCase = inject(ValoresNaDataUseCase);
  private readonly pessoa = inject(TelaPessoaDetalheService);

  readonly carregando = signal(false);
  readonly faixaEstabilidade = signal<string | null>(null);
  readonly alteracoes = signal<AlteracaoHistorico[]>([]);
  readonly erroHistorico = signal<string | null>(null);
  readonly excecoes = signal<LinhaExcecao[]>([]);
  readonly erroExcecoes = signal<string | null>(null);
  readonly motivosVisiveis = signal<ReadonlySet<string>>(new Set());

  readonly consultaData = signal<string | null>(null);
  readonly carregandoData = signal(false);
  readonly consulta = signal<ConsultaNaData | null>(null);
  readonly erroConsulta = signal<string | null>(null);

  /** Mais novo primeiro. O nome do gestor vem do mapa da tela, que chega depois do histórico. */
  readonly eventos = computed<EventoHistorico[]>(() => {
    const nomes = this.pessoa.nomesVinculos();
    return eventosDoHistorico(
      this.alteracoes(),
      (id) => nomes.get(id) ?? SEM_GESTOR_NOME,
    );
  });

  private vinculoCarregado: string | null = null;

  /** Carrega os três blocos do vínculo. Falha de um não derruba os outros. */
  async carregar(vinculoId: string): Promise<void> {
    this.vinculoCarregado = vinculoId;
    this.carregando.set(true);
    this.erroHistorico.set(null);
    this.erroExcecoes.set(null);
    this.consulta.set(null);
    this.erroConsulta.set(null);
    this.motivosVisiveis.set(new Set());
    try {
      const [estabilidade, historico, excecoes] = await Promise.allSettled([
        this.estabilidadeUseCase.executar(vinculoId),
        this.historicoUseCase.executar(vinculoId),
        this.excecoesUseCase.executar(vinculoId),
      ]);
      if (this.vinculoCarregado !== vinculoId) return;

      // Sem estabilidade lida (403 ou falha) a faixa simplesmente não aparece.
      this.faixaEstabilidade.set(
        estabilidade.status === 'fulfilled'
          ? estabilidadeAteHoje(
              estabilidade.value.janelas,
              hojeIsoSaoPaulo(new Date()),
            )
          : null,
      );

      if (historico.status === 'fulfilled') {
        this.alteracoes.set(historico.value);
      } else {
        this.alteracoes.set([]);
        this.erroHistorico.set(
          mensagemDeErro(historico.reason, FALHA_HISTORICO),
        );
      }

      if (excecoes.status === 'fulfilled') {
        this.excecoes.set(linhasDasExcecoes(excecoes.value));
      } else {
        this.excecoes.set([]);
        this.erroExcecoes.set(
          ehSemAcesso(excecoes.reason)
            ? TEXTO_SEM_ACESSO_EXCECOES
            : mensagemDeErro(excecoes.reason, FALHA_EXCECOES),
        );
      }
    } finally {
      if (this.vinculoCarregado === vinculoId) this.carregando.set(false);
    }
  }

  alternarMotivo(excecaoId: string): void {
    const atuais = new Set(this.motivosVisiveis());
    if (atuais.has(excecaoId)) atuais.delete(excecaoId);
    else atuais.add(excecaoId);
    this.motivosVisiveis.set(atuais);
  }

  /** Consulta "Como era neste dia" para o vínculo. Data inválida não chega à API. */
  async consultarNaData(vinculoId: string, dataBr: string): Promise<void> {
    this.consultaData.set(dataBr);
    this.erroConsulta.set(null);
    const iso = dataConsultaIso(dataBr);
    if (!iso) {
      this.consulta.set(null);
      this.erroConsulta.set('Data inválida. Use dd/mm/aaaa.');
      return;
    }
    this.carregandoData.set(true);
    try {
      const valores = await this.naDataUseCase.executar(vinculoId, iso);
      const nomes = this.pessoa.nomesVinculos();
      this.consulta.set({
        data: dataBr,
        cargo: valores.cargo,
        area: valores.area ?? '—',
        gestor: valores.gestorVinculoId
          ? (nomes.get(valores.gestorVinculoId) ?? SEM_GESTOR_NOME)
          : 'Sem gestor',
      });
    } catch (falha) {
      this.consulta.set(null);
      this.erroConsulta.set(
        (falha as { status?: number } | null)?.status === 400
          ? 'Data anterior à admissão.'
          : mensagemDeErro(
              falha,
              'Não deu para consultar essa data. Tente de novo.',
            ),
      );
    } finally {
      this.carregandoData.set(false);
    }
  }
}
