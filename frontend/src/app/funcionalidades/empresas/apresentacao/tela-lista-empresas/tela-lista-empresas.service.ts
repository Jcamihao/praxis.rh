import { computed, inject, Injectable, signal } from '@angular/core';
import type { Pagina } from '../../../../compartilhado/pagina';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarEmpresasUseCase } from '../../aplicacao/listar-empresas.use-case';
import type { Empresa } from '../../dominio/empresa';

/** Página de 50 (design Painel: "até 50 por página"). */
const TAMANHO_PAGINA = 50;

/** Estado da tela Empresas: página atual, formulário inline aberto e aviso de cadastro. */
@Injectable()
export class TelaListaEmpresasService {
  private readonly listar = inject(ListarEmpresasUseCase);
  private temporizadorAviso: ReturnType<typeof setTimeout> | undefined;

  readonly tamanhoPagina = TAMANHO_PAGINA;
  readonly pagina = signal(1);
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly formularioAberto = signal(false);
  readonly aviso = signal<string | null>(null);
  private readonly dados = signal<Pagina<Empresa>>({ itens: [], total: 0 });

  readonly itens = computed(() => this.dados().itens);
  readonly total = computed(() => this.dados().total);
  readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.total() / TAMANHO_PAGINA)),
  );
  /** Posição do primeiro e do último item da página, para "Mostrando 1–20 de 45". */
  readonly primeiro = computed(() => (this.pagina() - 1) * TAMANHO_PAGINA + 1);
  readonly ultimo = computed(() => this.primeiro() + this.itens().length - 1);

  async procurar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      this.dados.set(await this.listar.executar(this.pagina(), TAMANHO_PAGINA));
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(
          falha,
          'Não deu para carregar as empresas. Tente de novo.',
        ),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  mudarPagina(destino: number): void {
    if (
      destino < 1 ||
      destino > this.totalPaginas() ||
      destino === this.pagina()
    )
      return;
    this.pagina.set(destino);
    void this.procurar();
  }

  abrirFormulario(): void {
    this.formularioAberto.set(true);
  }

  fecharFormulario(): void {
    this.formularioAberto.set(false);
  }

  aoCriar(): void {
    this.formularioAberto.set(false);
    this.pagina.set(1);
    void this.procurar();
    this.mostrarAviso('Empresa cadastrada.');
  }

  /** Toast do design: some sozinho em 3,6 s. */
  mostrarAviso(texto: string): void {
    this.aviso.set(texto);
    if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => this.aviso.set(null), 3600);
  }
}
