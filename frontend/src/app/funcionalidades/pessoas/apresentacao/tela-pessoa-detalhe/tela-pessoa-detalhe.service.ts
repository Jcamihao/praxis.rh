import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import { brParaIso, isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import type { Empresa } from '../../../empresas/dominio/empresa';
import {
  AtualizarDadosPessoaUseCase,
  AtualizarVinculoUseCase,
  CriarVinculoUseCase,
  ObterPessoaUseCase,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import {
  validarArea,
  vazioParaNulo,
  type AlteracaoVinculo,
  type DadosPessoais,
  type DetalhePessoa,
  type EdicaoDadosPessoa,
  type VinculoPessoa,
} from '../../dominio/cadastro';
import {
  digitosDe,
  haErros,
  mascararCpf,
  mascararTelefone,
  validarEdicaoDados,
  validarVinculoForm,
  type DadosForm,
  type ErrosCampos,
} from '../../dominio/formulario-pessoa';

export type OpcaoGestor = { vinculoId: string; nome: string };
export type Aba =
  'dados' | 'vinculos' | 'admissoes' | 'folha' | 'panorama' | 'saude';

/** Dados em edição, já como o usuário vê (máscara, dd/mm/aaaa). */
export type RascunhoDados = DadosForm;

export type RascunhoVinculo = {
  cargo: string;
  area: string;
  gestorVinculoId: string;
  /** dd/mm/aaaa; vazio = ativo. */
  desligamento: string;
};

export type RascunhoNovoVinculo = {
  empresaClienteId: string;
  cargo: string;
  area: string;
  gestorVinculoId: string;
  admissao: string;
  desligamento: string;
};

const NOVO_VAZIO: RascunhoNovoVinculo = {
  empresaClienteId: '',
  cargo: '',
  area: '',
  gestorVinculoId: '',
  admissao: '',
  desligamento: '',
};

/** 400, 409 e 422 trazem texto fixo do contrato (sem valor ecoado); o resto cai no padrão. */
function textoDaFalha(falha: unknown, padrao: string): string {
  const erro = falha as Partial<ErroApi> | null;
  if (
    (erro?.status === 400 || erro?.status === 409 || erro?.status === 422) &&
    erro.mensagem
  ) {
    return erro.mensagem;
  }
  return mensagemDeErro(falha, padrao);
}

/** Estado da tela Pessoa (detalhe). Só use-cases; regra de quem muda o quê fica aqui. */
@Injectable()
export class TelaPessoaDetalheService {
  private readonly obter = inject(ObterPessoaUseCase);
  private readonly atualizarDados = inject(AtualizarDadosPessoaUseCase);
  private readonly atualizarVinculo = inject(AtualizarVinculoUseCase);
  private readonly criarVinculo = inject(CriarVinculoUseCase);
  private readonly empresasUseCase = inject(ListarTodasEmpresasUseCase);
  private readonly painel = inject(CarregarPainelPessoasUseCase);

  private temporizadorAviso: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    });
  }

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly detalhe = signal<DetalhePessoa | null>(null);
  readonly empresas = signal<Empresa[]>([]);
  readonly aba = signal<Aba>('dados');
  readonly nomeEmpresa = computed(() => {
    const mapa = new Map(this.empresas().map((e) => [e.id, e.nome]));
    return (id: string) => mapa.get(id) ?? 'Empresa';
  });

  readonly editandoDados = signal(false);
  readonly rascunhoDados = signal<RascunhoDados | null>(null);
  readonly salvandoDados = signal(false);
  readonly errosDados = signal<ErrosCampos>({});
  readonly erroDados = signal<string | null>(null);

  readonly vinculoEmEdicao = signal<string | null>(null);
  readonly rascunhoVinculo = signal<RascunhoVinculo | null>(null);
  readonly gestoresEdicao = signal<OpcaoGestor[]>([]);
  readonly salvandoVinculo = signal(false);
  readonly errosVinculo = signal<ErrosCampos>({});
  readonly erroVinculo = signal<string | null>(null);

  readonly novoAberto = signal(false);
  readonly rascunhoNovo = signal<RascunhoNovoVinculo>({ ...NOVO_VAZIO });
  readonly gestoresNovo = signal<OpcaoGestor[]>([]);
  readonly salvandoNovo = signal(false);
  readonly errosNovo = signal<ErrosCampos>({});
  readonly erroNovo = signal<string | null>(null);

  readonly aviso = signal<string | null>(null);
  /** vinculoId -> nome, para mostrar o gestor sem expor outro cadastro. Vem do painel de cada empresa. */
  readonly nomesVinculos = signal<Map<string, string>>(new Map());

  /** Vínculo que o hero resume: o ativo mais recente, ou o primeiro se todos estão encerrados. */
  readonly vinculoDoHero = computed(() => {
    const vinculos = this.detalhe()?.vinculos ?? [];
    return vinculos.find((v) => v.situacao === 'ATIVO') ?? vinculos[0] ?? null;
  });

  private async carregarNomesGestores(
    vinculos: VinculoPessoa[],
  ): Promise<void> {
    const empresas = [...new Set(vinculos.map((v) => v.empresaClienteId))];
    const nomes = new Map<string, string>();
    await Promise.all(
      empresas.map(async (empresaClienteId) => {
        try {
          const painel = await this.painel.executar({
            situacao: 'TODOS',
            empresaClienteId,
          });
          for (const area of painel.areas) {
            for (const pessoa of area.itens)
              nomes.set(pessoa.vinculoId, pessoa.nome);
          }
        } catch {
          // Sem nome do gestor: a linha mostra "Gestor definido".
        }
      }),
    );
    this.nomesVinculos.set(nomes);
  }

  async carregar(id: string): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const [detalhe, empresas] = await Promise.all([
        this.obter.executar(id),
        this.empresasUseCase.executar(),
      ]);
      this.detalhe.set(detalhe);
      this.empresas.set(empresas);
      void this.carregarNomesGestores(detalhe.vinculos);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não deu para carregar a pessoa. Tente de novo.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  selecionarAba(aba: Aba): void {
    this.aba.set(aba);
  }

  // ---------- dados pessoais

  iniciarEdicaoDados(): void {
    const d = this.detalhe();
    if (!d) return;
    this.erroDados.set(null);
    this.errosDados.set({});
    this.rascunhoDados.set({
      nome: d.nome,
      cpf: mascararCpf(d.cpf ?? ''),
      telefone: mascararTelefone(d.telefone ?? ''),
      rg: d.rg ?? '',
      nascimento: d.nascimento ? isoParaBr(d.nascimento) : '',
      endereco: d.endereco ?? '',
    });
    this.editandoDados.set(true);
  }

  definirDado<K extends keyof RascunhoDados>(campo: K, valor: string): void {
    const atual = this.rascunhoDados();
    if (!atual) return;
    this.rascunhoDados.set({ ...atual, [campo]: valor });
    this.errosDados.set(sem(this.errosDados(), campo));
  }

  cancelarEdicaoDados(): void {
    this.editandoDados.set(false);
    this.rascunhoDados.set(null);
    this.errosDados.set({});
  }

  /** Manda só os campos que mudaram. Campo esvaziado vai como null explicito, que limpa o valor salvo. */
  async salvarDados(): Promise<void> {
    const d = this.detalhe();
    const r = this.rascunhoDados();
    if (!d || !r) return;
    const erros = validarEdicaoDados(r);
    if (haErros(erros)) {
      this.errosDados.set(erros);
      return;
    }
    const novos: Record<keyof DadosPessoais, string | null> = {
      nome: r.nome.trim(),
      cpf: vazioParaNulo(digitosDe(r.cpf)),
      telefone: vazioParaNulo(digitosDe(r.telefone)),
      rg: vazioParaNulo(r.rg),
      nascimento: r.nascimento ? brParaIso(r.nascimento) : null,
      endereco: vazioParaNulo(r.endereco),
    };
    const atuais: Record<keyof DadosPessoais, string | null> = {
      nome: d.nome,
      cpf: d.cpf ? digitosDe(d.cpf) : null,
      telefone: d.telefone ? digitosDe(d.telefone) : null,
      rg: d.rg,
      nascimento: d.nascimento,
      endereco: d.endereco,
    };
    const mudou: EdicaoDadosPessoa = {};
    for (const campo of Object.keys(novos) as (keyof DadosPessoais)[]) {
      const valor = novos[campo];
      if (valor !== atuais[campo]) mudou[campo] = valor;
    }
    if (!Object.keys(mudou).length) {
      this.cancelarEdicaoDados();
      return;
    }
    this.salvandoDados.set(true);
    this.erroDados.set(null);
    try {
      const atualizado = await this.atualizarDados.executar(d.id, mudou);
      this.detalhe.set(atualizado);
      this.cancelarEdicaoDados();
      this.mostrarAviso('Dados salvos.');
    } catch (falha) {
      this.erroDados.set(
        textoDaFalha(falha, 'Não deu para salvar os dados. Tente de novo.'),
      );
    } finally {
      this.salvandoDados.set(false);
    }
  }

  // ---------- vínculo existente

  async iniciarEdicaoVinculo(vinculo: VinculoPessoa): Promise<void> {
    this.erroVinculo.set(null);
    this.errosVinculo.set({});
    this.vinculoEmEdicao.set(vinculo.id);
    this.rascunhoVinculo.set({
      cargo: vinculo.cargo,
      area: vinculo.area ?? '',
      gestorVinculoId: vinculo.gestorVinculoId ?? '',
      desligamento: vinculo.dataDesligamento
        ? isoParaBr(vinculo.dataDesligamento)
        : '',
    });
    this.gestoresEdicao.set(
      await this.gestoresDe(vinculo.empresaClienteId, vinculo.id),
    );
  }

  definirVinculo<K extends keyof RascunhoVinculo>(
    campo: K,
    valor: string,
  ): void {
    const atual = this.rascunhoVinculo();
    if (!atual) return;
    this.rascunhoVinculo.set({ ...atual, [campo]: valor });
    this.errosVinculo.set(sem(this.errosVinculo(), campo));
  }

  cancelarEdicaoVinculo(): void {
    this.vinculoEmEdicao.set(null);
    this.rascunhoVinculo.set(null);
    this.errosVinculo.set({});
  }

  /** Monta só o que mudou. Data de desligamento vazia num vínculo desligado = reativar (null na API). */
  async salvarVinculo(vinculo: VinculoPessoa): Promise<void> {
    const r = this.rascunhoVinculo();
    if (!r) return;
    const erros: ErrosCampos = {};
    const cargo = r.cargo.trim();
    if (!cargo) erros['cargo'] = 'Escreva o cargo.';
    const area = vazioParaNulo(r.area);
    const problemaArea = validarArea(area);
    if (problemaArea) erros['area'] = problemaArea;
    const desligamento = r.desligamento ? brParaIso(r.desligamento) : null;
    if (r.desligamento) {
      if (!desligamento)
        erros['desligamento'] = 'Data inválida. Use dd/mm/aaaa.';
      else if (desligamento < vinculo.dataAdmissao) {
        erros['desligamento'] =
          'O desligamento precisa ser depois da admissão.';
      }
    }
    if (haErros(erros)) {
      this.errosVinculo.set(erros);
      return;
    }
    const alteracao: AlteracaoVinculo = {};
    if (cargo !== vinculo.cargo) alteracao.cargo = cargo;
    if (area !== (vinculo.area ?? null)) alteracao.area = area;
    const gestor = r.gestorVinculoId || null;
    if (gestor !== (vinculo.gestorVinculoId ?? null))
      alteracao.gestorVinculoId = gestor;
    if (desligamento !== vinculo.dataDesligamento) {
      alteracao.dataDesligamento = desligamento;
    }
    if (!Object.keys(alteracao).length) {
      this.cancelarEdicaoVinculo();
      return;
    }
    this.salvandoVinculo.set(true);
    this.erroVinculo.set(null);
    try {
      await this.atualizarVinculo.executar(vinculo.id, alteracao);
      this.cancelarEdicaoVinculo();
      await this.recarregar();
      this.mostrarAviso('Vínculo salvo.');
    } catch (falha) {
      this.erroVinculo.set(
        textoDaFalha(falha, 'Não deu para salvar o vínculo. Tente de novo.'),
      );
    } finally {
      this.salvandoVinculo.set(false);
    }
  }

  // ---------- vínculo novo

  abrirNovoVinculo(): void {
    this.rascunhoNovo.set({ ...NOVO_VAZIO });
    this.errosNovo.set({});
    this.erroNovo.set(null);
    this.gestoresNovo.set([]);
    this.novoAberto.set(true);
  }

  fecharNovoVinculo(): void {
    this.novoAberto.set(false);
  }

  definirNovo<K extends keyof RascunhoNovoVinculo>(
    campo: K,
    valor: string,
  ): void {
    this.rascunhoNovo.set({ ...this.rascunhoNovo(), [campo]: valor });
    this.errosNovo.set(sem(this.errosNovo(), campo));
    if (campo === 'empresaClienteId') {
      this.rascunhoNovo.set({ ...this.rascunhoNovo(), gestorVinculoId: '' });
      void this.gestoresDe(valor, null).then((gestores) =>
        this.gestoresNovo.set(gestores),
      );
    }
  }

  async salvarNovoVinculo(): Promise<void> {
    const d = this.detalhe();
    if (!d) return;
    const r = this.rascunhoNovo();
    const erros = validarVinculoForm(r);
    if (haErros(erros)) {
      this.errosNovo.set(erros);
      this.erroNovo.set(null);
      return;
    }
    this.salvandoNovo.set(true);
    this.erroNovo.set(null);
    try {
      await this.criarVinculo.executar(
        d.id,
        {
          empresaClienteId: r.empresaClienteId,
          cargo: r.cargo.trim(),
          dataAdmissao: brParaIso(r.admissao) as string,
          area: vazioParaNulo(r.area),
          gestorVinculoId: r.gestorVinculoId || null,
        },
        r.desligamento ? brParaIso(r.desligamento) : null,
      );
      this.novoAberto.set(false);
      await this.recarregar();
      void this.carregarNomesGestores(this.detalhe()?.vinculos ?? []);
      this.mostrarAviso('Vínculo criado.');
    } catch (falha) {
      this.erroNovo.set(
        textoDaFalha(falha, 'Não deu para criar o vínculo. Tente de novo.'),
      );
    } finally {
      this.salvandoNovo.set(false);
    }
  }

  // ---------- comum

  private async gestoresDe(
    empresaClienteId: string,
    exceto: string | null,
  ): Promise<OpcaoGestor[]> {
    if (!empresaClienteId) return [];
    try {
      const painel = await this.painel.executar({
        situacao: 'TODOS',
        empresaClienteId,
      });
      return painel.areas
        .flatMap((area) => area.itens)
        .filter((p) => p.vinculoId !== exceto)
        .map((p) => ({ vinculoId: p.vinculoId, nome: p.nome }));
    } catch {
      return [];
    }
  }

  private async recarregar(): Promise<void> {
    const d = this.detalhe();
    if (!d) return;
    this.detalhe.set(await this.obter.executar(d.id));
  }

  /** Toast do design: some sozinho em 3,6 s. */
  mostrarAviso(texto: string): void {
    this.aviso.set(texto);
    if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => this.aviso.set(null), 3600);
  }
}

function sem(erros: ErrosCampos, campo: string): ErrosCampos {
  if (!erros[campo]) return erros;
  const resto = { ...erros };
  delete resto[campo];
  return resto;
}
