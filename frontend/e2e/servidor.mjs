// Servidor do e2e: o app de produção em /app/ e a API na MESMA origem (cookies SameSite=Strict).
// Sem dependências: só módulos do Node. Caminhos da API vão para o Nest; o resto é arquivo estático.
import { createServer, request as httpRequest } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const PORTA = Number(process.env.E2E_PORTA_FRONT ?? 3200);
const API = new URL(process.env.E2E_URL_API ?? 'http://127.0.0.1:3210');
const RAIZ = resolve(
  fileURLToPath(new URL('../dist/frontend/browser/', import.meta.url)),
);
const PREFIXOS_API = [
  '/auth',
  '/admissoes',
  '/configuracao-lembretes',
  '/lembretes-enviados',
  '/empresas',
  '/pessoas',
  '/vinculos',
  '/inicio',
  '/ponto',
  '/ausencias',
  '/lembretes',
  '/folha',
  '/publico',
  '/saude',
];
const PREFIXO_APP = '/app/';
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const ehApi = (url) =>
  PREFIXOS_API.some(
    (p) => url === p || url.startsWith(`${p}/`) || url.startsWith(`${p}?`),
  );

function encaminharParaApi(req, res) {
  const saida = httpRequest(
    {
      host: API.hostname,
      port: API.port,
      method: req.method,
      path: req.url,
      headers: req.headers,
    },
    (resposta) => {
      res.writeHead(resposta.statusCode ?? 502, resposta.headers);
      resposta.pipe(res);
    },
  );
  saida.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('API indisponivel');
  });
  req.pipe(saida);
}

// Arquivo existente sob RAIZ; caminho sem extensão que não existe cai no index.html (rota do Angular).
async function resolverArquivo(url) {
  const relativo = decodeURIComponent(
    new URL(url, 'http://local').pathname,
  ).slice(PREFIXO_APP.length);
  const alvo = normalize(join(RAIZ, relativo));
  if (!alvo.startsWith(RAIZ)) return null;
  try {
    if ((await stat(alvo)).isFile()) return alvo;
  } catch {
    // não existe: decide abaixo
  }
  return extname(relativo) ? null : join(RAIZ, 'index.html');
}

// Link do candidato: sem vazar o token pelo cabeçalho Referer e fora de buscadores.
const CABECALHOS_DE_PRIVACIDADE = {
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex',
};

const servidor = createServer(async (req, res) => {
  for (const [nome, valor] of Object.entries(CABECALHOS_DE_PRIVACIDADE)) {
    res.setHeader(nome, valor);
  }
  const url = req.url ?? '/';
  if (ehApi(url)) return encaminharParaApi(req, res);
  if (url === '/' || url === '') {
    res.writeHead(302, { location: PREFIXO_APP });
    return res.end();
  }
  if (url === '/app') {
    res.writeHead(302, { location: PREFIXO_APP });
    return res.end();
  }
  if (!url.startsWith(PREFIXO_APP)) {
    res.writeHead(404);
    return res.end();
  }
  const alvo = await resolverArquivo(url);
  if (!alvo) {
    res.writeHead(404);
    return res.end();
  }
  const corpo = await readFile(alvo);
  res.writeHead(200, {
    'content-type': TIPOS[extname(alvo)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  res.end(corpo);
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(
    `e2e front em http://127.0.0.1:${PORTA}/app/ -> API ${API.origin}`,
  );
});
