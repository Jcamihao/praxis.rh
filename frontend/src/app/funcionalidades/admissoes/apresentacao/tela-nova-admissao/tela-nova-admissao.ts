import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { RepositorioEmpresas } from '../../../empresas/aplicacao/repositorio-empresas';
import { CriarAdmissaoUseCase } from '../../aplicacao/criar-admissao.use-case';
import { MontarMensagemLink } from '../../aplicacao/montar-mensagem-link';
import {
  RepositorioPessoas,
  type PessoaOpcao,
} from '../../aplicacao/repositorio-pessoas';
import { dataInicioValida } from '../../dominio/data-inicio';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';

const LIMITE_EMPRESAS = 50;

/**
 * Nova admissão (TELAS-R1 §1.3): empresa da lista, pessoa existente (busca)
 * ou nova pelo nome, cargo e data. O link aparece uma vez e só se copia.
 */
@Component({
  selector: 'prax-nova-admissao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, Icone, ReactiveFormsModule, RouterLink],
  templateUrl: './tela-nova-admissao.html',
  styleUrl: './tela-nova-admissao.scss',
})
export class TelaNovaAdmissao {
  private readonly fb = inject(FormBuilder);
  private readonly empresas = inject(RepositorioEmpresas);
  private readonly pessoas = inject(RepositorioPessoas);
  private readonly criarAdmissao = inject(CriarAdmissaoUseCase);
  private readonly montarMensagem = inject(MontarMensagemLink);

  protected readonly form = this.fb.nonNullable.group({
    empresaClienteId: ['', Validators.required],
    pessoaId: ['', Validators.required],
    cargo: ['', [Validators.required, Validators.maxLength(80)]],
    dataInicio: ['', Validators.required],
  });

  protected readonly termoPessoa = signal('');
  protected readonly opcoesPessoa = signal<PessoaOpcao[]>([]);
  protected readonly pessoaEscolhida = signal<PessoaOpcao | null>(null);
  protected readonly nomeNovaPessoa = signal('');
  protected readonly erros = signal<string[]>([]);
  protected readonly salvando = signal(false);
  protected readonly carregandoEmpresas = signal(true);
  protected readonly erroEmpresas = signal<string | null>(null);
  protected readonly empresasLimitadas = signal(false);
  protected readonly empresasDisponiveis = signal<
    { id: string; nome: string }[]
  >([]);
  protected readonly link = signal<{
    mensagem: string;
    copiado: boolean;
    admissaoId: string;
  } | null>(null);

  protected readonly titulo = computed(() =>
    this.link() ? 'Admissão criada' : 'Nova admissão',
  );
  protected readonly subtitulo = computed(() =>
    this.link()
      ? 'Copie o link e mande para o candidato.'
      : 'Cadastre a admissão e mande o link para o candidato.',
  );

  protected readonly tentouSalvar = signal(false);

  /** Aviso de data só depois de tentar salvar: vazio antes disso não é erro. */
  protected dataInvalida(): boolean {
    return (
      this.tentouSalvar() &&
      !dataInicioValida(this.form.controls.dataInicio.value)
    );
  }

  constructor() {
    void this.carregarEmpresas();
  }

  protected async carregarEmpresas(): Promise<void> {
    this.carregandoEmpresas.set(true);
    this.erroEmpresas.set(null);
    try {
      const pagina = await this.empresas.listar(1, LIMITE_EMPRESAS);
      this.empresasLimitadas.set(pagina.total > LIMITE_EMPRESAS);
      this.empresasDisponiveis.set(
        pagina.itens.map(({ id, nome }) => ({ id, nome })),
      );
    } catch {
      this.erroEmpresas.set(
        'Não deu para carregar as empresas. Tente de novo.',
      );
    } finally {
      this.carregandoEmpresas.set(false);
    }
  }

  protected async buscarPessoa(): Promise<void> {
    try {
      this.opcoesPessoa.set(
        await this.pessoas.buscar(this.termoPessoa().trim()),
      );
    } catch (falha) {
      this.erros.set([
        (falha as ErroApi)?.mensagem ??
          'Não deu para buscar pessoas. Tente de novo.',
      ]);
    }
  }

  protected escolherPessoa(opcao: PessoaOpcao): void {
    this.pessoaEscolhida.set(opcao);
    this.nomeNovaPessoa.set('');
    this.form.controls.pessoaId.setValue(opcao.id);
    this.form.controls.pessoaId.updateValueAndValidity();
  }

  protected async criarPessoa(): Promise<void> {
    const nome = this.nomeNovaPessoa().trim();
    if (!nome) {
      this.erros.set(['Informe o nome da nova pessoa.']);
      return;
    }
    try {
      const criada = await this.pessoas.criar(nome);
      this.opcoesPessoa.set([]);
      this.escolherPessoa(criada);
    } catch (falha) {
      this.erros.set([
        (falha as ErroApi)?.mensagem ??
          'Não deu para criar a pessoa. Tente de novo.',
      ]);
    }
  }

  protected async salvar(): Promise<void> {
    this.tentouSalvar.set(true);
    if (this.salvando()) return;
    this.erros.set([]);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erros.set([
        'Preencha empresa, pessoa, cargo e uma data de início válida.',
      ]);
      return;
    }
    this.salvando.set(true);
    try {
      const valores = this.form.getRawValue();
      const criada = await this.criarAdmissao.executar({
        empresaClienteId: valores.empresaClienteId,
        pessoaId: valores.pessoaId,
        cargo: valores.cargo,
        dataInicio: valores.dataInicio,
      });
      this.link.set({
        mensagem: this.montarMensagem.montar(
          window.location.origin,
          criada.token,
          criada.linkExpiraEm,
        ),
        copiado: false,
        admissaoId: criada.id,
      });
    } catch (falha) {
      const erro = falha as ErroApi;
      this.erros.set([
        erro?.status === 404
          ? 'Empresa ou pessoa não encontrada. Atualize a tela.'
          : (erro?.mensagem ??
            'Não deu para salvar a admissão. Tente de novo.'),
      ]);
    } finally {
      this.salvando.set(false);
    }
  }

  protected async copiarLink(): Promise<void> {
    const atual = this.link();
    if (!atual) return;
    await navigator.clipboard?.writeText(atual.mensagem);
    this.link.set({ ...atual, copiado: true });
  }

  protected criarOutra(): void {
    this.link.set(null);
    this.form.reset();
    this.termoPessoa.set('');
    this.opcoesPessoa.set([]);
    this.pessoaEscolhida.set(null);
    this.nomeNovaPessoa.set('');
    this.erros.set([]);
    this.tentouSalvar.set(false);
  }

  protected aoDigitarPessoa(evento: Event): void {
    this.termoPessoa.set((evento.target as HTMLInputElement).value);
  }
}
