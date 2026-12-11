import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  signal,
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
type GrupoNavegacao = 'admissoes' | 'cadastros' | 'tempo' | 'folha';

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
  protected readonly menuAberto = signal(false);
  protected readonly grupoAberto = signal<GrupoNavegacao | null>(null);

  protected readonly nome = computed(() => this.sessao.perfil()?.nome ?? '');
  protected readonly iniciais = computed(() => iniciais(this.nome()));
  protected readonly email = computed(() => this.sessao.perfil()?.email ?? '');
  protected readonly papel = computed(() =>
    this.sessao.ehAdmin() ? 'Administrador' : 'Analista',
  );

  protected alternarGrupo(grupo: GrupoNavegacao): void {
    this.grupoAberto.update((atual) => (atual === grupo ? null : grupo));
  }

  protected fecharGrupo(): void {
    this.grupoAberto.set(null);
  }

  /** Clique fora ou Escape fecha o grupo aberto. */
  @HostListener('document:click', ['$event'])
  protected aoClicarFora(evento: Event): void {
    if (!(evento.target as Element).closest('.grupo')) this.fecharGrupo();
  }

  @HostListener('document:keydown.escape')
  protected aoEscape(): void {
    this.fecharGrupo();
    this.fecharMenu();
  }

  protected alternarMenu(): void {
    this.menuAberto.update((aberto) => !aberto);
  }

  protected fecharMenu(): void {
    this.menuAberto.set(false);
  }

  protected async sairDoSistema(emTodos = false): Promise<void> {
    this.fecharMenu();
    try {
      await this.sair.executar(emTodos);
    } finally {
      await this.router.navigate(['/login']);
    }
  }
}
