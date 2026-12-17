import { ValidateBy } from 'class-validator';

// E-mail unico global: sempre comparado e salvo assim (login, limite de tentativas e lookup).
export function normalizarEmail(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim().toLowerCase() : '';
}

// Formato simples (sem RFC completa). A normalizacao e feita antes de testar.
export const EMAIL_FORMATO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Tamanho em BYTES UTF-8 (o bcrypt so usa os primeiros 72 bytes, nao 72 caracteres).
export const tamanhoEmBytesEntre = (
  valor: unknown,
  min: number,
  max: number,
): valor is string => {
  if (typeof valor !== 'string') return false;
  const n = Buffer.byteLength(valor, 'utf8');
  return n >= min && n <= max;
};

export const Bytes = (min: number, max: number) =>
  ValidateBy({
    name: 'bytes',
    validator: {
      validate: (v: unknown) => tamanhoEmBytesEntre(v, min, max),
      defaultMessage: (a) => `${a?.property} deve ter de ${min} a ${max} bytes`,
    },
  });
