import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
const { describe } = test;
const it = test;

// Foco do teclado igual ao tokens/base.css da referência: anel de 3 px, 2 px de folga,
// preto sobre fundo claro e branco sobre fundo escuro. Nunca azul.
const RAIZ = join(__dirname, '../../src');
const ler = (caminho: string) => readFileSync(join(RAIZ, caminho), 'utf8');

const listarScss = (pasta: string): string[] =>
  readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return listarScss(caminho);
    return caminho.endsWith('.scss') ? [caminho] : [];
  });

const blocoDoFoco = (scss: string): string => {
  const inicio = scss.indexOf('\n:focus-visible {');
  return scss.slice(inicio, scss.indexOf('}', inicio));
};

describe('foco do teclado', () => {
  const global = blocoDoFoco(ler('styles.scss'));

  it('anel global de 3 px, folga de 2 px, sem sombra, na cor do token', () => {
    expect(global).toContain('outline: 3px solid var(--prax-foco);');
    expect(global).toContain('outline-offset: 2px;');
    expect(global).not.toContain('box-shadow');
  });

  it('tokens: preto no claro, branco no escuro', () => {
    const tokens = ler('styles/tokens/tokens.css');
    expect(tokens).toContain('--prax-foco: var(--prax-preto);');
    expect(tokens).toContain('--prax-foco-inverso: var(--prax-branco);');
  });

  it('o topo preto usa o anel branco e os menus claros voltam ao preto', () => {
    const moldura = ler('app/compartilhado/moldura/moldura.scss');
    expect(moldura).toMatch(/\.topo\s*:focus-visible[^}]*--prax-foco-inverso/);
    expect(moldura).toMatch(/\.painel[^{]*:focus-visible[^}]*--prax-foco/);
  });

  it('nenhum scss troca o anel do foco por azul', () => {
    const azuis = listarScss(RAIZ).filter((arquivo) =>
      /focus-visible[^}]*\{[^}]*outline:[^;]*prax-azul/.test(readFileSync(arquivo, 'utf8')),
    );
    expect(azuis).toEqual([]);
  });
});
