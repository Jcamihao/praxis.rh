import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import {
  rotuloModulo,
  TAMANHO_EMAIL_MAX,
  TAMANHO_NOME_MAX,
  temErro,
  validarNovoUsuario,
  modulosParaCriar,
  type DadosNovoUsuario,
  type ErrosNovoUsuario,
  type Modulo,
  type Papel,
} from '../../../dominio/usuario';

/** Diálogo "Novo usuário": nenhum módulo marcado = todos. ADMIN não recebe módulos. */
@Component({
  selector: 'prax-dialogo-novo-usuario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoModal],
  templateUrl: './dialogo-novo-usuario.html',
  styleUrl: '../dialogos.scss',
})
export class DialogoNovoUsuario {
  readonly modulosContratados = input.required<Modulo[]>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<DadosNovoUsuario>();
  readonly fechar = output<void>();

  protected readonly nome = signal('');
  protected readonly email = signal('');
  protected readonly papel = signal<Papel>('ANALISTA');
  protected readonly marcados = signal<Modulo[]>([]);
  protected readonly erros = signal<ErrosNovoUsuario>({});
  protected readonly mostrarModulos = computed(
    () => this.papel() === 'ANALISTA',
  );
  protected readonly tamanhoNome = TAMANHO_NOME_MAX;
  protected readonly tamanhoEmail = TAMANHO_EMAIL_MAX;
  protected readonly rotuloModulo = rotuloModulo;

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected escolherPapel(evento: Event): void {
    this.papel.set(this.valorDe(evento) === 'ADMIN' ? 'ADMIN' : 'ANALISTA');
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
    const erros = validarNovoUsuario(this.nome(), this.email());
    this.erros.set(erros);
    if (temErro(erros)) return;
    this.salvar.emit({
      nome: this.nome().trim(),
      email: this.email().trim(),
      papel: this.papel(),
      modulos: modulosParaCriar(this.papel(), this.marcados()),
    });
  }
}
