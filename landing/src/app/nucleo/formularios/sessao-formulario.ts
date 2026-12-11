import { DOCUMENT } from '@angular/common';
import { inject, signal } from '@angular/core';
import type { Regras } from '../../compartilhado/dominio/regra-validacao';
import {
  armadilhaPreenchida,
  camposValidaveis,
  chaveDoCampo,
  montarCorpo,
} from './campos-formulario';
import { ENDERECOS_FORMULARIOS } from './enderecos-formularios';
import { EnviadorDeFormulario } from './enviador-de-formulario';
import type { TipoFormulario } from './tipo-formulario';

export type DesfechoEnvio = 'invalido' | 'ignorado' | 'enviado' | 'falhou';
export type Mascara = (valor: string) => string;

interface DependenciasSessao {
  readonly tipo: TipoFormulario;
  readonly regras: Regras;
  readonly enviador: EnviadorDeFormulario;
  readonly endereco: string;
  readonly pagina: () => string;
}

export class SessaoFormulario {
  private readonly estadoErros = signal<Readonly<Record<string, string>>>({});
  private readonly estadoEnviando = signal(false);
  private readonly estadoFalhou = signal(false);
  private readonly tocados = new Set<string>();

  readonly enviando = this.estadoEnviando.asReadonly();
  readonly falhou = this.estadoFalhou.asReadonly();

  constructor(private readonly dependencias: DependenciasSessao) {}

  erro(chave: string): string {
    return this.estadoErros()[chave] ?? '';
  }

  invalido(chave: string): 'true' | null {
    return this.erro(chave) ? 'true' : null;
  }

  aoSair(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    if (campo.value || campo.type === 'checkbox') {
      this.tocados.add(chaveDoCampo(campo));
      this.verificar(campo);
    }
  }

  aoAlterar(evento: Event, mascara?: Mascara): void {
    const campo = evento.target as HTMLInputElement;
    if (mascara) campo.value = mascara(campo.value);
    const chave = chaveDoCampo(campo);
    if (this.tocados.has(chave) || this.erro(chave)) this.verificar(campo);
  }

  async enviar(form: HTMLFormElement): Promise<DesfechoEnvio> {
    if (this.estadoEnviando()) return 'ignorado';
    this.estadoFalhou.set(false);
    const primeiroInvalido = this.validarTodos(form);
    if (primeiroInvalido) {
      primeiroInvalido.focus();
      return 'invalido';
    }
    if (armadilhaPreenchida(form)) return 'ignorado';
    return this.enviarCorpo(form);
  }

  private async enviarCorpo(form: HTMLFormElement): Promise<DesfechoEnvio> {
    const { tipo, enviador, endereco, pagina } = this.dependencias;
    this.estadoEnviando.set(true);
    const resultado = await enviador.enviar(
      endereco,
      montarCorpo(form, tipo, pagina()),
    );
    if (resultado === 'falhou') {
      this.estadoFalhou.set(true);
    } else {
      form.reset();
      this.estadoErros.set({});
    }
    this.estadoEnviando.set(false);
    return resultado === 'falhou' ? 'falhou' : 'enviado';
  }

  private validarTodos(form: HTMLFormElement): HTMLInputElement | null {
    let primeiroInvalido: HTMLInputElement | null = null;
    for (const campo of camposValidaveis(form)) {
      this.tocados.add(chaveDoCampo(campo));
      if (!this.verificar(campo) && !primeiroInvalido) primeiroInvalido = campo;
    }
    return primeiroInvalido;
  }

  private verificar(campo: HTMLInputElement): boolean {
    const chave = chaveDoCampo(campo);
    const regra = this.dependencias.regras[chave];
    if (!regra) return true;
    const mensagem = regra(campo.value || '', campo.checked);
    this.estadoErros.update((erros) => ({ ...erros, [chave]: mensagem }));
    return !mensagem;
  }
}

export function criarSessaoFormulario(
  tipo: TipoFormulario,
  regras: Regras,
): SessaoFormulario {
  const documento = inject(DOCUMENT);
  return new SessaoFormulario({
    tipo,
    regras,
    enviador: inject(EnviadorDeFormulario),
    endereco: inject(ENDERECOS_FORMULARIOS)[tipo],
    pagina: () => documento.location.pathname,
  });
}
