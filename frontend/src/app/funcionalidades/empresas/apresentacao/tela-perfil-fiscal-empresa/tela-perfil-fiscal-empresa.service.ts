import { computed, inject, Injectable, signal } from '@angular/core';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { ListarConvencoesFolhaUseCase } from '../../../folha/aplicacao/convencoes-folha.use-cases';
import type { ConvencaoFolha } from '../../../folha/dominio/convencao-folha';
import { ObterEmpresaUseCase } from '../../aplicacao/obter-empresa.use-case';
import { SalvarPerfilFiscalUseCase } from '../../aplicacao/salvar-perfil-fiscal.use-case';
import type { Empresa } from '../../dominio/empresa';
import {
  corpoDoFormulario,
  formularioDoPerfil,
  validarPerfilFiscal,
  type FormularioPerfilFiscal,
} from '../../dominio/perfil-fiscal';
import { mensagemDaFalha } from '../mensagem-falha';

const FALHA_SALVAR = 'Não foi possível salvar o perfil fiscal. Tente de novo.';
const FALHA_CARGA = 'Não foi possível abrir o perfil fiscal.';

/** Estado da tela Perfil fiscal: formulário, convenções da Folha e o que está salvo. */
@Injectable()
export class TelaPerfilFiscalEmpresaService {
  private readonly obterEmpresa = inject(ObterEmpresaUseCase);
  private readonly listarConvencoes = inject(ListarConvencoesFolhaUseCase);
  private readonly salvarPerfil = inject(SalvarPerfilFiscalUseCase);
  private readonly sessao = inject(SessaoStore);
  private empresaId = '';

  readonly podeEditar = this.sessao.ehAdmin;
  readonly empresa = signal<Empresa | null>(null);
  readonly convencoes = signal<ConvencaoFolha[]>([]);
  readonly carregando = signal(true);
  readonly erroCarga = signal<string | null>(null);
  readonly formulario = signal<FormularioPerfilFiscal>(
    formularioDoPerfil(null),
  );
  private readonly salvos = signal<FormularioPerfilFiscal>(
    formularioDoPerfil(null),
  );
  readonly erro = signal<string | null>(null);
  readonly salvando = signal(false);
  readonly salvo = signal(false);

  readonly alterado = computed(
    () => JSON.stringify(this.formulario()) !== JSON.stringify(this.salvos()),
  );

  async carregar(empresaId: string = this.empresaId): Promise<void> {
    this.empresaId = empresaId;
    this.carregando.set(true);
    this.erroCarga.set(null);
    try {
      const [empresa, convencoes] = await Promise.all([
        this.obterEmpresa.executar(empresaId),
        this.convencoesDaFolha(empresaId),
      ]);
      const inicial = formularioDoPerfil(empresa.perfilContabil);
      this.empresa.set(empresa);
      this.convencoes.set(convencoes);
      this.formulario.set(inicial);
      this.salvos.set(inicial);
      this.erro.set(null);
    } catch (falha) {
      this.erroCarga.set(mensagemDaFalha(falha, FALHA_CARGA));
    } finally {
      this.carregando.set(false);
    }
  }

  /**
   * Convenções são acessório desta tela: sem o módulo FOLHA o servidor
   * responde 403, e uma falha não pode derrubar o resto do perfil.
   */
  private async convencoesDaFolha(
    empresaId: string,
  ): Promise<ConvencaoFolha[]> {
    if (!this.sessao.temModulo('FOLHA')) return [];
    try {
      return await this.listarConvencoes.executar(empresaId);
    } catch {
      return [];
    }
  }

  definir(campo: keyof FormularioPerfilFiscal, valor: string): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
    this.salvo.set(false);
    this.erro.set(null);
  }

  async salvar(): Promise<void> {
    const erroLocal = validarPerfilFiscal(this.formulario());
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    try {
      const recibo = await this.salvarPerfil.executar(
        this.empresaId,
        corpoDoFormulario(this.formulario()),
      );
      // O recibo vem do banco: o FAP volta normalizado (ex.: "1.5000") e o formulário tem que mostrar isso.
      const atual = formularioDoPerfil(recibo);
      this.formulario.set(atual);
      this.salvos.set(atual);
      this.salvo.set(true);
    } catch (falha) {
      this.erro.set(mensagemDaFalha(falha, FALHA_SALVAR));
    } finally {
      this.salvando.set(false);
    }
  }
}
