import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { resolve } from 'node:path';

export type Servidor = {
  nome: string;
  pasta: string;
  porta: number;
  processo: ChildProcess;
};

const RAIZ = resolve(__dirname, '../..');

/** Pastas servidas: a referência (contrato), o build de produção e o build de desenvolvimento. */
export const PASTAS = {
  referencia: resolve(RAIZ, 'design/referencia-2026-12-11'),
  producao: resolve(RAIZ, 'dist/landing/browser'),
  desenvolvimento: resolve(RAIZ, 'dist/landing-dev/browser'),
} as const;

export type NomeAmbiente = keyof typeof PASTAS;

export function variavelDePorta(nome: string): string {
  return `VISUAL_PORTA_${nome.toUpperCase()}`;
}

function portaLivreDoSistema(): Promise<number> {
  return new Promise((ok, falha) => {
    const servidor = createServer();
    servidor.once('error', falha);
    servidor.listen(0, '127.0.0.1', () => {
      const { port } = servidor.address() as { port: number };
      servidor.close(() => ok(port));
    });
  });
}

export function portasEscutando(): number[] {
  const saida = execFileSync('ss', ['-ltnH'], { encoding: 'utf8' });
  return saida
    .split('\n')
    .map((linha) => /:(\d+)\s+\S+\s*$/.exec(linha.trim())?.[1])
    .filter((porta): porta is string => Boolean(porta))
    .map(Number);
}

async function portaLivreConferida(): Promise<number> {
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    const porta = await portaLivreDoSistema();
    if (!portasEscutando().includes(porta)) return porta;
  }
  throw new Error('Sem porta livre conferida com ss -ltn');
}

async function esperarResposta(porta: number): Promise<void> {
  for (let i = 0; i < 50; i++) {
    try {
      const resposta = await fetch(`http://127.0.0.1:${porta}/`);
      if (resposta.ok) return;
    } catch {
      /* servidor ainda subindo */
    }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error(`Servidor da porta ${porta} não respondeu`);
}

export async function subir(nome: NomeAmbiente): Promise<Servidor> {
  const pasta = PASTAS[nome];
  const porta = await portaLivreConferida();
  const processo = spawn(
    'python3',
    ['-m', 'http.server', String(porta), '-b', '127.0.0.1'],
    {
      cwd: pasta,
      stdio: 'ignore',
    },
  );
  await esperarResposta(porta);
  return { nome, pasta, porta, processo };
}

export async function derrubar(servidores: Servidor[]): Promise<void> {
  servidores.forEach((s) => s.processo.kill('SIGTERM'));
  await new Promise((ok) => setTimeout(ok, 500));
  const aindaAbertas = servidores.filter((s) =>
    portasEscutando().includes(s.porta),
  );
  if (aindaAbertas.length) {
    throw new Error(
      `Portas ainda com listener: ${aindaAbertas.map((s) => s.porta).join(', ')}`,
    );
  }
}
