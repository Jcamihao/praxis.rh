import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { EsqueletoLista } from '../../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { PilulaDp } from '../../../../../compartilhado/pilula-status/pilula-status';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { SecaoPanoramaService } from './secao-panorama.service';

/** Aba Panorama: Ponto, Férias e Afastamentos de cada vínculo, só leitura. Bloco de módulo desligado não aparece. */
@Component({
  selector: 'prax-secao-panorama',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, EsqueletoLista, Icone, PilulaDp, SecaoEditorial],
  providers: [SecaoPanoramaService],
  templateUrl: './secao-panorama.html',
  styleUrl: './secao-panorama.scss',
})
export class SecaoPanorama implements OnInit {
  protected readonly servico = inject(SecaoPanoramaService);
  readonly pessoaId = input.required<string>();

  ngOnInit(): void {
    this.recarregar();
  }

  protected recarregar(): void {
    void this.servico.iniciar(this.pessoaId());
  }
}
