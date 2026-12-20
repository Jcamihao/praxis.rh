import type { CriptografiaService } from '../criptografia/criptografia.service';
import { aadDaPessoa } from './campos';

// E-mail da pessoa: gravado cifrado (AAD proprio da coluna). Valor com '@' e legado em claro
// (gravado antes da v0.6.3); o formato cifrado (v1.k1.iv.tag.ct, base64url) nunca tem '@'.
export function cifrarEmailPessoa(
  cripto: CriptografiaService,
  escritorioId: string,
  pessoaId: string,
  email: string,
): string {
  return cripto.cifrar(
    escritorioId,
    email,
    aadDaPessoa('email', pessoaId, escritorioId),
  );
}

export function ehEmailEmClaro(valor: string): boolean {
  return valor.includes('@');
}

export function lerEmailPessoa(
  cripto: CriptografiaService,
  escritorioId: string,
  pessoaId: string,
  valor: string | null,
): string | null {
  if (valor === null) return null;
  if (ehEmailEmClaro(valor)) return valor;
  return cripto.decifrar(
    escritorioId,
    valor,
    aadDaPessoa('email', pessoaId, escritorioId),
  );
}
