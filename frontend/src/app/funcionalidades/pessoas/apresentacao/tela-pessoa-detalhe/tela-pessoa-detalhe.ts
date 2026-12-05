import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatarDataIso } from '../../../../compartilhado/data-iso';
import {
  formatarCpf,
  formatarTelefone,
} from '../../../admissoes/dominio/mascaras';
import {
  rotuloStatus,
  type StatusAdmissao,
} from '../../../admissoes/dominio/status-admissao';
import { rotuloVinculo, type VinculoPessoa } from '../../dominio/cadastro';
import {
  TelaPessoaDetalheService,
  type RascunhoDados,
  type RascunhoVinculo,
} from './tela-pessoa-detalhe.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Pessoa (detalhe): dados pessoais e vínculos. Edita só o que a API aceita (CONTRATO-PESSOAS). */
@Component({
  selector: 'prax-tela-pessoa-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, RouterLink],
  providers: [TelaPessoaDetalheService],
  templateUrl: './tela-pessoa-detalhe.html',
  styleUrl: './tela-pessoa-detalhe.scss',
})
export class TelaPessoaDetalhe implements OnInit {
  protected readonly servico = inject(TelaPessoaDetalheService);
  private readonly rota = inject(ActivatedRoute);
  protected readonly formatarDataIso = formatarDataIso;
  protected readonly formatarCpf = formatarCpf;
  protected readonly formatarTelefone = formatarTelefone;
  protected readonly rotuloVinculo = rotuloVinculo;

  ngOnInit(): void {
    this.recarregarTela();
  }

  protected recarregarTela(): void {
    void this.servico.carregar(this.rota.snapshot.paramMap.get('id') ?? '');
  }

  /** O contrato manda o status em caixa alta; a tela mostra o rótulo humano. */
  protected rotuloAdmissao(status: string): string {
    return rotuloStatus(status as StatusAdmissao);
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected campoDados(campo: keyof RascunhoDados, evento: Event): void {
    const atual = this.servico.rascunhoDados();
    if (atual)
      this.servico.rascunhoDados.set({
        ...atual,
        [campo]: this.valorDe(evento),
      });
  }

  protected campoVinculo(campo: keyof RascunhoVinculo, evento: Event): void {
    this.servico.definirVinculo(campo, this.valorDe(evento));
  }

  protected gestorDe(vinculo: VinculoPessoa): string {
    if (!vinculo.gestorVinculoId) return 'Sem gestor';
    return (
      this.servico.nomesVinculos().get(vinculo.gestorVinculoId) ??
      'Gestor definido'
    );
  }

  protected editarVinculo(vinculo: VinculoPessoa): void {
    void this.servico.iniciarEdicaoVinculo(vinculo);
  }

  protected salvarVinculo(vinculo: VinculoPessoa): void {
    void this.servico.salvarVinculo(vinculo);
  }
}
