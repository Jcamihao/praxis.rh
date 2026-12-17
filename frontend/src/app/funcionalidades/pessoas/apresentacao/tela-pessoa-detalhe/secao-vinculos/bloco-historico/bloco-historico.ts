import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  isoParaBr,
  mascararData,
} from '../../../../../../compartilhado/data-br';
import { AvisoErro } from '../../../../../../compartilhado/aviso-erro/aviso-erro';
import { EsqueletoLista } from '../../../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { SecaoEditorial } from '../../../../../../compartilhado/secao-editorial/secao-editorial';
import { TelaPessoaDetalheService } from '../../tela-pessoa-detalhe.service';
import { VinculosPessoaService } from '../vinculos-pessoa.service';

/** 02 Histórico contratual: linha do tempo do vínculo atual e o cartão "Como era neste dia". */
@Component({
  selector: 'prax-bloco-historico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, EsqueletoLista, SecaoEditorial],
  templateUrl: './bloco-historico.html',
  styleUrl: './bloco-historico.scss',
})
export class BlocoHistorico {
  protected readonly servico = inject(TelaPessoaDetalheService);
  protected readonly leitura = inject(VinculosPessoaService);
  protected readonly isoParaBr = isoParaBr;
  protected readonly mascararData = mascararData;
  protected readonly vinculo = computed(() => this.servico.vinculoDoHero());
  protected readonly dataDigitada = signal('');

  protected tentarDeNovo(): void {
    const v = this.vinculo();
    if (v) void this.leitura.carregar(v.id);
  }

  /** Máscara dd/mm/aaaa enquanto digita; o valor limpo vai à consulta. */
  protected digitar(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const mascarado = mascararData(campo.value);
    campo.value = mascarado;
    this.dataDigitada.set(mascarado);
  }

  protected consultar(evento: Event): void {
    evento.preventDefault();
    const v = this.vinculo();
    if (v) void this.leitura.consultarNaData(v.id, this.dataDigitada());
  }
}
