import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { SairUseCase } from '../funcionalidades/auth/aplicacao/sair.use-case';
import { SessaoStore } from '../funcionalidades/auth/aplicacao/sessao.store';

/**
 * Moldura do painel: topo preto com logo, navegação em pílula (só módulos
 * ativos), nome/papel e sair. O conteúdo das rotas filhas sai no outlet.
 */
@Component({
  selector: 'prax-moldura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './moldura.html',
  styleUrl: './moldura.scss',
})
export class Moldura {
  protected readonly sessao = inject(SessaoStore);
  private readonly sair = inject(SairUseCase);
  private readonly router = inject(Router);

  protected readonly nome = computed(() => this.sessao.perfil()?.nome ?? '');
  protected readonly papel = computed(() =>
    this.sessao.ehAdmin() ? 'Administrador' : 'Analista',
  );

  protected async sairDoSistema(): Promise<void> {
    try {
      await this.sair.executar();
    } finally {
      await this.router.navigate(['/login']);
    }
  }
}
