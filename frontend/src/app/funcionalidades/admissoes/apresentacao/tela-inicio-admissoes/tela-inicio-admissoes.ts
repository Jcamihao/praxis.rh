import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { saudacao } from '../../../inicio/dominio/saudacao';

interface InicioAdmissoes {
  total: number;
  exportadasSemana: number;
  indicadores: {
    abertas: number;
    comecamEm7Dias: number;
    comDocumentoParaConferir: number;
    atrasadas: number;
  };
  fila: {
    id: string;
    pessoaNome: string;
    empresaNome: string;
    cargo: string;
    diasAteInicio: number;
    pendentes: number;
    paraConferir: number;
  }[];
  estados: { status: string; total: number }[];
  empresas: { id: string; nome: string; abertas: number; atrasadas: number }[];
}

@Component({
  selector: 'prax-inicio-admissoes',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tela-inicio-admissoes.html',
  styleUrl: './tela-inicio-admissoes.scss',
})
export class TelaInicioAdmissoes {
  private readonly http = inject(HttpClient);
  private readonly sessao = inject(SessaoStore);
  protected readonly dados = signal<InicioAdmissoes | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal(false);
  protected readonly nome = computed(
    () => (this.sessao.perfil()?.nome ?? '').split(' ')[0],
  );
  protected readonly saudacao = saudacao(new Date());
  protected readonly data = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  })
    .format(new Date())
    .replace(/^./, (letra) => letra.toUpperCase());
  protected readonly status = [
    ['AGUARDANDO_CANDIDATO', 'Aguardando candidato'],
    ['EM_CONFERENCIA', 'Em conferência'],
    ['COMPLETA', 'Completa'],
    ['EXPORTADA', 'Exportada'],
  ];

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(false);
    try {
      this.dados.set(
        await firstValueFrom(
          this.http.get<InicioAdmissoes>('/admissoes/inicio'),
        ),
      );
    } catch {
      this.erro.set(true);
    } finally {
      this.carregando.set(false);
    }
  }

  protected quantidade(status: string): number {
    return (
      this.dados()?.estados.find((item) => item.status === status)?.total ?? 0
    );
  }
  protected proporcao(status: string): number {
    const maior = Math.max(
      0,
      ...this.status.map(([codigo]) => this.quantidade(codigo)),
    );
    return maior ? (this.quantidade(status) / maior) * 100 : 0;
  }

  protected prazo(dias: number): string {
    return dias < 0
      ? `atrasada há ${Math.abs(dias)} ${dias === -1 ? 'dia' : 'dias'}`
      : dias === 0
        ? 'Começa hoje'
        : `começa em ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  }
}
