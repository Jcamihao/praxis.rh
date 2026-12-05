import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { brParaIso, mascararData } from '../../../../../compartilhado/data-br';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { CampoFormulario } from '../../../../pessoas/apresentacao/campo-formulario/campo-formulario';
import { diaMes, errosFeriado, semanaCurta } from '../../../dominio/mes-ponto';
import type { FeriadoPonto } from '../../../dominio/ponto';
import { TelaPontoPessoaService } from '../tela-ponto-pessoa.service';

/** Aba Feriados: os do escritório por ano, com Desfazer ao remover, e o formulário para adicionar. */
@Component({
  selector: 'prax-aba-feriados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoFormulario, Icone, SecaoEditorial],
  templateUrl: './aba-feriados.html',
  styleUrl: './aba-feriados.scss',
})
export class AbaFeriados {
  protected readonly servico = inject(TelaPontoPessoaService);
  readonly ano = input.required<number>();
  /** Null enquanto carrega ou quando a leitura falhou. */
  readonly feriados = input.required<FeriadoPonto[] | null>();
  readonly erroLeitura = input<string | null>(null);

  protected readonly dia = signal('');
  protected readonly nome = signal('');
  protected readonly erros = signal<{ dia?: string; nome?: string }>({});
  protected readonly mascararData = mascararData;
  protected readonly ordenados = computed(() =>
    [...(this.feriados() ?? [])].sort((a, b) => a.dia.localeCompare(b.dia)),
  );
  protected readonly contagem = computed(() => {
    const n = this.ordenados().length;
    return `${n} ${n === 1 ? 'data' : 'datas'}.`;
  });

  protected readonly diaMes = diaMes;
  protected readonly semanaCurta = semanaCurta;

  protected async adicionar(): Promise<void> {
    const form = { dia: this.dia(), nome: this.nome() };
    const erros = errosFeriado(form, this.ordenados());
    this.erros.set(erros);
    const iso = brParaIso(form.dia);
    if (Object.keys(erros).length || !iso) return;
    const ok = await this.servico.adicionarFeriado({
      dia: iso,
      nome: form.nome.trim(),
    });
    if (ok) {
      this.dia.set('');
      this.nome.set('');
    }
  }
}
