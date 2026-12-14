import { createHash } from 'node:crypto';

// Assinatura eletronica simples (Lei 14.063/2020, art. 4º, I): o usuario autenticado confirma
// o conteudo. Regras puras: forma canonica do conteudo, hash e mensagem do selo. Sem I/O.
export const TIPOS_ASSINAVEIS = ['ASO', 'PGR'] as const;
export type TipoAssinavel = (typeof TIPOS_ASSINAVEIS)[number];

const ROTULO_CONTEUDO = 'praxis-rh|assinatura|conteudo|v1';
const ROTULO_SELO = 'praxis-rh|assinatura|selo|v1';

export type CamposAssinaveis = Readonly<Record<string, string | null>>;

// O id do alvo entra no conteudo: vira sal e impede adivinhar valores de dominio pequeno
// (ex.: resultado do ASO) comparando hashes de registros diferentes.
export function conteudoCanonico(
  tipo: TipoAssinavel,
  alvoId: string,
  campos: CamposAssinaveis,
): string {
  const ordenados = Object.keys(campos)
    .sort()
    .map((chave) => [chave, campos[chave]]);
  return JSON.stringify([ROTULO_CONTEUDO, tipo, alvoId, ordenados]);
}

export function hashDoConteudo(conteudo: string): string {
  return createHash('sha256').update(conteudo, 'utf8').digest('hex');
}

export type DadosDoSelo = {
  escritorioId: string;
  tipo: TipoAssinavel;
  alvoId: string;
  hashConteudo: string;
  assinadoPorId: string;
  assinadoEm: string;
};

export function mensagemDoSelo(d: DadosDoSelo): string {
  return JSON.stringify([
    ROTULO_SELO,
    d.escritorioId,
    d.tipo,
    d.alvoId,
    d.hashConteudo,
    d.assinadoPorId,
    d.assinadoEm,
  ]);
}
