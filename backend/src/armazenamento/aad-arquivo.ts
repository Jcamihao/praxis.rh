import { aadDe } from '../criptografia/criptografia.service';

const TABELA = 'Arquivo';
const COLUNA = 'conteudoCifrado';

// AAD do conteudo de um documento. Postgres e MinIO usam o mesmo: o valor decifra so com este par.
export function aadDoArquivo(id: string, escritorioId: string): string {
  return aadDe(TABELA, COLUNA, id, escritorioId);
}
