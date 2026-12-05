import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { Icone } from '../icone/icone';
import { iniciais } from '../iniciais';
import { SairUseCase } from '../../funcionalidades/auth/aplicacao/sair.use-case';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import {
  PARAMETRO_AVISO,
  TEXTO_AVISO_ACESSO,
  VALOR_AVISO_ACESSO,
} from '../../funcionalidades/auth/apresentacao/aviso-acesso';

/**
 * Moldura do painel: topo preto com logo, navegação em pílula (só módulos
 * ativos), nome/papel e sair. O conteúdo das rotas filhas sai no outlet.
 */
@Component({
  selector: 'prax-moldura',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './moldura.html',
  styleUrl: './moldura.scss',
})
export class Moldura {
  protected readonly sessao = inject(SessaoStore);
  private readonly rota = inject(ActivatedRoute);
  protected readonly avisoAcesso = toSignal(
    this.rota.queryParamMap.pipe(
      map((parametros) =>
        parametros.get(PARAMETRO_AVISO) === VALOR_AVISO_ACESSO
          ? TEXTO_AVISO_ACESSO
          : null,
      ),
    ),
    { initialValue: null },
  );
  private readonly sair = inject(SairUseCase);
  private readonly router = inject(Router);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // No celular a barra rola: depois de cada navegação, o item ativo fica à vista.
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => setTimeout(() => this.mostrarItemAtivo(), 0));
    setTimeout(() => this.mostrarItemAtivo(), 0);
  }

  private mostrarItemAtivo(): void {
    const barra = this.elemento.nativeElement.querySelector('nav.pill');
    const ativo = barra?.querySelector<HTMLElement>('a.ativa');
    if (!barra || !ativo || typeof barra.scrollTo !== 'function') return;
    barra.scrollTo({
      left: ativo.offsetLeft - (barra.clientWidth - ativo.offsetWidth) / 2,
    });
  }

  protected readonly nome = computed(() => this.sessao.perfil()?.nome ?? '');
  protected readonly iniciais = computed(() => iniciais(this.nome()));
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
