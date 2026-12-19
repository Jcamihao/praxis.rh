import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import {
  rotuloModulo,
  type DadosEdicaoUsuario,
  type Modulo,
  type Papel,
  type Usuario,
} from '../../../dominio/usuario';

/** Diálogo "Alterar acesso": papel e módulos. Módulos só aparecem para ANALISTA. */
@Component({
  selector: 'prax-dialogo-editar-usuario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-editar-usuario.html',
  styleUrl: '../dialogos.scss',
})
export class DialogoEditarUsuario implements OnInit {
  readonly usuario = input.required<Usuario>();
  readonly modulosContratados = input.required<Modulo[]>();
  readonly editaModulos = input(true);
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<DadosEdicaoUsuario>();
  readonly fechar = output<void>();

  protected readonly papel = signal<Papel>('ANALISTA');
  protected readonly marcados = signal<Modulo[]>([]);
  protected readonly mostrarModulos = computed(
    () => this.editaModulos() && this.papel() === 'ANALISTA',
  );
  protected readonly rotuloModulo = rotuloModulo;

  ngOnInit(): void {
    this.papel.set(this.usuario().papel);
    this.marcados.set(this.usuario().modulos ?? []);
  }

  protected escolherPapel(evento: Event): void {
    this.papel.set(
      (evento.target as HTMLSelectElement).value === 'ADMIN'
        ? 'ADMIN'
        : 'ANALISTA',
    );
  }

  protected alternarModulo(modulo: Modulo, evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.marcados.update((atuais) =>
      marcado
        ? [...atuais, modulo]
        : atuais.filter((atual) => atual !== modulo),
    );
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.ocupado()) return;
    this.salvar.emit({ papel: this.papel(), modulos: this.marcados() });
  }
}
