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
import { Icone, type NomeIcone } from '../icone/icone';
import { iniciais } from '../iniciais';
import { SairUseCase } from '../../funcionalidades/auth/aplicacao/sair.use-case';
import {
  diasRestantesDoTeste,
  textoDiasDoTeste,
} from '../../funcionalidades/auth/dominio/teste';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { faixaDeAcesso } from '../../funcionalidades/auth/apresentacao/faixa-acesso';
import {
  PARAMETRO_AVISO,
  TEXTO_AVISO_ACESSO,
  VALOR_AVISO_ACESSO,
} from '../../funcionalidades/auth/apresentacao/aviso-acesso';

/**
 * Moldura do painel: topo preto com logo, navegação em pílula (só módulos
 * ativos), nome/papel e sair. O conteúdo das rotas filhas sai no outlet.
 */
type ItemDp = {
  rota: string;
  icone: NomeIcone;
  rotulo: string;
  exato: boolean;
  soAdmin: boolean;
};

/** Itens do grupo DP, na ordem do design. */
const ITENS_DP: ItemDp[] = [
  {
    rota: '/dp',
    icone: 'layout-dashboard',
    rotulo: 'Painel de saúde',
    exato: true,
    soAdmin: false,
  },
  {
    rota: '/dp/afastamentos',
    icone: 'ausencias',
    rotulo: 'Afastamentos',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/aso',
    icone: 'admissoes',
    rotulo: 'ASO',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/cat',
    icone: 'triangle-alert',
    rotulo: 'CAT',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/pgr',
    icone: 'shield-alert',
    rotulo: 'PGR',
    exato: false,
    soAdmin: true,
  },
  {
    rota: '/dp/checklists',
    icone: 'clipboard-list',
    rotulo: 'Checklists',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/periodicidade',
    icone: 'calendar-range',
    rotulo: 'Periodicidade',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/calendario',
    icone: 'calendar-range',
    rotulo: 'Calendário',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/conferencia',
    icone: 'clipboard-check',
    rotulo: 'Conferência',
    exato: false,
    soAdmin: false,
  },
  {
    rota: '/dp/desligamentos',
    icone: 'file-minus',
    rotulo: 'Desligamentos',
    exato: false,
    soAdmin: false,
  },
];

type GrupoNavegacao = 'admissoes' | 'cadastros' | 'tempo' | 'folha' | 'dp';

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

  /** PGR é só do administrador; o servidor é a barreira real. */
  protected readonly itensDp = computed(() =>
    ITENS_DP.filter((item) => !item.soAdmin || this.sessao.ehAdmin()),
  );

  protected readonly nome = computed(() => this.sessao.perfil()?.nome ?? '');
  protected readonly iniciais = computed(() => iniciais(this.nome()));
  protected readonly email = computed(() => this.sessao.perfil()?.email ?? '');
  /** Aviso do teste grátis: 0 (sem aviso) para conta sem testeAte ou com o prazo vencido. */
  protected readonly diasDeTeste = computed(() =>
    diasRestantesDoTeste(this.sessao.perfil()?.testeAte, new Date()),
  );
  protected readonly textoDiasDoTeste = textoDiasDoTeste;
  /** Faixa de assinatura: null quando a conta está liberada ou bloqueada. */
  protected readonly faixaAcesso = computed(() =>
    faixaDeAcesso(this.sessao.acesso(), this.sessao.ehAdmin()),
  );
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
