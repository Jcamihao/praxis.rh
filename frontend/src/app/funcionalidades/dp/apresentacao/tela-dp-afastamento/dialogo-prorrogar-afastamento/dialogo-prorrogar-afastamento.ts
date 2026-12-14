import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { brParaIso } from '../../../../../compartilhado/data-br';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import type { Prorrogacao } from '../../../dominio/afastamento';
import {
  validarProrrogacao,
  type FormularioProrrogacao,
} from '../../../dominio/formularios/formulario-afastamento';
import type { ErrosFormulario } from '../../../dominio/formularios/mensagens-formulario';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { CampoDataDp } from '../../campo-data-dp/campo-data-dp';

/** Modal "Registrar prorrogação": novo início e novo fim; entrega as datas em AAAA-MM-DD. */
@Component({
  selector: 'prax-dialogo-prorrogar-afastamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoDataDp, DialogoModal],
  templateUrl: './dialogo-prorrogar-afastamento.html',
  styleUrl: './dialogo-prorrogar-afastamento.scss',
})
export class DialogoProrrogarAfastamento {
  /** Fim atual em dd/mm/aaaa, para a explicação. */
  readonly fimAtual = input.required<string>();
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly prorrogar = output<Prorrogacao>();
  readonly fechar = output<void>();

  protected readonly formulario = signal<FormularioProrrogacao>({
    inicio: '',
    fim: '',
  });
  protected readonly erros = signal<
    ErrosFormulario<keyof FormularioProrrogacao>
  >({});
  protected readonly podeSalvar = computed(() => {
    const f = this.formulario();
    return (
      f.inicio.length === 10 &&
      f.fim.length === 10 &&
      !this.salvando() &&
      !this.aviso()?.desconhecido
    );
  });

  protected atualizar(campo: keyof FormularioProrrogacao, valor: string): void {
    this.formulario.update((atual) => ({ ...atual, [campo]: valor }));
  }

  protected confirmar(): void {
    const erros = validarProrrogacao(this.formulario());
    this.erros.set(erros);
    const inicio = brParaIso(this.formulario().inicio);
    const fim = brParaIso(this.formulario().fim);
    if (Object.keys(erros).length === 0 && inicio && fim)
      this.prorrogar.emit({ inicio, fim });
  }
}
