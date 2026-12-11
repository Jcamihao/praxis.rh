import { TestBed } from '@angular/core/testing';
import {
  EnviadorDeFormulario,
  type CorpoFormulario,
  type ResultadoEnvio,
} from './enviador-de-formulario';
import { EM_PRODUCAO } from './modo-producao';

export interface EnviadorFalso {
  readonly chamadas: { endereco: string; corpo: CorpoFormulario }[];
  resolver(resultado: ResultadoEnvio): void;
}

/** Substitui o enviador por um que só responde quando o teste mandar. */
export function usarEnviadorFalso(): EnviadorFalso {
  const chamadas: EnviadorFalso['chamadas'] = [];
  const pendentes: ((resultado: ResultadoEnvio) => void)[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: EM_PRODUCAO, useValue: false },
      {
        provide: EnviadorDeFormulario,
        useValue: {
          enviar: (endereco: string, corpo: CorpoFormulario) => {
            chamadas.push({ endereco, corpo });
            return new Promise<ResultadoEnvio>((resolver) =>
              pendentes.push(resolver),
            );
          },
        },
      },
    ],
  });
  return {
    chamadas,
    resolver: (resultado) => pendentes.shift()?.(resultado),
  };
}

export function digitar(campo: HTMLInputElement, texto: string): void {
  campo.value = texto;
  campo.dispatchEvent(new Event('input', { bubbles: true }));
}

export function sairDoCampo(campo: HTMLInputElement): void {
  campo.dispatchEvent(new Event('blur'));
}

export function enviarFormulario(form: HTMLFormElement): void {
  form.dispatchEvent(new Event('submit', { cancelable: true }));
}
