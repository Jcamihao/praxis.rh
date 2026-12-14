#!/usr/bin/env node
// Corta um protótipo do Claude Design (*.dc.html) em recortes por tela, para o agente ler só o
// que a tela precisa em vez do arquivo inteiro (100+ KB). Uso:
//   node scripts/cortar-design.mjs <arquivo.dc.html> <pasta-de-saida>
// Heurística textual (o protótipo é um template com estado inline). Saída:
//   LEIA-ME.md   índice: tela -> arquivo, modais e definições incluídas, tamanhos
//   00-visual.html  o template (marcação e estilo) compartilhado por todas as telas
//   tela-<id>.js    bloco SC.<id> + modais que ele abre + definições auxiliares que ele usa
// Confira um recorte antes de usar: a leitura de dependências é por nome de identificador.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [, , entrada, saida] = process.argv;
if (!entrada || !saida) {
  console.error('uso: node scripts/cortar-design.mjs <arquivo.dc.html> <pasta-de-saida>');
  process.exit(2);
}

const linhas = readFileSync(entrada, 'utf8').split('\n');
const inicioScript = linhas.findIndex((l) => l.includes('data-dc-script'));
if (inicioScript < 0) {
  console.error('sem <script data-dc-script>: não é um protótipo .dc.html conhecido');
  process.exit(1);
}
const corpo = linhas.slice(inicioScript + 1);

const eSecao = (l) => /^\s*\/\/ -{3,} .* -{3,}/.test(l);
const marcaTela = /^\s*SC\.([A-Za-z0-9_]+)\s*=\s*\{/;
const marcaModal = /^\s*(?:\} else )?if \(s\.modal === '([A-Za-z0-9_]+)'\) \{/;

function blocos(regex, parar) {
  const lista = [];
  corpo.forEach((l, i) => {
    const m = regex.exec(l);
    if (m) lista.push({ id: m[1], de: i });
  });
  lista.forEach((b, k) => {
    let fim = corpo.length;
    for (let j = b.de + 1; j < corpo.length; j++) {
      if (eSecao(corpo[j]) || parar(corpo[j]) || (k + 1 < lista.length && j === lista[k + 1].de)) {
        fim = j;
        break;
      }
    }
    b.texto = corpo.slice(b.de, fim).join('\n').trimEnd();
  });
  return lista;
}

const telas = blocos(marcaTela, (l) => marcaTela.test(l));
const modais = blocos(marcaModal, (l) => /\/\/ -{3,} estado de erro/.test(l));

// Definições auxiliares: "const NOME = ..." ou "function NOME" no início de linha (nível 0 ou 4).
const definicoes = new Map();
const reDef = /^(?: {0,4})(?:const|let|function)\s+([A-Za-z_][A-Za-z0-9_]*)/;
const marcas = [];
corpo.forEach((l, i) => {
  const m = reDef.exec(l);
  if (m) marcas.push({ nome: m[1], de: i });
});
// Uma definição vai até a próxima definição, marca de tela/modal/seção ou linha em branco.
function fimDaDefinicao(de, proximo) {
  for (let j = de + 1; j < proximo; j++) {
    if (corpo[j].trim() === '' || eSecao(corpo[j]) || marcaTela.test(corpo[j]) || marcaModal.test(corpo[j])) return j;
  }
  return proximo;
}
marcas.forEach((m, k) => {
  const proximo = marcas[k + 1]?.de ?? corpo.length;
  if (m.nome.length < 2 && !['B', 'R', 'L'].includes(m.nome)) return;
  if (!definicoes.has(m.nome)) {
    definicoes.set(m.nome, corpo.slice(m.de, fimDaDefinicao(m.de, proximo)).join('\n').trimEnd());
  }
});

function usadas(texto, ja) {
  const achadas = [];
  for (const nome of definicoes.keys()) {
    if (ja.has(nome)) continue;
    if (new RegExp('(^|[^A-Za-z0-9_$.])' + nome + '([^A-Za-z0-9_]|$)').test(texto)) achadas.push(nome);
  }
  return achadas;
}

mkdirSync(saida, { recursive: true });
const indice = [];
const modaisPorId = new Map(modais.map((m) => [m.id, m]));

for (const tela of telas) {
  const idsModais = new Set();
  for (const m of tela.texto.matchAll(/open\('([A-Za-z0-9_]+)'/g)) idsModais.add(m[1]);
  const partes = [tela.texto];
  const incluidos = new Set();
  const nomesModais = [];
  for (const id of idsModais) {
    const m = modaisPorId.get(id);
    if (!m) continue;
    nomesModais.push(id);
    partes.push('\n// ---- modal: ' + id + ' ----\n' + m.texto);
  }
  let fonte = partes.join('\n');
  let pendentes = usadas(fonte, incluidos);
  const defs = [];
  for (let nivel = 0; nivel < 2 && pendentes.length > 0; nivel++) {
    for (const nome of pendentes) {
      incluidos.add(nome);
      defs.push(definicoes.get(nome));
    }
    pendentes = usadas(defs.join('\n'), incluidos);
  }
  const saidaTexto =
    '// Recorte da tela "' + tela.id + '" de ' + basename(entrada) + '\n' +
    '// Modais incluídos: ' + (nomesModais.join(', ') || 'nenhum') + '\n' +
    '// Definições auxiliares: ' + ([...incluidos].join(', ') || 'nenhuma') + '\n\n' +
    '// ---- tela ----\n' + fonte + '\n\n// ---- auxiliares ----\n' + defs.join('\n\n') + '\n';
  writeFileSync(join(saida, 'tela-' + tela.id + '.js'), saidaTexto);
  indice.push({ id: tela.id, modais: nomesModais, defs: [...incluidos], bytes: Buffer.byteLength(saidaTexto) });
}

const visual = linhas.slice(0, inicioScript).join('\n');
writeFileSync(join(saida, '00-visual.html'), visual + '\n');

const todosModais = modais.map((m) => m.id);
const semTela = todosModais.filter((id) => !indice.some((t) => t.modais.includes(id)));
const md = [
  '# Recortes de ' + basename(entrada),
  '',
  'Gerado por scripts/cortar-design.mjs. É heurística textual: confira o recorte antes de depender dele.',
  'O template visual compartilhado (marcação e estilo) está em 00-visual.html.',
  '',
  '| Tela | Arquivo | Modais | Auxiliares | Tamanho |',
  '|---|---|---|---|---|',
  ...indice.map(
    (t) => '| ' + t.id + ' | tela-' + t.id + '.js | ' + (t.modais.join(', ') || '-') + ' | ' + t.defs.length + ' | ' + t.bytes + ' B |',
  ),
  '',
  'Modais definidos e não ligados a nenhuma tela pelo nome (leia direto do arquivo original): ' + (semTela.join(', ') || 'nenhum'),
  '',
].join('\n');
writeFileSync(join(saida, 'LEIA-ME.md'), md);
console.log(md);
