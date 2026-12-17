import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Icone } from '../../../../compartilhado/icone/icone';
import { formatarCnpj, type Empresa } from '../../dominio/empresa';
import {
  GRAUS_RISCO_OPCOES,
  REGIMES_OPCOES,
} from '../../dominio/perfil-fiscal';
import { TelaPerfilFiscalEmpresaService } from './tela-perfil-fiscal-empresa.service';

/** Perfil fiscal (design conn-u11): regime, grau de risco (1 a 3, limite do servidor), FAP e convenção padrão. */
@Component({
  selector: 'prax-perfil-fiscal-empresa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, RouterLink],
  providers: [TelaPerfilFiscalEmpresaService],
  templateUrl: './tela-perfil-fiscal-empresa.html',
  styleUrl: './tela-perfil-fiscal-empresa.scss',
})
export class TelaPerfilFiscalEmpresa {
  protected readonly servico = inject(TelaPerfilFiscalEmpresaService);

  // Getters: campo de classe que copia constante importada chega undefined no teste (ver DESVIOS, Rodada 3).
  protected get regimes() {
    return REGIMES_OPCOES;
  }

  protected get graus() {
    return GRAUS_RISCO_OPCOES;
  }

  protected readonly formatarCnpj = formatarCnpj;

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    void this.servico.carregar(id);
  }

  protected subtitulo(dados: Empresa): string {
    return `Razão social · CNPJ ${formatarCnpj(dados.cnpj)}`;
  }

  protected valorDo(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
