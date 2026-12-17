// Orquestra o praxis.rh a partir da raiz. Sem dependencias: so modulos do Node.
// Comandos: setup, dev, migrate, db-reset, escritorio, modulo, convite, semear, docker-up, env.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const BACK = join(RAIZ, 'backend');
const FRONT = join(RAIZ, 'frontend');
const ARQ_ENV = join(RAIZ, '.env');
const ARQ_MODELO = join(RAIZ, '.env.example');
const ehWindows = process.platform === 'win32';

const dizer = (m) => console.log(`[praxis.rh] ${m}`);
const falhar = (m) => {
  console.error(`[praxis.rh] ${m}`);
  process.exit(1);
};

/** Roda um comando e espera. Herda o terminal. Falha o script se o comando falhar. */
function rodar(cmd, args, { cwd = RAIZ, env = {} } = {}) {
  const r = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: ehWindows,
  });
  if (r.error) falhar(`nao consegui rodar ${cmd}: ${r.error.message}`);
  if (r.status !== 0) falhar(`${cmd} ${args.join(' ')} terminou com erro (${r.status}).`);
}

const temDocker = () =>
  spawnSync('docker', ['compose', 'version'], { stdio: 'ignore', shell: ehWindows }).status === 0;

function exigirDocker() {
  if (!temDocker()) falhar('Docker com o plugin compose nao encontrado. Instale o Docker e tente de novo.');
}

function lerEnv() {
  const env = {};
  if (!existsSync(ARQ_ENV)) return env;
  for (const linha of readFileSync(ARQ_ENV, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

/** Cria o .env a partir do modelo e gera os segredos que faltam. Nunca imprime segredo. */
function garantirEnv() {
  if (!existsSync(ARQ_ENV)) {
    writeFileSync(ARQ_ENV, readFileSync(ARQ_MODELO, 'utf8'), { mode: 0o600 });
    dizer('.env criado a partir do .env.example.');
  }
  const gerar = {
    PRAXIS_RH_MASTER_KEY: () => randomBytes(32).toString('hex'),
    PRAXIS_RH_JWT_SECRET: () => randomBytes(48).toString('base64url'),
  };
  let texto = readFileSync(ARQ_ENV, 'utf8');
  for (const [nome, fabrica] of Object.entries(gerar)) {
    const vazio = new RegExp(`^${nome}=\\s*$`, 'm');
    if (vazio.test(texto)) {
      texto = texto.replace(vazio, `${nome}=${fabrica()}`);
      dizer(`${nome} gerado no .env.`);
    }
  }
  writeFileSync(ARQ_ENV, texto, { mode: 0o600 });
  return lerEnv();
}

function instalarDependencias({ forcar }) {
  for (const [nome, pasta] of [['backend', BACK], ['frontend', FRONT]]) {
    if (forcar || !existsSync(join(pasta, 'node_modules'))) {
      dizer(`instalando dependencias do ${nome}...`);
      rodar('npm', ['ci'], { cwd: pasta });
    }
  }
  rodar('npx', ['prisma', 'generate'], { cwd: BACK });
}

function subirBanco() {
  exigirDocker();
  dizer('subindo o Postgres (porta 5437, so local)...');
  rodar('docker', ['compose', 'up', '-d', '--wait', 'postgres']);
}

function migrar(env) {
  dizer('aplicando migrations...');
  rodar('npx', ['prisma', 'migrate', 'deploy'], { cwd: BACK, env });
}

async function esperarSaude(url, segundos) {
  for (let i = 0; i < segundos; i++) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function argumentoDe(nome, args) {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
}

/** Dados fictícios pela API em execução. A senha é pedida pelo próprio scripts/semear.mjs. */
async function $semear(args) {
  rodar('node', [join(RAIZ, 'scripts', 'semear.mjs'), ...args]);
}

async function criarEscritorio(args) {
  const env = garantirEnv();
  const nome = argumentoDe('--nome', args);
  const email = argumentoDe('--email', args);
  const nomeAdmin = argumentoDe('--nome-admin', args);
  const extras = argumentoDe('--extras', args);
  if (!nome || !email || !nomeAdmin) {
    falhar('uso: npm run escritorio:criar -- --nome "Escritorio" --email "admin@exemplo.com" --nome-admin "Nome" [--extras "FOLHA,DP"] [--enviar]');
  }
  subirBanco();
  migrar(env);
  if (!existsSync(join(BACK, 'dist', 'ferramentas', 'criar-escritorio.js'))) {
    dizer('compilando o backend (necessario para o comando)...');
    rodar('npm', ['run', 'build'], { cwd: BACK });
  }
  const opcionais = extras === undefined ? [] : ['--extras', extras];
  const enviar = args.includes('--enviar') ? ['--enviar'] : [];
  rodar('npm', ['run', 'escritorio:criar', '--', '--nome', nome, '--email', email, '--nome-admin', nomeAdmin, ...opcionais, ...enviar], {
    cwd: BACK,
    env,
  });
}

// Liga ou desliga um modulo de escritorio existente. Sem senha: so o uuid e o modulo.
async function escritorioModulo(args) {
  const env = garantirEnv();
  subirBanco();
  migrar(env);
  if (!existsSync(join(BACK, 'dist', 'ferramentas', 'modulo-escritorio.js'))) {
    dizer('compilando o backend (necessario para o comando)...');
    rodar('npm', ['run', 'build'], { cwd: BACK });
  }
  rodar('npm', ['run', 'escritorio:modulo', '--', ...args], { cwd: BACK, env });
}

// Reenvia o convite de um usuario pendente (emite convite novo). Com --enviar, manda o e-mail.
async function escritorioConvite(args) {
  const env = garantirEnv();
  subirBanco();
  migrar(env);
  if (!existsSync(join(BACK, 'dist', 'ferramentas', 'reenviar-convite.js'))) {
    dizer('compilando o backend (necessario para o comando)...');
    rodar('npm', ['run', 'build'], { cwd: BACK });
  }
  rodar('npm', ['run', 'escritorio:convite', '--', ...args], { cwd: BACK, env });
}

function matarGrupo(filho) {
  try {
    if (ehWindows) spawnSync('taskkill', ['/pid', String(filho.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-filho.pid, 'SIGTERM');
  } catch {
    // ja terminou
  }
}

/** Sobe backend e front lado a lado, com prefixo nas linhas, e derruba os dois no Ctrl+C. */
function subirApps(env) {
  const filhos = [];
  const iniciar = (rotulo, cmd, args, cwd, extra) => {
    const f = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env, ...extra },
      shell: ehWindows,
      stdio: ['ignore', 'pipe', 'pipe'],
      // Grupo proprio: matar so o npm deixaria nest e ng serve vivos. Mata-se o grupo todo.
      detached: !ehWindows,
    });
    const prefixar = (fluxo, saida) => {
      let resto = '';
      fluxo.on('data', (d) => {
        const linhas = (resto + d).split(/\r?\n/);
        resto = linhas.pop() ?? '';
        for (const l of linhas) saida.write(`[${rotulo}] ${l}\n`);
      });
    };
    prefixar(f.stdout, process.stdout);
    prefixar(f.stderr, process.stderr);
    f.on('exit', (codigo) => {
      if (!encerrando) {
        dizer(`${rotulo} parou (codigo ${codigo}). Encerrando o resto.`);
        encerrar(codigo ?? 1);
      }
    });
    filhos.push(f);
  };
  let encerrando = false;
  const encerrar = (codigo = 0) => {
    encerrando = true;
    for (const f of filhos) matarGrupo(f);
    setTimeout(() => process.exit(codigo), 1500);
  };
  process.on('SIGINT', () => encerrar(0));
  process.on('SIGTERM', () => encerrar(0));

  iniciar('back ', 'npm', ['run', 'start:dev'], BACK, { PORT: '3000' });
  iniciar('front', 'npm', ['start'], FRONT, {});
  dizer('app em http://localhost:4200/  (API em http://localhost:3000). Ctrl+C encerra.');
  dizer('primeiro acesso: npm run escritorio:criar -- --nome "..." --email "..." --nome-admin "..."');
}

const [comando, ...args] = process.argv.slice(2);

switch (comando) {
  case 'env':
    garantirEnv();
    break;
  case 'setup': {
    const env = garantirEnv();
    instalarDependencias({ forcar: true });
    subirBanco();
    migrar(env);
    dizer('pronto. Rode: npm run dev');
    break;
  }
  case 'dev': {
    const env = garantirEnv();
    instalarDependencias({ forcar: false });
    subirBanco();
    migrar(env);
    subirApps(env);
    break;
  }
  case 'migrate':
    subirBanco();
    migrar(garantirEnv());
    break;
  case 'db-reset': {
    exigirDocker();
    dizer('apagando o banco local (o volume praxis_rh_pgdata) e recriando...');
    rodar('docker', ['compose', 'down', '-v']);
    subirBanco();
    migrar(garantirEnv());
    break;
  }
  case 'escritorio':
    await criarEscritorio(args);
    break;
  case 'modulo':
    await escritorioModulo(args);
    break;
  case 'convite':
    await escritorioConvite(args);
    break;
  case 'semear':
    await $semear(args);
    break;
  case 'docker-up': {
    garantirEnv();
    exigirDocker();
    const env = lerEnv();
    dizer('construindo e subindo tudo em containers (banco, migrations, backend e front)...');
    const url = `http://localhost:${env.PRAXIS_RH_PORTA_APP || 8080}`;
    rodar('docker', ['compose', '--profile', 'app', 'up', '-d', '--build'], {
      env: { PRAXIS_RH_ORIGENS_APP: url },
    });
    dizer('esperando o app responder (migrations rodam primeiro)...');
    if (!(await esperarSaude(`${url}/saude`, 120))) {
      falhar('o app nao respondeu em 120 s. Veja: npm run docker:logs');
    }
    dizer(`app em ${url}/`);
    dizer('primeiro acesso: npm run escritorio:criar -- --nome "..." --email "..." --nome-admin "..."');
    break;
  }
  default:
    falhar('comandos: setup, dev, migrate, db-reset, escritorio, modulo, convite, semear, docker-up, env');
}
