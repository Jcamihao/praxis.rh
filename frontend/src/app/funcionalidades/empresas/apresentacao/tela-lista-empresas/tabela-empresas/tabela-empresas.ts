import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { formatarData } from '../../../../admissoes/dominio/formatar-data';
import { formatarCnpj, type Empresa } from '../../../dominio/empresa';

/** Empresas em tabela (desktop) ou em cartões (celular): o protótipo troca a estrutura, não só o CSS. */
@Component({
  selector: 'prax-tabela-empresas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, RouterLink],
  templateUrl: './tabela-empresas.html',
  styleUrl: './tabela-empresas.scss',
})
export class TabelaEmpresas {
  readonly empresas = input.required<Empresa[]>();
  readonly celular = input(false);

  protected formatarCnpj(cnpj: string): string {
    return formatarCnpj(cnpj);
  }

  protected dataCadastro(iso: string): string {
    return formatarData(iso);
  }
}
