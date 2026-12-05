import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  ActivatedRoute,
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
