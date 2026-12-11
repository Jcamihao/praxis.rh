import type { CorpoFormulario } from './enviador-de-formulario';
import type { TipoFormulario } from './tipo-formulario';

const SELETOR_CAMPOS_VALIDAVEIS =
  '[data-rule], input[name=email], input[name=aceite]';
const NOME_ARMADILHA = '_gotcha';

export function chaveDoCampo(campo: HTMLInputElement): string {
  return campo.getAttribute('data-rule') || campo.name;
}

export function camposValidaveis(form: HTMLFormElement): HTMLInputElement[] {
  return Array.from(
    form.querySelectorAll<HTMLInputElement>(SELETOR_CAMPOS_VALIDAVEIS),
  );
}

export function armadilhaPreenchida(form: HTMLFormElement): boolean {
  const armadilha = form.querySelector<HTMLInputElement>(
    `[name="${NOME_ARMADILHA}"]`,
  );
  return !!armadilha?.value;
}

export function montarCorpo(
  form: HTMLFormElement,
  tipo: TipoFormulario,
  pagina: string,
): CorpoFormulario {
  const corpo: Record<string, string> = {};
  new FormData(form).forEach((valor, nome) => {
    if (nome !== NOME_ARMADILHA && typeof valor === 'string') {
      corpo[nome] = valor.trim();
    }
  });
  corpo['formulario'] = tipo;
  corpo['pagina'] = pagina;
  return corpo;
}
