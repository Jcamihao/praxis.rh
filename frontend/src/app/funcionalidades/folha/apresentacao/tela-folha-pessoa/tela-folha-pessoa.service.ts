import { computed, inject, Injectable, signal } from '@angular/core';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarConvencoesFolhaUseCase } from '../../aplicacao/convencoes-folha.use-cases';
import {
  GravarMestreFolhaUseCase,
  ObterMestreFolhaUseCase,
} from '../../aplicacao/mestre-folha.use-cases';
import type { ConvencaoFolha } from '../../dominio/convencao-folha';
import { reais } from '../../dominio/folha';
import {
  FORMULARIO_FOLHA_VAZIO,
  formularioDoMestre,
  montarGravacao,
  type CampoTextoFolhaPessoa,
  type DependenteFolha,
  type FormularioFolhaPessoa,
  type MestreFolha,
  type TipoPensao,
} from '../../dominio/mestre-folha';
import { mensagemDeGravacao } from '../mensagem-gravacao';

export type LinhaDependente = {
  nome: string;
  cpf: string;
  tags: string[];
  vigencia: string;
};
export type LinhaSalario = { valor: string; desde: string; atual: boolean };

/** Folha da pessoa (F5): mestre por vínculo. Salvar grava tudo de uma vez; o recibo do backend substitui a tela. */
@Injectable()
export class TelaFolhaPessoaService {
  private readonly obterMestre = inject(ObterMestreFolhaUseCase);
  private readonly gravarMestre = inject(GravarMestreFolhaUseCase);
  private readonly listarConvencoes = inject(ListarConvencoesFolhaUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly mestre = signal<MestreFolha | null>(null);
  readonly formulario = signal<FormularioFolhaPessoa>(FORMULARIO_FOLHA_VAZIO);
  readonly convencoes = signal<ConvencaoFolha[]>([]);
  readonly salvando = signal(false);
  readonly erroGravacao = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly semMestre = computed(() => this.mestre() === null);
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

  private vinculoId = '';
  private empresaClienteId = '';

  async carregar(vinculoId: string, empresaClienteId: string): Promise<void> {
    this.vinculoId = vinculoId;
    this.empresaClienteId = empresaClienteId;
    this.carregando.set(true);
    this.erro.set(null);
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

  async gravar(): Promise<void> {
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
      this.aviso.set('Folha da pessoa salva.');
    } catch (falha) {
      this.erroGravacao.set(
        mensagemDeGravacao(falha, 'Não foi possível salvar a folha da pessoa.'),
      );
    } finally {
      this.salvando.set(false);
    }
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
