// Servidor do e2e, imitando o nginx de produção: o app na raiz e a API na MESMA origem, em /api
// (cookies SameSite=Strict). Sem dependências: só módulos do Node. /api/* vai para o Nest sem o
// prefixo; o resto é arquivo estático.
import { createServer, request as httpRequest } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const PORTA = Number(process.env.E2E_PORTA_FRONT ?? 3200);
const API = new URL(process.env.E2E_URL_API ?? 'http://127.0.0.1:3210');
const RAIZ = resolve(
  fileURLToPath(new URL('../dist/frontend/browser/', import.meta.url)),
);
const PREFIXO_API = '/api';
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
  url === PREFIXO_API ||
  url.startsWith(`${PREFIXO_API}/`) ||
  url.startsWith(`${PREFIXO_API}?`);

// Como o proxy_cookie_path do nginx: o cookie de renovação (Path=/auth) passa a valer em /api/auth.
const reescreverPathDoCookie = (cookie) =>
  cookie.replace(/;\s*Path=\/auth(?=;|$)/i, '; Path=/api/auth');

function cabecalhosDaResposta(cabecalhos) {
  const cookies = cabecalhos['set-cookie'];
  return cookies
    ? { ...cabecalhos, 'set-cookie': cookies.map(reescreverPathDoCookie) }
    : cabecalhos;
}

const caminhoSemPrefixo = (url) => {
  const resto = url.slice(PREFIXO_API.length);
  return resto.startsWith('/') ? resto : `/${resto}`;
};

function encaminharParaApi(req, res) {
  const saida = httpRequest(
    {
      host: API.hostname,
      port: API.port,
      method: req.method,
      path: caminhoSemPrefixo(req.url),
      headers: req.headers,
    },
    (resposta) => {
      res.writeHead(
        resposta.statusCode ?? 502,
        cabecalhosDaResposta(resposta.headers),
      );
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
  const relativo = decodeURIComponent(new URL(url, 'http://local').pathname);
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
  let alvo;
  try {
    alvo = await resolverArquivo(url);
  } catch {
    res.writeHead(400);
    return res.end();
  }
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
    `e2e front em http://127.0.0.1:${PORTA}/ -> API ${API.origin} (via /api)`,
  );
});
