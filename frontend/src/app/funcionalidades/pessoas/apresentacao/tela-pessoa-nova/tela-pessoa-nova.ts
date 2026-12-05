import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icone } from '../../../../compartilhado/icone/icone';
import { TelaPessoaNovaService } from './tela-pessoa-nova.service';

/** Nova pessoa (design "Pessoas"): nome, vínculo com empresa, cargo, área e gestor. */
@Component({
  selector: 'prax-tela-pessoa-nova',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icone],
  providers: [TelaPessoaNovaService],
  templateUrl: './tela-pessoa-nova.html',
  styleUrl: './tela-pessoa-nova.scss',
})
export class TelaPessoaNova {
  protected readonly servico = inject(TelaPessoaNovaService);
  private readonly router = inject(Router);

  constructor() {
    void this.servico.carregarEmpresas();
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    const id = await this.servico.salvar();
    if (id) await this.router.navigate(['/pessoas', id]);
  }
}
