import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Icone } from '../../../../../compartilhado/icone/icone';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import {
  desfechoDoErro,
  type Desfecho,
} from '../../../aplicacao/desfecho-erro';
import { SalvarDadosUseCase } from '../../../aplicacao/salvar-dados.use-case';
import type { AdmissaoPublica } from '../../../dominio/admissao-publica';
import { mascararCpf } from '../../../dominio/cpf';
import {
  dataLocal,
  validarDadosPessoais,
  type ErrosDadosPessoais,
} from '../../../dominio/dados-pessoais';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

const CAMPOS_NA_ORDEM: (keyof ErrosDadosPessoais)[] = [
  'cpf',
  'rg',
  'nascimento',
  'endereco',
  'telefone',
];

/** Passo 1 do candidato: dados pessoais, com o nome só de leitura. */
@Component({
  selector: 'prax-dados-pessoais',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, ReactiveFormsModule, Icone],
  templateUrl: './tela-dados-pessoais.html',
  styleUrl: './tela-dados-pessoais.scss',
})
export class TelaDadosPessoais implements OnInit, AfterViewInit {
  readonly admissao = input.required<AdmissaoPublica>();
  readonly totalEtapas = input(2);
  readonly atualizada = output<AdmissaoPublica>();
  readonly falhou = output<Desfecho>();

  private readonly fb = inject(FormBuilder);
  private readonly salvarDados = inject(SalvarDadosUseCase);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly titulo =
    viewChild.required<ElementRef<HTMLElement>>('titulo');

  protected readonly form = this.fb.nonNullable.group({
    cpf: [''],
    rg: [''],
    nascimento: [''],
    endereco: [''],
    telefone: [''],
  });
  protected readonly erros = signal<ErrosDadosPessoais>({});
  protected readonly enviando = signal(false);
  protected readonly mensagem = signal<string | null>(null);

  ngAfterViewInit(): void {
    this.titulo().nativeElement.focus();
  }

  ngOnInit(): void {
    const dados = this.admissao().dados;
    this.form.patchValue({
      cpf: mascararCpf(dados.cpf),
      rg: dados.rg,
      nascimento: dados.nascimento,
      endereco: dados.endereco,
      telefone: dados.telefone,
    });
  }

  protected aoDigitarCpf(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.form.controls.cpf.setValue(mascararCpf(campo.value));
  }

  protected async enviar(): Promise<void> {
    if (this.enviando()) return;
    const dados = this.form.getRawValue();
    const erros = validarDadosPessoais(dados, dataLocal(new Date()));
    this.erros.set(erros);
    this.mensagem.set(null);
    const primeiroErro = CAMPOS_NA_ORDEM.find((campo) => erros[campo]);
    if (primeiroErro) {
      this.focarCampo(primeiroErro);
      return;
    }

    this.enviando.set(true);
    try {
      this.atualizada.emit(await this.salvarDados.executar(dados));
    } catch (erro) {
      this.tratarFalha(erro as ErroApi);
    } finally {
      this.enviando.set(false);
    }
  }

  private focarCampo(campo: keyof ErrosDadosPessoais): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${campo}`)?.focus();
  }

  private tratarFalha(erro: ErroApi): void {
    const desfecho = desfechoDoErro(erro, 'salvar');
    if (desfecho.tipo === 'MENSAGEM') this.mensagem.set(desfecho.mensagem);
    else this.falhou.emit(desfecho);
  }
}
