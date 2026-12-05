// Dados fictícios para desenvolvimento: empresa, 12 pessoas em áreas, jornada, 30 dias de ponto,
// férias em curso e pedidos de ausência. Fala com a API em execução (npm run dev) como o administrador.
// Uso: npm run semear -- --email admin@exemplo.com   (a senha é pedida e não aparece na tela;
// ou PRAXIS_RH_ADMIN_SENHA no ambiente). Idempotente: se já há pessoas, não faz nada.
import { createInterface } from 'node:readline';

const API = process.env.PRAXIS_RH_URL_API ?? 'http://localhost:3000';
const ORIGEM = process.env.PRAXIS_RH_ORIGEM ?? 'http://localhost:4200';
const FUSO = 'America/Sao_Paulo';

const PESSOAS = [
  ['Camila Duarte', 'Executiva de contas', 'Comercial', '08:12', null],
  ['Felipe Souza', 'Executivo de contas', 'Comercial', '09:14', 'Camila Duarte'],
  ['Larissa Costa', 'Pré-vendas', 'Comercial', '08:20', 'Camila Duarte'],
  ['Henrique Alves', 'Tech lead', 'Engenharia', '08:05', null],
  ['Bruno Carvalho', 'Dev back-end', 'Engenharia', '09:27', 'Henrique Alves'],
  ['Diego Martins', 'Dev front-end', 'Engenharia', null, 'Henrique Alves'],
  ['Marcos Teixeira', 'Analista de QA', 'Engenharia', null, 'Henrique Alves'],
  ['Rafael Moura', 'Dev mobile', 'Engenharia', '08:58', 'Henrique Alves'],
  ['Isabela Rocha', 'Analista de DP', 'Pessoas', '08:30', null],
  ['Otávio Lima', 'Assistente de DP', 'Pessoas', '07:45', 'Isabela Rocha'],
  ['Ana Ribeiro', 'Product manager', 'Produto', '08:40', null],
  ['Júlia Prado', 'Estagiária', null, '10:00', null],
];

const diaSp = (deslocamento = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(
    new Date(Date.now() + deslocamento * 86_400_000),
  );

function falhar(m) {
  console.error(`[semear] ${m}`);
  process.exit(1);
}

async function pedirSenha() {
  const pergunta = 'Senha do administrador (não aparece na tela): ';
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const escrever = rl._writeToOutput.bind(rl);
  let mudo = false;
  rl._writeToOutput = (t) => (mudo && !t.includes(pergunta) ? undefined : escrever(t));
  return new Promise((resolve) => {
    rl.question(pergunta, (r) => {
      rl.close();
      console.log('');
      resolve(r);
    });
    mudo = true;
  });
}

const cookies = new Map();
function guardar(res) {
  for (const linha of res.headers.getSetCookie?.() ?? []) {
    const [par] = linha.split(';');
    const i = par.indexOf('=');
    cookies.set(par.slice(0, i), par.slice(i + 1));
  }
}
async function chamar(metodo, caminho, corpo) {
  const cabecalhos = {
    origin: ORIGEM,
    'content-type': 'application/json',
    cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
  };
  if (cookies.has('praxis_rh_csrf')) cabecalhos['x-csrf-token'] = cookies.get('praxis_rh_csrf');
  const res = await fetch(`${API}/${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  guardar(res);
  return res;
}
async function ok(res, rotulo) {
  if (!res.ok) falhar(`${rotulo}: erro ${res.status}`);
  return res.status === 204 ? null : res.json();
}

const args = process.argv.slice(2);
const i = args.indexOf('--email');
const email = i >= 0 ? args[i + 1] : undefined;
if (!email) falhar('uso: npm run semear -- --email admin@exemplo.com');
const senha = process.env.PRAXIS_RH_ADMIN_SENHA || (await pedirSenha());

try {
  await fetch(`${API}/saude`);
} catch {
  falhar('a API não responde. Rode npm run dev em outro terminal e tente de novo.');
}

const login = await chamar('POST', 'auth/login', { email, senha });
if (!login.ok) falhar(`login recusado (${login.status}). Confira e-mail e senha.`);
guardar(login);

const eu = await ok(await chamar('GET', 'auth/eu'), 'auth/eu');
const modulos = eu.modulos ?? [];
for (const m of ['PESSOAS', 'PONTO', 'FERIAS']) {
  if (!modulos.includes(m)) falhar(`o escritório não tem o módulo ${m} ligado.`);
}
const painel = await ok(await chamar('GET', 'pessoas/painel'), 'painel');
if (painel.contadores.todos > 0) {
  console.log('[semear] já existem pessoas neste escritório. Nada a fazer.');
  process.exit(0);
}

console.log('[semear] criando empresa e pessoas...');
const empresa = await ok(
  await chamar('POST', 'empresas', { nome: 'Acme Pessoas Ltda', cnpj: '11444777000161' }),
  'empresa',
);
const vinculos = new Map();
for (const [nome, cargo, area, , gestor] of PESSOAS) {
  const pessoa = await ok(await chamar('POST', 'pessoas', { nome }), `pessoa ${nome}`);
  const v = await ok(
    await chamar('POST', `pessoas/${pessoa.id}/vinculos`, {
      empresaClienteId: empresa.id,
      cargo,
      dataAdmissao: nome === 'Camila Duarte' ? '2024-03-01' : diaSp(-400),
      area,
      gestorVinculoId: gestor ? vinculos.get(gestor) : undefined,
    }),
    `vínculo ${nome}`,
  );
  vinculos.set(nome, v.id);
}

console.log('[semear] jornada e 30 dias de ponto...');
for (const id of vinculos.values()) {
  await ok(
    await chamar('PUT', `ponto/${id}/jornada`, {
      entradaPrevista: '09:00',
      jornadaDiariaMin: 480,
      diasUteis: [0, 1, 2, 3, 4, 5, 6],
    }),
    'jornada',
  );
}
const buracos = new Set([
  `Isabela Rocha|${diaSp(-1)}`,
  `Henrique Alves|${diaSp(-2)}`,
  `Marcos Teixeira|${diaSp(-3)}`,
]);
for (const [nome, , , entradaHoje] of PESSOAS) {
  const id = vinculos.get(nome);
  for (let d = -30; d <= 0; d++) {
    const dia = diaSp(d);
    if (d === 0 && !entradaHoje) continue;
    if (buracos.has(`${nome}|${dia}`)) continue;
    const corpo =
      d === 0
        ? { entrada: entradaHoje, saidaIntervalo: null, retornoIntervalo: null, saida: null }
        : { entrada: '08:30', saidaIntervalo: '12:00', retornoIntervalo: '13:00', saida: '17:30' };
    await ok(await chamar('PUT', `ponto/${id}/${dia}`, corpo), `ponto ${nome} ${dia}`);
  }
}

console.log('[semear] férias e pedidos de ausência...');
await ok(
  await chamar('POST', 'ausencias', {
    vinculoId: vinculos.get('Diego Martins'),
    tipo: 'FERIAS',
    inicio: diaSp(-2),
    fim: diaSp(7),
  }),
  'férias em curso',
);
const pedido = (nome, tipo, inicio, fim, observacao) =>
  chamar('POST', 'ausencias/pedidos', { vinculoId: vinculos.get(nome), tipo, inicio, fim, observacao });
await ok(await pedido('Camila Duarte', 'FERIAS', diaSp(60), diaSp(71), 'Viagem em família'), 'pedido de férias');
await ok(await pedido('Isabela Rocha', 'ATESTADO', diaSp(1), diaSp(3), 'Consulta e repouso'), 'pedido de atestado');

console.log('[semear] pronto: 12 pessoas, ponto dos últimos 30 dias, 1 férias em curso e 2 pedidos.');
