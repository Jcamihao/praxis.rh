import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import type { Empresa } from '../../../empresas/dominio/empresa';
import {
  AtualizarDadosPessoaUseCase,
  AtualizarVinculoUseCase,
  ObterPessoaUseCase,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import {
  validarArea,
  vazioParaNulo,
  type AlteracaoVinculo,
  type DadosPessoais,
  type DetalhePessoa,
  type VinculoPessoa,
} from '../../dominio/cadastro';

export type OpcaoGestor = { vinculoId: string; nome: string };

export type RascunhoDados = {
  nome: string;
  cpf: string;
  rg: string;
  nascimento: string;
  endereco: string;
  telefone: string;
};

export type RascunhoVinculo = {
  cargo: string;
  area: string;
  gestorVinculoId: string;
  dataDesligamento: string;
};

const DADOS_VAZIOS: DadosPessoais = {
  nome: '',
  cpf: null,
  rg: null,
  nascimento: null,
  endereco: null,
  telefone: null,
};

/** Estado da tela Pessoa (detalhe). Só use-cases; regra de quem muda o quê fica aqui. */
@Injectable()
export class TelaPessoaDetalheService {
  private readonly obter = inject(ObterPessoaUseCase);
  private readonly atualizarDados = inject(AtualizarDadosPessoaUseCase);
  private readonly atualizarVinculo = inject(AtualizarVinculoUseCase);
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
  readonly nomeEmpresa = computed(() => {
    const mapa = new Map(this.empresas().map((e) => [e.id, e.nome]));
    return (id: string) => mapa.get(id) ?? 'Empresa';
  });

  readonly editandoDados = signal(false);
  readonly rascunhoDados = signal<RascunhoDados | null>(null);
  readonly salvandoDados = signal(false);
  readonly erroDados = signal<string | null>(null);

  readonly vinculoEmEdicao = signal<string | null>(null);
  readonly rascunhoVinculo = signal<RascunhoVinculo | null>(null);
  readonly gestoresEdicao = signal<OpcaoGestor[]>([]);
  readonly salvandoVinculo = signal(false);
  readonly erroVinculo = signal<string | null>(null);

  readonly aviso = signal<string | null>(null);
  /** vinculoId -> nome, para mostrar o gestor sem expor outro cadastro. Vem do painel de cada empresa. */
  readonly nomesVinculos = signal<Map<string, string>>(new Map());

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

  iniciarEdicaoDados(): void {
    const d = this.detalhe();
    if (!d) return;
    this.erroDados.set(null);
    this.rascunhoDados.set({
      nome: d.nome,
      cpf: d.cpf ?? '',
      rg: d.rg ?? '',
      nascimento: d.nascimento ?? '',
      endereco: d.endereco ?? '',
      telefone: d.telefone ?? '',
    });
    this.editandoDados.set(true);
  }

  cancelarEdicaoDados(): void {
    this.editandoDados.set(false);
    this.rascunhoDados.set(null);
  }

  /** Manda só os campos que mudaram. Texto vazio em campo opcional vira null. */
  async salvarDados(): Promise<void> {
    const d = this.detalhe();
    const r = this.rascunhoDados();
    if (!d || !r) return;
    const atual = { ...DADOS_VAZIOS, ...d };
    const novos: Partial<Record<keyof DadosPessoais, string | null>> = {
      nome: r.nome.trim(),
      cpf: vazioParaNulo(r.cpf),
      rg: vazioParaNulo(r.rg),
      nascimento: vazioParaNulo(r.nascimento),
      endereco: vazioParaNulo(r.endereco),
      telefone: vazioParaNulo(r.telefone),
    };
    const mudou: Partial<Record<keyof DadosPessoais, string>> = {};
    for (const campo of Object.keys(novos) as (keyof DadosPessoais)[]) {
      const valor = novos[campo] ?? null;
      if (valor === null && campo === 'nome') continue;
      // A API recusa null nos dados pessoais (400): o dado já salvo só pode ser trocado, não apagado.
      if (valor === null && atual[campo] !== null) {
        this.erroDados.set(
          'Um dado já salvo não pode ficar vazio. Troque pelo valor certo.',
        );
        return;
      }
      if (valor !== (atual[campo] ?? null)) {
        mudou[campo] = valor as string;
      }
    }
    if (!Object.keys(mudou).length) {
      this.cancelarEdicaoDados();
      return;
    }
    if (mudou.nome !== undefined && !mudou.nome) {
      this.erroDados.set('Informe o nome da pessoa.');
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
        mensagemDeFalha(falha, 'Não deu para salvar os dados. Tente de novo.'),
      );
    } finally {
      this.salvandoDados.set(false);
    }
  }

  async iniciarEdicaoVinculo(vinculo: VinculoPessoa): Promise<void> {
    this.erroVinculo.set(null);
    this.vinculoEmEdicao.set(vinculo.id);
    this.rascunhoVinculo.set({
      cargo: vinculo.cargo,
      area: vinculo.area ?? '',
      gestorVinculoId: vinculo.gestorVinculoId ?? '',
      dataDesligamento: vinculo.dataDesligamento ?? '',
    });
    this.gestoresEdicao.set([]);
    try {
      const painel = await this.painel.executar({
        situacao: 'TODOS',
        empresaClienteId: vinculo.empresaClienteId,
      });
      this.gestoresEdicao.set(
        painel.areas
          .flatMap((area) => area.itens)
          .filter((p) => p.vinculoId !== vinculo.id)
          .map((p) => ({ vinculoId: p.vinculoId, nome: p.nome })),
      );
    } catch {
      this.gestoresEdicao.set([]);
    }
  }

  definirVinculo<K extends keyof RascunhoVinculo>(
    campo: K,
    valor: string,
  ): void {
    const atual = this.rascunhoVinculo();
    if (atual) this.rascunhoVinculo.set({ ...atual, [campo]: valor });
  }

  cancelarEdicaoVinculo(): void {
    this.vinculoEmEdicao.set(null);
    this.rascunhoVinculo.set(null);
  }

  /** Monta só o que mudou. Data de desligamento vazia num vínculo desligado = reativar (null na API). */
  async salvarVinculo(vinculo: VinculoPessoa): Promise<void> {
    const r = this.rascunhoVinculo();
    if (!r) return;
    const cargo = r.cargo.trim();
    if (!cargo) {
      this.erroVinculo.set('Informe o cargo.');
      return;
    }
    const area = vazioParaNulo(r.area);
    const problemaArea = validarArea(area);
    if (problemaArea) {
      this.erroVinculo.set(problemaArea);
      return;
    }
    const alteracao: AlteracaoVinculo = {};
    if (cargo !== vinculo.cargo) alteracao.cargo = cargo;
    if (area !== (vinculo.area ?? null)) alteracao.area = area;
    const gestor = r.gestorVinculoId || null;
    if (gestor !== (vinculo.gestorVinculoId ?? null))
      alteracao.gestorVinculoId = gestor;
    const desligamento = vazioParaNulo(r.dataDesligamento);
    if (desligamento !== vinculo.dataDesligamento) {
      if (desligamento === null) {
        if (vinculo.dataDesligamento) alteracao.dataDesligamento = null;
      } else {
        alteracao.dataDesligamento = desligamento;
      }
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
        mensagemDeFalha(falha, 'Não deu para salvar o vínculo. Tente de novo.'),
      );
    } finally {
      this.salvandoVinculo.set(false);
    }
  }

  private async recarregar(): Promise<void> {
    const d = this.detalhe();
    if (!d) return;
    this.detalhe.set(await this.obter.executar(d.id));
  }

  private mostrarAviso(texto: string): void {
    this.aviso.set(texto);
    if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => this.aviso.set(null), 2400);
  }
}
