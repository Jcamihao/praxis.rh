import { computed, inject, Injectable, signal } from '@angular/core';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { LerModeloUseCase } from '../../aplicacao/ler-modelo.use-case';
import { ObterEmpresaUseCase } from '../../aplicacao/obter-empresa.use-case';
import { SalvarModeloUseCase } from '../../aplicacao/salvar-modelo.use-case';
import type { Empresa } from '../../dominio/empresa';
import {
  validarModelo,
  validarNovoItem,
  type ItemModelo,
} from '../../dominio/modelo-documentos';
import { mensagemDaFalha } from '../mensagem-falha';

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

  adicionar(): void {
    const tipo = this.tipoNovo().trim().toUpperCase();
    const erroLocal = validarNovoItem(this.itens(), tipo);
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.itens.update((lista) => [...lista, { tipo, obrigatorio: true }]);
    this.tipoNovo.set('');
    this.alterou();
  }

  remover(indice: number): void {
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
    const erroLocal = validarModelo(this.itens());
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.salvo.set(false);
    try {
      const gravados = await this.salvarModelo.executar(
        this.empresaId,
        this.itens(),
      );
      this.itens.set(gravados);
      this.salvos.set(gravados);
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
    this.salvo.set(false);
  }
}
