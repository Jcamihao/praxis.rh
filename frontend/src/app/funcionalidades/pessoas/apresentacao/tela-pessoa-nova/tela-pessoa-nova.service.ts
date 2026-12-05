import { inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { brParaIso } from '../../../../compartilhado/data-br';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import type { Empresa } from '../../../empresas/dominio/empresa';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CadastrarPessoaUseCase,
  PessoaCriadaSemVinculo,
  type ProgressoCadastro,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { vazioParaNulo } from '../../dominio/cadastro';
import {
  digitosDe,
  haErros,
  validarCadastro,
  validarVinculoForm,
  type ErrosCampos,
} from '../../dominio/formulario-pessoa';

export type RascunhoPessoaNova = {
  nome: string;
  cpf: string;
  telefone: string;
  empresaClienteId: string;
  cargo: string;
  area: string;
  gestorVinculoId: string;
  admissao: string;
  desligamento: string;
};

export type OpcaoGestor = { vinculoId: string; nome: string };

const RASCUNHO_VAZIO: RascunhoPessoaNova = {
  nome: '',
  cpf: '',
  telefone: '',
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
  /** Erro de campo, mostrado embaixo do campo. */
  readonly erros = signal<ErrosCampos>({});
  /** Erro da API que não é de um campo só (mostrado no aviso rosa do topo). */
  readonly erroApi = signal<string | null>(null);
  /** O que já foi gravado quando o cadastro parou no meio: a próxima tentativa só completa o que falta. */
  private readonly progresso = signal<ProgressoCadastro | null>(null);

  readonly rascunho = signal<RascunhoPessoaNova>({ ...RASCUNHO_VAZIO });

  async carregarEmpresas(): Promise<void> {
    this.carregando.set(true);
    this.erroCarga.set(null);
    try {
      this.empresas.set(await this.empresasUseCase.executar());
    } catch (falha) {
      this.erroCarga.set(
        mensagemDeErro(falha, 'Não deu para abrir o cadastro. Tente de novo.'),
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
    this.limparErro(campo);
    if (campo === 'empresaClienteId') {
      this.rascunho.set({ ...this.rascunho(), gestorVinculoId: '' });
      void this.carregarGestores(String(valor));
    }
  }

  private limparErro(campo: string): void {
    if (this.erros()[campo]) {
      const resto = { ...this.erros() };
      delete resto[campo];
      this.erros.set(resto);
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

  /** Devolve o id da pessoa criada, ou null se houver erro (campos em `erros`, o resto em `erroApi`). */
  async salvar(): Promise<string | null> {
    const r = this.rascunho();
    const erros = {
      ...validarCadastro(r),
      ...validarVinculoForm(r),
    };
    this.erroApi.set(null);
    if (haErros(erros)) {
      this.erros.set(erros);
      return null;
    }
    this.erros.set({});
    const admissao = brParaIso(r.admissao) as string;
    const telefone = digitosDe(r.telefone);
    this.salvando.set(true);
    try {
      const id = await this.cadastrar.executar(
        {
          nome: r.nome.trim(),
          dados: {
            cpf: digitosDe(r.cpf),
            ...(telefone ? { telefone } : {}),
          },
          vinculo: {
            empresaClienteId: r.empresaClienteId,
            cargo: r.cargo.trim(),
            dataAdmissao: admissao,
            area: vazioParaNulo(r.area),
            gestorVinculoId: r.gestorVinculoId || null,
          },
          dataDesligamento: r.desligamento ? brParaIso(r.desligamento) : null,
        },
        this.progresso() ?? undefined,
      );
      this.progresso.set(null);
      return id;
    } catch (falha) {
      const origem =
        falha instanceof PessoaCriadaSemVinculo ? falha.falha : falha;
      if (falha instanceof PessoaCriadaSemVinculo) {
        this.progresso.set(falha.progresso);
      }
      const texto = textoDaFalha(
        origem,
        falha instanceof PessoaCriadaSemVinculo
          ? 'A pessoa foi criada, mas o cadastro não terminou. Confira os dados e salve de novo.'
          : 'Não deu para salvar a pessoa. Tente de novo.',
      );
      if (/cpf/i.test(texto)) {
        this.erros.set({ cpf: 'CPF inválido. Confira os números.' });
      } else {
        this.erroApi.set(texto);
      }
      return null;
    } finally {
      this.salvando.set(false);
    }
  }
}
