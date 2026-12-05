import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Pagina } from '../../../../compartilhado/pagina';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { formatarData } from '../../../admissoes/dominio/formatar-data';
import { pluralizar } from '../../../admissoes/dominio/plural';
import { ListarEmpresasUseCase } from '../../aplicacao/listar-empresas.use-case';
import { formatarCnpj, type Empresa } from '../../dominio/empresa';
import { DialogoNovaEmpresa } from './dialogo-nova-empresa/dialogo-nova-empresa';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Lista de empresas (TELAS-R1 §1.5): cadastro só para ADMIN; ANALISTA só lê. */
@Component({
  selector: 'prax-lista-empresas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, RouterLink, DialogoNovaEmpresa],
  templateUrl: './tela-lista-empresas.html',
  styleUrl: './tela-lista-empresas.scss',
})
export class TelaListaEmpresas {
  private readonly listar = inject(ListarEmpresasUseCase);
  private readonly sessao = inject(SessaoStore);

  protected readonly podeCadastrar = this.sessao.ehAdmin;
  protected readonly pagina = signal(1);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly dialogoAberto = signal(false);
  private readonly dados = signal<Pagina<Empresa>>({ itens: [], total: 0 });

  protected readonly itens = computed(() => this.dados().itens);
  protected readonly total = computed(() => this.dados().total);
  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.total() / this.tamanhoPagina())),
  );

  constructor() {
    void this.procurar();
  }

  protected async procurar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      this.dados.set(
        await this.listar.executar(this.pagina(), this.tamanhoPagina()),
      );
    } catch {
      this.erro.set('Não deu para carregar as empresas. Tente de novo.');
    } finally {
      this.carregando.set(false);
    }
  }

  protected mudarPagina(destino: number): void {
    if (
      destino < 1 ||
      destino > this.totalPaginas() ||
      destino === this.pagina()
    )
      return;
    this.pagina.set(destino);
    void this.procurar();
  }

  protected abrirDialogo(): void {
    this.dialogoAberto.set(true);
  }

  protected fecharDialogo(): void {
    this.dialogoAberto.set(false);
  }

  protected aoCriar(): void {
    this.dialogoAberto.set(false);
    this.pagina.set(1);
    void this.procurar();
  }

  protected formatarCnpj(cnpj: string): string {
    return formatarCnpj(cnpj);
  }

  protected readonly pluralizar = pluralizar;

  protected dataCadastro(iso: string): string {
    return formatarData(iso);
  }

  private tamanhoPagina(): number {
    return 20;
  }
}
