import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Icone } from '../../../../compartilhado/icone/icone';
import { TIPOS_DOCUMENTO_PADRAO } from '../../../../compartilhado/rotulos-documento';
import { formatarCnpj } from '../../dominio/empresa';
import { LIMITE_ITENS_MODELO } from '../../dominio/modelo-documentos';
import { ItensModelo } from './itens-modelo/itens-modelo';
import { NovoDocumento } from './novo-documento/novo-documento';
import { TelaModeloEmpresaService } from './tela-modelo-empresa.service';

/** Modelo de documentos (design "Painel", Modelo): edição só para ADMIN; ANALISTA lê. */
@Component({
  selector: 'prax-modelo-empresa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, ItensModelo, NovoDocumento, RouterLink],
  providers: [TelaModeloEmpresaService],
  templateUrl: './tela-modelo-empresa.html',
  styleUrl: './tela-modelo-empresa.scss',
})
export class TelaModeloEmpresa {
  protected readonly servico = inject(TelaModeloEmpresaService);

  // Getters: campo de classe que copia constante importada chega undefined no teste (ver DESVIOS, Rodada 3).
  protected get limite(): number {
    return LIMITE_ITENS_MODELO;
  }

  protected get tiposSugeridos(): readonly string[] {
    return TIPOS_DOCUMENTO_PADRAO;
  }
  protected readonly formatarCnpj = formatarCnpj;

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    void this.servico.carregar(id);
  }

  protected resumo(): string {
    const total = this.servico.itens().length;
    return `${total} ${total === 1 ? 'documento' : 'documentos'} · ${this.servico.obrigatorios()} obrigatórios`;
  }
}
