import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';

type Canal = 'EMAIL' | 'WHATSAPP';
interface Configuracao {
  ativo: boolean;
  canal: Canal;
  dias: number[];
  repetirACadaDias: number;
  hora: string;
}
interface Historico {
  id: string;
  admissaoId: string;
  pessoaNome: string;
  empresaNome: string;
  descricao: string;
  canal: string;
  resultado: string;
  motivo: string | null;
  enviadoEm: string;
}
interface PaginaHistorico {
  itens: Historico[];
  total: number;
}

/** Traços dos ícones do design (stroke 2, viewBox 24). */
const ICONE = {
  email: 'M2 4h20v16H2zM22 7l-10 6L2 7',
  whatsapp: 'M7.9 20A9 9 0 1 0 4 16.1L2 22z',
  sms: 'M5 2h14v20H5zM12 18h.01',
} as const;

type EstadoCartao = 'ativo' | 'naoconf' | 'indisp';
interface CartaoCanal {
  chave: Canal | null;
  rotulo: string;
  icone: string;
  descricao: string;
  estado: EstadoCartao;
  selo: string;
}

/** O mesmo trio da referência: só e-mail é selecionável de fato; SMS não existe no back-end. */
const CARTOES: readonly CartaoCanal[] = [
  {
    chave: 'EMAIL',
    rotulo: 'E-mail',
    icone: ICONE.email,
    descricao: 'Sai de avisos@praxis.rh. Mais simples de auditar.',
    estado: 'ativo',
    selo: 'Ativo',
  },
  {
    chave: 'WHATSAPP',
    rotulo: 'WhatsApp',
    icone: ICONE.whatsapp,
    descricao: 'Precisa de uma conta comercial verificada.',
    estado: 'naoconf',
    selo: 'Não configurado',
  },
  {
    chave: null,
    rotulo: 'SMS',
    icone: ICONE.sms,
    descricao: 'Ainda não está disponível no praxis.rh.',
    estado: 'indisp',
    selo: 'Indisponível',
  },
];

/** Texto da mensagem do design: o que vem entre { } é campo variável. */
const MENSAGEM: readonly string[] = [
  'Olá, ',
  '{nome}',
  '! Para sua admissão na ',
  '{empresa}',
  ' ainda falta: ',
  '{o que falta}',
  '. Envie por aqui: ',
  '{link}',
];

interface TrechoPrevia {
  texto: string;
  variavel: boolean;
}

@Component({
  selector: 'prax-configuracoes',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-configuracoes.html',
  styleUrl: './tela-configuracoes.scss',
})
export class TelaConfiguracoes {
  protected readonly cartoes = CARTOES;
  protected readonly horas = [
    '08:00',
    '09:00',
    '10:00',
    '11:00',
    '12:00',
    '14:00',
    '16:00',
    '18:00',
  ];
  private readonly http = inject(HttpClient);
  private readonly sessao = inject(SessaoStore);
  protected readonly escritorio = computed(
    () => this.sessao.perfil()?.escritorio.nome ?? '',
  );
  protected readonly aba = signal<'regras' | 'historico'>('regras');
  protected readonly carregando = signal(true);
  protected readonly carregada = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal('');
  protected readonly sucesso = signal(false);
  protected readonly config = signal<Configuracao>({
    ativo: false,
    canal: 'EMAIL',
    dias: [7, 3, 1],
    repetirACadaDias: 2,
    hora: '09:00',
  });
  protected readonly historico = signal<PaginaHistorico | null>(null);
  protected readonly carregandoHistorico = signal(false);
  protected readonly erroHistorico = signal(false);
  protected readonly pagina = signal(1);
  protected readonly erroDia = signal('');
  protected novoDia = '';
  /** O maior prazo primeiro, como na referência. */
  protected readonly prazos = computed(() =>
    [...this.config().dias].sort((a, b) => b - a),
  );
  protected readonly previa = signal<readonly TrechoPrevia[]>(
    MENSAGEM.map((texto) => ({
      texto: texto.startsWith('{') ? texto.slice(1, -1) : texto,
      variavel: texto.startsWith('{'),
    })),
  );
  /** Cabeçalho da prévia: o canal escolhido e o remetente fixo do design. */
  protected readonly canalPrevia = computed(() => {
    const cartao =
      CARTOES.find((c) => c.chave === this.config().canal) ?? CARTOES[0];
    return {
      icone: cartao.icone,
      rotulo: `${cartao.rotulo} · de avisos@praxis.rh`,
    };
  });
  constructor() {
    void this.carregar();
  }
  protected async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set('');
    try {
      this.config.set(
        await firstValueFrom(
          this.http.get<Configuracao>('/configuracao-lembretes'),
        ),
      );
      this.carregada.set(true);
    } catch {
      this.erro.set('Não foi possível carregar as configurações.');
    } finally {
      this.carregando.set(false);
    }
  }
  protected atualizar(patch: Partial<Configuracao>): void {
    this.config.update((atual) => ({ ...atual, ...patch }));
    this.sucesso.set(false);
  }
  protected selecionarCanal(cartao: CartaoCanal): void {
    if (cartao.chave) this.atualizar({ canal: cartao.chave });
  }
  /** Só dígitos, até dois, como no campo "+ dia" da referência. */
  protected somenteDigitos(valor: string | null): string {
    this.erroDia.set('');
    return (valor ?? '').replace(/\D/g, '').slice(0, 2);
  }
  protected adicionarDia(): void {
    const valor = Number(this.novoDia);
    if (!Number.isInteger(valor) || valor < 1 || valor > 30) {
      this.erroDia.set('Use um número de 1 a 30.');
      return;
    }
    if (this.config().dias.includes(valor)) {
      this.erroDia.set('Esse prazo já está na lista.');
      return;
    }
    if (this.config().dias.length >= 8) {
      this.erroDia.set('Use no máximo oito prazos.');
      return;
    }
    this.atualizar({ dias: [...this.config().dias, valor] });
    this.novoDia = '';
    this.erroDia.set('');
  }
  protected removerDia(valor: number): void {
    if (this.config().dias.length <= 1) {
      this.erroDia.set('Deixe pelo menos um prazo.');
      return;
    }
    this.atualizar({ dias: this.config().dias.filter((dia) => dia !== valor) });
    this.erroDia.set('');
  }
  protected mudarRepeticao(valor: string | null): void {
    this.atualizar({
      repetirACadaDias: Number(this.somenteDigitos(valor)) || 0,
    });
  }
  protected async salvar(): Promise<void> {
    const config = this.config();
    if (
      !Number.isInteger(config.repetirACadaDias) ||
      config.repetirACadaDias < 1 ||
      config.repetirACadaDias > 30
    ) {
      this.erro.set('Informe uma repetição entre 1 e 30 dias.');
      return;
    }
    this.salvando.set(true);
    this.erro.set('');
    this.sucesso.set(false);
    try {
      this.config.set(
        await firstValueFrom(
          this.http.put<Configuracao>('/configuracao-lembretes', config),
        ),
      );
      this.sucesso.set(true);
    } catch {
      this.erro.set(
        'Não foi possível salvar as configurações. Tente novamente.',
      );
    } finally {
      this.salvando.set(false);
    }
  }
  protected dataEnvio(valor: string): string {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .format(new Date(valor))
      .replace(', ', ' às ');
  }
  protected resultado(valor: string): string {
    return (
      (
        {
          ENVIADO: 'Enviado',
          ENTREGUE: 'Entregue',
          FALHOU: 'Falhou',
          PULADO: 'Não enviado',
        } as Record<string, string>
      )[valor] ?? valor
    );
  }
  protected canal(valor: string): string {
    return valor === 'EMAIL'
      ? 'E-mail'
      : valor === 'WHATSAPP'
        ? 'WhatsApp'
        : valor;
  }
  protected iconeCanal(valor: string): string {
    return valor === 'WHATSAPP' ? ICONE.whatsapp : ICONE.email;
  }

  protected mudarAba(aba: 'regras' | 'historico'): void {
    this.aba.set(aba);
    if (aba === 'historico' && !this.historico())
      void this.carregarHistorico(1);
  }
  protected async carregarHistorico(pagina: number): Promise<void> {
    this.carregandoHistorico.set(true);
    this.erroHistorico.set(false);
    try {
      this.historico.set(
        await firstValueFrom(
          this.http.get<PaginaHistorico>('/lembretes-enviados', {
            params: { pagina, limite: 20 },
          }),
        ),
      );
      this.pagina.set(pagina);
    } catch {
      this.erroHistorico.set(true);
    } finally {
      this.carregandoHistorico.set(false);
    }
  }
}
