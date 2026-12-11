import { computed, inject, Injectable, signal } from '@angular/core';
import { codigoDoRotulo } from '../../../../compartilhado/rotulos-documento';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { LerModeloUseCase } from '../../aplicacao/ler-modelo.use-case';
import { ObterEmpresaUseCase } from '../../aplicacao/obter-empresa.use-case';
import { SalvarModeloUseCase } from '../../aplicacao/salvar-modelo.use-case';
import type { Empresa } from '../../dominio/empresa';
import {
  codificarTipo,
  validarItens,
  validarNovoItem,
  type ItemModelo,
} from '../../dominio/modelo-documentos';
import { mensagemDaFalha } from '../mensagem-falha';

const SEM_ITEM = 'Adicione pelo menos um documento ao modelo.';

/** Estado da tela Modelo de documentos: rascunho editável, o que está salvo e os avisos. */
@Injectable()
export class TelaModeloEmpresaService {
  private readonly obterEmpresa = inject(ObterEmpresaUseCase);
  private readonly lerModelo = inject(LerModeloUseCase);
  private readonly salvarModelo = inject(SalvarModeloUseCase);
  private empresaId = '';

  readonly podeEditar = inject(SessaoStore).ehAdmin;
  readonly empresa = signal<Empresa | null>(null);
  readonly carregando = signal(true);
  readonly erroCarga = signal<string | null>(null);
  readonly itens = signal<ItemModelo[]>([]);
  private readonly salvos = signal<ItemModelo[]>([]);
  readonly tipoNovo = signal('');
  readonly erro = signal<string | null>(null);
  /** Erro por linha (item vazio ou repetido), na ordem da lista. */
  readonly errosItens = signal<(string | null)[]>([]);
  readonly salvando = signal(false);
  readonly salvo = signal(false);

  readonly alterado = computed(
    () => JSON.stringify(this.itens()) !== JSON.stringify(this.salvos()),
  );
  readonly obrigatorios = computed(
    () => this.itens().filter((item) => item.obrigatorio).length,
  );

  async carregar(empresaId: string = this.empresaId): Promise<void> {
    this.empresaId = empresaId;
    this.carregando.set(true);
    this.erroCarga.set(null);
    try {
      const [empresa, modelo] = await Promise.all([
        this.obterEmpresa.executar(empresaId),
        this.lerModelo.executar(empresaId),
      ]);
      this.empresa.set(empresa);
      this.itens.set(modelo);
      this.salvos.set(modelo);
      this.errosItens.set([]);
    } catch (falha) {
      this.erroCarga.set(
        mensagemDaFalha(
          falha,
          'Não deu para carregar o modelo. Tente de novo.',
        ),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  /** O que o administrador digitou vira código: rótulo padrão primeiro, senão texto codificado. */
  private codigoDoTexto(texto: string): string {
    return codigoDoRotulo(texto) ?? codificarTipo(texto);
  }

  adicionar(): void {
    const tipo = this.codigoDoTexto(this.tipoNovo());
    const erroLocal = validarNovoItem(this.itens(), tipo);
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.itens.update((lista) => [...lista, { tipo, obrigatorio: true }]);
    this.tipoNovo.set('');
    this.alterou();
  }

  /** Renomeia a linha (o design é um campo de texto; o contrato guarda código). */
  renomear({ indice, valor }: { indice: number; valor: string }): void {
    const tipo = this.codigoDoTexto(valor);
    this.itens.update((lista) =>
      lista.map((item, i) => (i === indice ? { ...item, tipo } : item)),
    );
    this.alterou();
  }

  remover(indice: number): void {
    if (this.itens().length <= 1) {
      this.erro.set(SEM_ITEM);
      return;
    }
    this.itens.update((lista) => lista.filter((_, i) => i !== indice));
    this.alterou();
  }

  alternarObrigatorio(indice: number): void {
    this.itens.update((lista) =>
      lista.map((item, i) =>
        i === indice ? { ...item, obrigatorio: !item.obrigatorio } : item,
      ),
    );
    this.alterou();
  }

  async salvar(): Promise<void> {
    if (this.salvando() || !this.podeEditar()) return;
    this.erro.set(null);
    if (this.itens().length === 0) {
      this.erro.set(SEM_ITEM);
      return;
    }
    const erros = validarItens(this.itens());
    this.errosItens.set(erros);
    if (erros.some((mensagem) => mensagem !== null)) return;
    this.salvando.set(true);
    this.salvo.set(false);
    try {
      const gravados = await this.salvarModelo.executar(
        this.empresaId,
        this.itens(),
      );
      this.itens.set(gravados);
      this.salvos.set(gravados);
      this.errosItens.set([]);
      this.salvo.set(true);
    } catch (falha) {
      this.erro.set(
        mensagemDaFalha(falha, 'Não deu para salvar o modelo. Tente de novo.'),
      );
    } finally {
      this.salvando.set(false);
    }
  }

  private alterou(): void {
    this.erro.set(null);
    this.errosItens.set([]);
    this.salvo.set(false);
  }
}
