import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { AvisoErro } from '../../../../../../compartilhado/aviso-erro/aviso-erro';
import { DicaSensivel } from '../../../../../../compartilhado/dica-sensivel/dica-sensivel';
import { EsqueletoLista } from '../../../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../../compartilhado/secao-editorial/secao-editorial';
import { TelaPessoaDetalheService } from '../../tela-pessoa-detalhe.service';
import { VinculosPessoaService } from '../vinculos-pessoa.service';

/** 03 Exceções: desligamentos por justa causa em estabilidade. O motivo só aparece ao clicar. */
@Component({
  selector: 'prax-bloco-excecoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DicaSensivel, EsqueletoLista, Icone, SecaoEditorial],
  templateUrl: './bloco-excecoes.html',
  styleUrl: './bloco-excecoes.scss',
})
export class BlocoExcecoes {
  protected readonly servico = inject(TelaPessoaDetalheService);
  protected readonly leitura = inject(VinculosPessoaService);
  protected readonly vinculo = computed(() => this.servico.vinculoDoHero());
}
