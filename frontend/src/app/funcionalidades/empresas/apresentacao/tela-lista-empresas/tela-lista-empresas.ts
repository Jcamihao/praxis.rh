import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { Toast } from '../../../../compartilhado/toast/toast';
import { Viewport } from '../../../../compartilhado/viewport';
import { pluralizar } from '../../../admissoes/dominio/plural';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { FormularioNovaEmpresa } from './formulario-nova-empresa/formulario-nova-empresa';
import { TabelaEmpresas } from './tabela-empresas/tabela-empresas';
import { TelaListaEmpresasService } from './tela-lista-empresas.service';

/** Lista de empresas (design "Painel", Empresas): cadastro só para ADMIN; ANALISTA só lê. */
@Component({
  selector: 'prax-lista-empresas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormularioNovaEmpresa, Icone, TabelaEmpresas, Toast],
  providers: [TelaListaEmpresasService],
  templateUrl: './tela-lista-empresas.html',
  styleUrl: './tela-lista-empresas.scss',
})
export class TelaListaEmpresas {
  protected readonly servico = inject(TelaListaEmpresasService);
  protected readonly viewport = inject(Viewport);
  protected readonly podeCadastrar = inject(SessaoStore).ehAdmin;

  protected readonly subtitulo = computed(() =>
    this.servico.carregando() || this.servico.erro() !== null
      ? 'Empresas-clientes do escritório.'
      : `${pluralizar(this.servico.total(), 'empresa-cliente', 'empresas-clientes')}.`,
  );

  constructor() {
    void this.servico.procurar();
  }
}
