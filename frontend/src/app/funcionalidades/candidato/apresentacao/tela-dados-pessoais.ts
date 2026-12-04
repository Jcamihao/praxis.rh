import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import { desfechoDoErro, type Desfecho } from '../aplicacao/desfecho-erro';
import { SalvarDadosUseCase } from '../aplicacao/salvar-dados.use-case';
import type { AdmissaoPublica } from '../dominio/admissao-publica';
import { mascararCpf } from '../dominio/cpf';
import {
  dataLocal,
  validarDadosPessoais,
  type ErrosDadosPessoais,
} from '../dominio/dados-pessoais';

/** Passo 1 do candidato: dados pessoais, com o nome só de leitura. */
@Component({
  selector: 'prax-dados-pessoais',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  templateUrl: './tela-dados-pessoais.html',
  styleUrl: './tela-dados-pessoais.scss',
})
export class TelaDadosPessoais implements OnInit {
  readonly admissao = input.required<AdmissaoPublica>();
  readonly atualizada = output<AdmissaoPublica>();
  readonly falhou = output<Desfecho>();

  private readonly fb = inject(FormBuilder);
  private readonly salvarDados = inject(SalvarDadosUseCase);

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
    if (Object.keys(erros).length > 0) return;

    this.enviando.set(true);
    try {
      this.atualizada.emit(await this.salvarDados.executar(dados));
    } catch (erro) {
      this.tratarFalha(erro as ErroApi);
    } finally {
      this.enviando.set(false);
    }
  }

  private tratarFalha(erro: ErroApi): void {
    const desfecho = desfechoDoErro(erro, 'salvar');
    if (desfecho.tipo === 'MENSAGEM') this.mensagem.set(desfecho.mensagem);
    else this.falhou.emit(desfecho);
  }
}
