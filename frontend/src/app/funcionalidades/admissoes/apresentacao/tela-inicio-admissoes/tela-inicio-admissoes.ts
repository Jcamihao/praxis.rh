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
import { dataPorExtenso, saudacao } from '../../../inicio/dominio/saudacao';
import { Icone } from '../../../../compartilhado/icone/icone';
import { pluralizar } from '../../dominio/plural';
import {
  rotuloStatus,
  type StatusAdmissao,
} from '../../dominio/status-admissao';

/** Resposta de GET /admissoes/inicio (Visão geral do Início de admissões). */
export interface InicioAdmissoes {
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
  imports: [Icone, RouterLink],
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
  protected readonly data = dataPorExtenso(new Date());
  /** Etapas da seção 03, na ordem do protótipo. */
  protected readonly etapas: readonly StatusAdmissao[] = [
    'AGUARDANDO_CANDIDATO',
    'EM_CONFERENCIA',
    'COMPLETA',
    'EXPORTADA',
  ];
  protected readonly rotuloStatus = rotuloStatus;
  protected readonly pluralizar = pluralizar;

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

  protected quantidade(status: StatusAdmissao): number {
    return (
      this.dados()?.estados.find((item) => item.status === status)?.total ?? 0
    );
  }

  /** A barra mais cheia da seção é a de maior quantidade (100%). */
  protected proporcao(status: StatusAdmissao): number {
    const maior = Math.max(
      0,
      ...this.etapas.map((etapa) => this.quantidade(etapa)),
    );
    return maior ? (this.quantidade(status) / maior) * 100 : 0;
  }

  protected prazo(dias: number): string {
    return dias < 0
      ? `atrasada há ${pluralizar(Math.abs(dias), 'dia', 'dias')}`
      : dias === 0
        ? 'começa hoje'
        : `começa em ${pluralizar(dias, 'dia', 'dias')}`;
  }

  /** Só ganha pílula o prazo de quem ainda age no prazo: em até 7 dias. */
  protected prazoDestaque(dias: number): boolean {
    return dias <= 7;
  }

  protected prazoAtrasado(dias: number): boolean {
    return dias < 0;
  }
}
