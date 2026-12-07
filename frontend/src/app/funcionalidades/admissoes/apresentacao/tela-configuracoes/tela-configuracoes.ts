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

@Component({
  selector: 'prax-configuracoes',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-configuracoes.html',
  styleUrl: './tela-configuracoes.scss',
})
export class TelaConfiguracoes {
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
    this.atualizar({
      dias: [...this.config().dias, valor].sort((a, b) => b - a),
    });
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
