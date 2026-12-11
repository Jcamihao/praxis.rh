import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { brParaIso, mascararData } from '../../../../compartilhado/data-br';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { Toast } from '../../../../compartilhado/toast/toast';
import { CampoFormulario } from '../../../pessoas/apresentacao/campo-formulario/campo-formulario';
import { diaMes, errosFeriado, semanaCurta } from '../../dominio/mes-ponto';
import { TelaFeriadosService } from './tela-feriados.service';

/**
 * Feriados (Rodada 3): tela própria do ponto, com abas por ano.
 * Lista, remove com Desfazer e adiciona feriados e dias sem expediente do escritório.
 */
@Component({
  selector: 'prax-tela-feriados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CampoFormulario,
    EsqueletoLista,
    Icone,
    RouterLink,
    SecaoEditorial,
    Toast,
  ],
  providers: [TelaFeriadosService],
  templateUrl: './tela-feriados.html',
  styleUrl: './tela-feriados.scss',
})
export class TelaFeriados {
  protected readonly servico = inject(TelaFeriadosService);

  protected readonly dia = signal('');
  protected readonly nome = signal('');
  protected readonly erros = signal<{ dia?: string; nome?: string }>({});
  protected readonly mascararData = mascararData;
  protected readonly diaMes = diaMes;
  protected readonly semanaCurta = semanaCurta;

  constructor() {
    void this.servico.iniciar();
  }

  protected tentarDeNovo(): void {
    void this.servico.tentarDeNovo();
  }

  protected async adicionar(): Promise<void> {
    const form = { dia: this.dia(), nome: this.nome() };
    const erros = errosFeriado(form, this.servico.todos());
    this.erros.set(erros);
    const iso = brParaIso(form.dia);
    if (Object.keys(erros).length || !iso) return;
    const ok = await this.servico.adicionar({
      dia: iso,
      nome: form.nome.trim(),
    });
    if (ok) {
      this.dia.set('');
      this.nome.set('');
      this.erros.set({});
    }
  }
}
