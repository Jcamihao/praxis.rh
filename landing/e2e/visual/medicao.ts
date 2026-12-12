import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { Captura } from './captura';
import { comparar, type Comparacao } from './comparacao';

export const LIMITE_ALTURA_PX = 1;
export const LIMITE_PERCENTUAL = 0.1;

const PASTA_SAIDA = resolve(__dirname, '../../test-results/visual');

export type LinhaMedicao = {
  projeto: string;
  caso: string;
  trecho: string;
  alturaReferencia: number;
  alturaAngular: number;
  diferentes: number;
  percentual: number;
};

export function pastaDoProjeto(projeto: string): string {
  const pasta = resolve(PASTA_SAIDA, projeto);
  mkdirSync(pasta, { recursive: true });
  return pasta;
}

export function salvarPng(
  projeto: string,
  nome: string,
  conteudo: Buffer | string,
): void {
  const dados =
    typeof conteudo === 'string' ? Buffer.from(conteudo, 'base64') : conteudo;
  writeFileSync(resolve(pastaDoProjeto(projeto), nome + '.png'), dados);
}

export function registrar(linha: LinhaMedicao): void {
  const arquivo = resolve(pastaDoProjeto(linha.projeto), 'medicao.json');
  const atuais: LinhaMedicao[] = existsSync(arquivo)
    ? JSON.parse(readFileSync(arquivo, 'utf8'))
    : [];
  const restantes = atuais.filter(
    (a) => !(a.caso === linha.caso && a.trecho === linha.trecho),
  );
  writeFileSync(arquivo, JSON.stringify([...restantes, linha], null, 2));
}

function linhaDe(
  projeto: string,
  caso: string,
  trecho: string,
  c: Comparacao,
): LinhaMedicao {
  return {
    projeto,
    caso,
    trecho,
    alturaReferencia: c.alturaA,
    alturaAngular: c.alturaB,
    diferentes: c.diferentes,
    percentual: c.percentual,
  };
}

/** Compara um trecho (página inteira ou seção), registra os números e aplica o critério. */
export async function avaliar(
  pagina: Page,
  projeto: string,
  caso: string,
  trecho: string,
  ref: {
    png: Buffer;
    caixa: { x: number; y: number; w: number; h: number };
    alturaExata?: number;
  },
  ang: {
    png: Buffer;
    caixa: { x: number; y: number; w: number; h: number };
    alturaExata?: number;
  },
): Promise<Comparacao> {
  const resultado = await comparar(
    pagina,
    ref.png,
    ref.caixa,
    ang.png,
    ang.caixa,
  );
  registrar(linhaDe(projeto, caso, trecho, resultado));
  if (resultado.diferentes > 0)
    salvarPng(projeto, caso + '--' + trecho + '--diff', resultado.diffPng);
  const alturaA = ref.alturaExata ?? ref.caixa.h;
  const alturaB = ang.alturaExata ?? ang.caixa.h;
  expect
    .soft(
      Math.abs(alturaA - alturaB),
      caso + ' ' + trecho + ': altura ' + alturaA + ' x ' + alturaB,
    )
    .toBeLessThanOrEqual(LIMITE_ALTURA_PX);
  expect
    .soft(resultado.percentual, caso + ' ' + trecho + ': % diferente')
    .toBeLessThanOrEqual(LIMITE_PERCENTUAL);
  return resultado;
}

export function caixaTotal(c: Captura): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  return { x: 0, y: 0, w: c.largura, h: c.altura };
}
