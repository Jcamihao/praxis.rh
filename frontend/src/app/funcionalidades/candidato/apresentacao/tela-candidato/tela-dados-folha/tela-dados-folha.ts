import {
  afterNextRender,
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { DicaSensivel } from '../../../../../compartilhado/dica-sensivel/dica-sensivel';
import type { ErroApi } from '../../../../../nucleo/http/erro-api';
import {
  desfechoDoErro,
  type Desfecho,
} from '../../../aplicacao/desfecho-erro';
import { SalvarDadosFolhaUseCase } from '../../../aplicacao/salvar-dados-folha.use-case';
import type { AdmissaoPublica } from '../../../dominio/admissao-publica';
import { mascararCpf } from '../../../dominio/cpf';
import { dataLocal } from '../../../dominio/dados-pessoais';
import {
  formularioDe,
  formularioFolhaVazio,
  MAXIMO_DEPENDENTES,
  validarFormularioFolha,
  type ErrosFolha,
  type FormularioDependente,
} from '../../../dominio/dados-folha';
import {
  ESCOLARIDADES,
  ROTULOS_ESCOLARIDADE,
} from '../../../dominio/escolaridade';
import {
  PARENTESCOS_DEPENDENTE,
  ROTULOS_PARENTESCO,
  ROTULOS_TIPO_CONTA,
  TIPOS_CONTA,
} from '../../../dominio/folha-opcoes';
import { mascararPis } from '../../../dominio/pis';

const CAMPOS_BANCO = ['banco', 'agencia', 'conta', 'tipo'] as const;
const CAMPOS_DEPENDENTE = ['nome', 'cpf', 'nascimento', 'parentesco'] as const;

type Opcao = { valor: string; rotulo: string };

function opcoes(
  valores: readonly string[],
  rotulos: Record<string, string>,
): Opcao[] {
  return valores.map((valor) => ({ valor, rotulo: rotulos[valor] }));
}

type GrupoDependente = ReturnType<typeof novoGrupoDependente>;

function novoGrupoDependente(fb: FormBuilder, linha?: FormularioDependente) {
  return fb.nonNullable.group({
    nome: [linha?.nome ?? ''],
    cpf: [linha?.cpf ?? ''],
    nascimento: [linha?.nascimento ?? ''],
    parentesco: [linha?.parentesco ?? ''],
  });
}

/** Passo opcional do candidato: PIS, escolaridade, conta bancária e dependentes. */
@Component({
  selector: 'prax-dados-folha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DicaSensivel, ReactiveFormsModule],
  templateUrl: './tela-dados-folha.html',
  styleUrl: './tela-dados-folha.scss',
})
export class TelaDadosFolha implements OnInit, AfterViewInit {
  readonly admissao = input.required<AdmissaoPublica>();
  readonly totalEtapas = input(3);
  readonly atualizada = output<AdmissaoPublica>();
  readonly falhou = output<Desfecho>();
  readonly pulou = output<void>();

  private readonly fb = inject(FormBuilder);
  private readonly salvarDadosFolha = inject(SalvarDadosFolhaUseCase);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly titulo =
    viewChild.required<ElementRef<HTMLElement>>('titulo');

  /* Lidas na hora de desenhar: as constantes vêm de módulos carregados de forma
   * preguiçosa e o campo podia pegá-las ainda não definidas. */
  protected opcoesEscolaridade(): Opcao[] {
    return opcoes(ESCOLARIDADES, ROTULOS_ESCOLARIDADE);
  }

  protected opcoesTipoConta(): Opcao[] {
    return opcoes(TIPOS_CONTA, ROTULOS_TIPO_CONTA);
  }

  protected opcoesParentesco(): Opcao[] {
    return opcoes(PARENTESCOS_DEPENDENTE, ROTULOS_PARENTESCO);
  }

  protected noLimiteDeDependentes(): boolean {
    return this.form.controls.dependentes.length >= MAXIMO_DEPENDENTES;
  }

  protected limiteDeDependentes(): number {
    return MAXIMO_DEPENDENTES;
  }

  protected readonly form = this.fb.nonNullable.group({
    pis: [''],
    escolaridade: [''],
    banco: this.fb.nonNullable.group({
      banco: [''],
      agencia: [''],
      conta: [''],
      tipo: [''],
    }),
    dependentes: this.fb.array<GrupoDependente>([]),
  });
  protected readonly erros = signal<ErrosFolha>({});
  protected readonly enviando = signal(false);
  protected readonly mensagem = signal<string | null>(null);

  ngAfterViewInit(): void {
    this.titulo().nativeElement.focus();
  }

  ngOnInit(): void {
    const salvo = formularioDe(this.admissao().folha);
    this.form.patchValue({
      pis: salvo.pis,
      escolaridade: salvo.escolaridade,
      banco: salvo.banco,
    });
    salvo.dependentes.forEach((linha) =>
      this.form.controls.dependentes.push(novoGrupoDependente(this.fb, linha)),
    );
  }

  protected descricao(id: string, erro: string | undefined): string | null {
    return erro ? `erro-${id}` : null;
  }

  protected aoDigitarPis(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.form.controls.pis.setValue(mascararPis(campo.value));
  }

  protected aoDigitarCpf(indice: number, evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.form.controls.dependentes
      .at(indice)
      .controls.cpf.setValue(mascararCpf(campo.value));
  }

  protected adicionarDependente(): void {
    const linhas = this.form.controls.dependentes;
    if (this.noLimiteDeDependentes()) return;
    linhas.push(novoGrupoDependente(this.fb));
    this.limparErrosDeDependentes();
    const indice = linhas.length - 1;
    afterNextRender(() => this.focar(`dep-${indice}-nome`), {
      injector: this.injector,
    });
  }

  protected removerDependente(indice: number): void {
    this.form.controls.dependentes.removeAt(indice);
    this.limparErrosDeDependentes();
    afterNextRender(() => this.focar('adicionar-dependente'), {
      injector: this.injector,
    });
  }

  protected async enviar(): Promise<void> {
    if (this.enviando()) return;
    const dados = this.form.getRawValue();
    this.mensagem.set(null);
    if (formularioFolhaVazio(dados) && !this.temDadoSalvo()) {
      this.pulou.emit();
      return;
    }
    const erros = validarFormularioFolha(dados, dataLocal(new Date()));
    this.erros.set(erros);
    const primeiroErro = camposComErro(erros)[0];
    if (primeiroErro) {
      this.focar(primeiroErro);
      return;
    }

    this.enviando.set(true);
    try {
      this.atualizada.emit(
        await this.salvarDadosFolha.executar(dados, this.admissao().folha),
      );
    } catch (erro) {
      this.tratarFalha(erro as ErroApi);
    } finally {
      this.enviando.set(false);
    }
  }

  private temDadoSalvo(): boolean {
    const folha = this.admissao().folha;
    return (
      !!folha &&
      (!!folha.pis ||
        !!folha.banco ||
        !!folha.escolaridade ||
        (folha.dependentes?.length ?? 0) > 0)
    );
  }

  private limparErrosDeDependentes(): void {
    this.erros.update((atuais) => ({ ...atuais, dependentes: undefined }));
  }

  private focar(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }

  private tratarFalha(erro: ErroApi): void {
    const desfecho = desfechoDoErro(erro, 'salvar');
    if (desfecho.tipo === 'MENSAGEM') this.mensagem.set(desfecho.mensagem);
    else this.falhou.emit(desfecho);
  }
}

/** Ids dos campos com erro, na ordem em que aparecem na tela. */
function camposComErro(erros: ErrosFolha): string[] {
  const ids: string[] = [];
  if (erros.pis) ids.push('pis');
  if (erros.escolaridade) ids.push('escolaridade');
  for (const campo of CAMPOS_BANCO) {
    if (erros.banco?.[campo]) ids.push(`banco-${campo}`);
  }
  erros.dependentes?.forEach((linha, indice) => {
    for (const campo of CAMPOS_DEPENDENTE) {
      if (linha[campo]) ids.push(`dep-${indice}-${campo}`);
    }
  });
  return ids;
}
