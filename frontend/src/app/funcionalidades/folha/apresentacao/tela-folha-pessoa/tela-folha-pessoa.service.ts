import { computed, inject, Injectable, signal } from '@angular/core';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { traduzirMensagemServidor } from '../../../../compartilhado/mensagem-servidor';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { ListarConvencoesFolhaUseCase } from '../../aplicacao/convencoes-folha.use-cases';
import {
  GerarMestreFolhaUseCase,
  GravarMestreFolhaUseCase,
  ObterMestreFolhaUseCase,
} from '../../aplicacao/mestre-folha.use-cases';
import type { ConvencaoFolha } from '../../dominio/convencao-folha';
import { reais } from '../../dominio/folha';
import {
  FALTANDO_MESTRE_INFORMACAO,
  FORMULARIO_FOLHA_VAZIO,
  formularioDoMestre,
  montarGravacao,
  type CampoTextoFolhaPessoa,
  type DependenteFolha,
  type FaltandoMestre,
  type FormularioFolhaPessoa,
  type MestreFolha,
  type TipoPensao,
} from '../../dominio/mestre-folha';
import { tetoDasPartes } from '../../dominio/teto-he';
import { mensagemDeGravacao } from '../mensagem-gravacao';

export type LinhaDependente = {
  nome: string;
  cpf: string;
  tags: string[];
  vigencia: string;
};
export type LinhaSalario = { valor: string; desde: string; atual: boolean };
export type ErroDeCampo = { campo: string; texto: string };

/** Campos que mostram erro junto de si; os demais erros vão para o aviso rosa. */
const CAMPOS_COM_ERRO = ['cbo', 'tetoHeMensalMinutos'];
const CBO_INVALIDO = 'CBO inválido. Confira os 6 números.';

/** Folha da pessoa (F5 e A2): mestre por vínculo. Salvar grava tudo de uma vez; o recibo do backend substitui a tela. */
@Injectable()
export class TelaFolhaPessoaService {
  private readonly obterMestre = inject(ObterMestreFolhaUseCase);
  private readonly gravarMestre = inject(GravarMestreFolhaUseCase);
  private readonly gerarMestre = inject(GerarMestreFolhaUseCase);
  private readonly listarConvencoes = inject(ListarConvencoesFolhaUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly mestre = signal<MestreFolha | null>(null);
  readonly formulario = signal<FormularioFolhaPessoa>(FORMULARIO_FOLHA_VAZIO);
  readonly convencoes = signal<ConvencaoFolha[]>([]);
  readonly salvando = signal(false);
  readonly erroGravacao = signal<string | null>(null);
  readonly erroCampo = signal<ErroDeCampo | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly gerando = signal(false);
  readonly pedindoCbo = signal(false);
  readonly cboParaGerar = signal('');
  readonly preencherDoZeroAberto = signal(false);
  /** Verdadeiro logo após o mestre ser gerado nesta sessão: as seções que vieram da admissão levam o selo. */
  readonly veioDaAdmissao = signal(false);
  /** O que o recibo de geração marcou como pendente (A2 "Falta preencher"). Só nesta sessão: o GET não devolve faltando. */
  readonly faltando = signal<FaltandoMestre[]>([]);

  readonly semMestre = computed(() => this.mestre() === null);
  readonly linhasFaltando = computed(() =>
    this.faltando()
      .map((codigo) => FALTANDO_MESTRE_INFORMACAO[codigo])
      .filter((item): item is { rotulo: string; dica: string } =>
        Boolean(item),
      ),
  );
  readonly historico = computed<LinhaSalario[]>(() =>
    [...(this.mestre()?.salarios ?? [])].reverse().map((s) => ({
      valor: reais(s.valorCentavos),
      desde: isoParaBr(s.desde),
      atual: s.ate === null,
    })),
  );
  readonly dependentes = computed<LinhaDependente[]>(() =>
    (this.mestre()?.dependentes ?? []).map(linhaDependente),
  );
  readonly mostrarSeloDependentes = computed(
    () => this.veioDaAdmissao() && this.dependentes().length > 0,
  );
  readonly mostrarSeloBancos = computed(
    () => this.veioDaAdmissao() && Boolean(this.mestre()?.dadosBancarios),
  );

  private vinculoId = '';
  private empresaClienteId = '';

  async carregar(vinculoId: string, empresaClienteId: string): Promise<void> {
    this.vinculoId = vinculoId;
    this.empresaClienteId = empresaClienteId;
    this.carregando.set(true);
    this.erro.set(null);
    this.faltando.set([]);
    try {
      const [mestre, convencoes] = await Promise.all([
        this.obterMestre.executar(vinculoId),
        this.listarConvencoes.executar(empresaClienteId),
      ]);
      this.convencoes.set(convencoes);
      this.receber(mestre);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar a folha da pessoa.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  definir(campo: CampoTextoFolhaPessoa, valor: string): void {
    this.formulario.update((f) => ({ ...f, [campo]: valor }));
  }

  definirPensao(tipo: TipoPensao): void {
    this.formulario.update((f) => ({ ...f, pensao: tipo, pensaoValor: '' }));
  }

  definirBancoDeHoras(ligado: boolean): void {
    this.formulario.update((f) => ({ ...f, usaBancoDeHoras: ligado }));
  }

  /** Texto do erro de um campo, ou null. O erro fica até a próxima tentativa de salvar ou gerar. */
  erroDoCampo(campo: string): string | null {
    const erro = this.erroCampo();
    return erro?.campo === campo ? erro.texto : null;
  }

  definirCboParaGerar(valor: string): void {
    this.cboParaGerar.set(valor);
  }

  abrirFormularioVazio(): void {
    this.preencherDoZeroAberto.set(true);
  }

  /** A2: gera o mestre a partir da admissão. Sem admissão o backend gera só com o CBO (não é erro). */
  async gerarMestreDaAdmissao(): Promise<void> {
    const cbo = this.cboParaGerar().trim();
    this.erroCampo.set(null);
    this.erroGravacao.set(null);
    if (!/^\d{6}$/.test(cbo)) {
      this.erroCampo.set({ campo: 'cbo', texto: CBO_INVALIDO });
      return;
    }
    this.gerando.set(true);
    try {
      const gerado = await this.gerarMestre.executar(this.vinculoId, cbo);
      this.receber(gerado);
      this.faltando.set(gerado.faltando ?? []);
      this.veioDaAdmissao.set(true);
      this.pedindoCbo.set(false);
    } catch (falha) {
      this.registrarFalha(falha, 'Não foi possível gerar o mestre de folha.');
      if ((falha as Partial<ErroApi>).status === 409) {
        await this.carregar(this.vinculoId, this.empresaClienteId);
      }
    } finally {
      this.gerando.set(false);
    }
  }

  async gravar(): Promise<void> {
    this.erroCampo.set(null);
    const teto = tetoDasPartes({
      horas: this.formulario().tetoHoras,
      minutos: this.formulario().tetoMinutos,
    });
    if (!teto.ok) {
      this.erroCampo.set({ campo: 'tetoHeMensalMinutos', texto: teto.erro });
      return;
    }
    const resultado = montarGravacao(this.formulario());
    if (!resultado.ok) {
      this.erroGravacao.set(resultado.erro);
      return;
    }
    this.salvando.set(true);
    this.erroGravacao.set(null);
    this.aviso.set(null);
    try {
      const recibo = await this.gravarMestre.executar(
        this.vinculoId,
        resultado.valor,
      );
      this.receber(recibo);
      this.faltando.set([]);
      this.aviso.set('Folha da pessoa salva.');
    } catch (falha) {
      this.registrarFalha(falha, 'Não foi possível salvar a folha da pessoa.');
    } finally {
      this.salvando.set(false);
    }
  }

  /** Erro do servidor: o que o mapa conhece vai para o campo (ou o aviso); o resto segue o padrão da tela. */
  private registrarFalha(falha: unknown, padrao: string): void {
    const erro = falha as Partial<ErroApi> | null;
    const traduzida = erro?.mensagem
      ? traduzirMensagemServidor(erro.mensagem)
      : null;
    if (traduzida?.campo && CAMPOS_COM_ERRO.includes(traduzida.campo)) {
      this.erroCampo.set({ campo: traduzida.campo, texto: traduzida.frase });
      return;
    }
    this.erroGravacao.set(
      traduzida ? traduzida.frase : mensagemDeGravacao(falha, padrao),
    );
  }

  private receber(mestre: MestreFolha | null): void {
    this.mestre.set(mestre);
    if (mestre) this.formulario.set(formularioDoMestre(mestre));
  }
}

function linhaDependente(d: DependenteFolha): LinhaDependente {
  const tags = [
    d.paraIrrf && 'IRRF',
    d.paraSalarioFamilia && 'Salário-família',
  ].filter((t): t is string => Boolean(t));
  const inicio = isoParaBr(d.desde);
  return {
    nome: d.nome,
    cpf: `***.${d.cpf.slice(3, 6)}.${d.cpf.slice(6, 9)}-**`,
    tags,
    vigencia: d.ate ? `De ${inicio} a ${isoParaBr(d.ate)}` : `Desde ${inicio}`,
  };
}
