import { inject, Injectable, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import type { Empresa } from '../../../empresas/dominio/empresa';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CadastrarPessoaUseCase,
  PessoaCriadaSemVinculo,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { hojeIsoSaoPaulo } from '../../../../compartilhado/dominio/data-sao-paulo';
import { validarNovaPessoa, vazioParaNulo } from '../../dominio/cadastro';

export type RascunhoPessoaNova = {
  nome: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  area: string;
  gestorVinculoId: string;
};

export type OpcaoGestor = { vinculoId: string; nome: string };

/** Estado da tela Nova pessoa. Chama use-cases; nunca HttpClient. */
@Injectable()
export class TelaPessoaNovaService {
  private readonly empresasUseCase = inject(ListarTodasEmpresasUseCase);
  private readonly painel = inject(CarregarPainelPessoasUseCase);
  private readonly cadastrar = inject(CadastrarPessoaUseCase);

  readonly carregando = signal(true);
  readonly erroCarga = signal<string | null>(null);
  readonly empresas = signal<Empresa[]>([]);
  readonly gestores = signal<OpcaoGestor[]>([]);
  readonly salvando = signal(false);
  readonly erro = signal<string | null>(null);
  /** Pessoa criada sem vínculo: a próxima tentativa só cria o vínculo, sem outra pessoa. */
  readonly pessoaSemVinculo = signal<string | null>(null);

  readonly rascunho = signal<RascunhoPessoaNova>({
    nome: '',
    empresaClienteId: '',
    cargo: '',
    dataAdmissao: hojeIsoSaoPaulo(),
    area: '',
    gestorVinculoId: '',
  });

  async carregarEmpresas(): Promise<void> {
    this.carregando.set(true);
    this.erroCarga.set(null);
    try {
      this.empresas.set(await this.empresasUseCase.executar());
    } catch (falha) {
      this.erroCarga.set(
        mensagemDeErro(
          falha,
          'Não deu para carregar as empresas. Tente de novo.',
        ),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  definir<K extends keyof RascunhoPessoaNova>(
    campo: K,
    valor: RascunhoPessoaNova[K],
  ): void {
    this.rascunho.set({ ...this.rascunho(), [campo]: valor });
    if (campo === 'empresaClienteId') {
      this.rascunho.set({ ...this.rascunho(), gestorVinculoId: '' });
      void this.carregarGestores(String(valor));
    }
  }

  private async carregarGestores(empresaId: string): Promise<void> {
    if (!empresaId) {
      this.gestores.set([]);
      return;
    }
    try {
      const painel = await this.painel.executar({
        situacao: 'TODOS',
        empresaClienteId: empresaId,
      });
      this.gestores.set(
        painel.areas.flatMap((area) =>
          area.itens.map((pessoa) => ({
            vinculoId: pessoa.vinculoId,
            nome: pessoa.nome,
          })),
        ),
      );
    } catch {
      this.gestores.set([]);
    }
  }

  /** Devolve o id da pessoa criada, ou null se houver erro (mensagem em `erro`). */
  async salvar(): Promise<string | null> {
    const r = this.rascunho();
    const dados = {
      nome: r.nome,
      empresaClienteId: r.empresaClienteId,
      cargo: r.cargo,
      dataAdmissao: r.dataAdmissao,
      area: vazioParaNulo(r.area),
    };
    const problema = validarNovaPessoa(dados);
    if (problema) {
      this.erro.set(problema);
      return null;
    }
    this.salvando.set(true);
    this.erro.set(null);
    try {
      const id = await this.cadastrar.executar(
        r.nome.trim(),
        {
          empresaClienteId: r.empresaClienteId,
          cargo: r.cargo.trim(),
          dataAdmissao: r.dataAdmissao,
          area: vazioParaNulo(r.area),
          gestorVinculoId: r.gestorVinculoId || null,
        },
        this.pessoaSemVinculo() ?? undefined,
      );
      this.pessoaSemVinculo.set(null);
      return id;
    } catch (falha) {
      if (falha instanceof PessoaCriadaSemVinculo) {
        this.pessoaSemVinculo.set(falha.pessoaId);
        this.erro.set(
          textoDeFalhaVinculo(falha.falha) ??
            'A pessoa foi criada, mas o vínculo não. Confira os dados e salve de novo.',
        );
        return null;
      }
      this.erro.set(
        mensagemDeFalha(falha, 'Não deu para salvar a pessoa. Tente de novo.'),
      );
      return null;
    } finally {
      this.salvando.set(false);
    }
  }
}

/** Mensagem do 422 do vínculo (data, cargo, gestor) é do contrato: vai para a tela sem reescrever. */
function textoDeFalhaVinculo(falha: unknown): string | null {
  const erro = falha as { status?: number; mensagem?: string } | null;
  return erro?.status === 422 && erro.mensagem ? erro.mensagem : null;
}
