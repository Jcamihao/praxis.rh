import { expect, type APIRequestContext } from '@playwright/test';
import { ADMIN, apiComo, escreverComo } from './comum';

// Semente do painel (Início e Pessoas): escritório com PESSOAS, PONTO e FÉRIAS ligados (a preparação da
// pilha liga FERIAS e PONTO por SQL; não existe rota para isso), pessoas em áreas, batidas de hoje,
// uma ausência de férias em curso e pedidos de ausência. Idempotente: se a Camila já existe, não refaz.
export const NOMES = {
  atrasada: 'Felipe Souza',
  ferias: 'Diego Martins',
  ausente: 'Marcos Teixeira',
  comPedido: 'Camila Duarte',
};

type Pessoa = {
  nome: string;
  cargo: string;
  area: string | null;
  entrada: string | null; // HH:MM de hoje; null = sem batida
  gestor?: string;
};

export const PESSOAS: Pessoa[] = [
  {
    nome: 'Camila Duarte',
    cargo: 'Executiva de contas',
    area: 'Comercial',
    entrada: '08:12',
  },
  {
    nome: 'Felipe Souza',
    cargo: 'Executivo de contas',
    area: 'Comercial',
    entrada: '09:14',
    gestor: 'Camila Duarte',
  },
  {
    nome: 'Larissa Costa',
    cargo: 'Pré-vendas',
    area: 'Comercial',
    entrada: '08:20',
    gestor: 'Camila Duarte',
  },
  {
    nome: 'Henrique Alves',
    cargo: 'Tech lead',
    area: 'Engenharia',
    entrada: '08:05',
  },
  {
    nome: 'Bruno Carvalho',
    cargo: 'Dev back-end',
    area: 'Engenharia',
    entrada: '09:27',
    gestor: 'Henrique Alves',
  },
  {
    nome: 'Diego Martins',
    cargo: 'Dev front-end',
    area: 'Engenharia',
    entrada: null,
    gestor: 'Henrique Alves',
  },
  {
    nome: 'Marcos Teixeira',
    cargo: 'Analista de QA',
    area: 'Engenharia',
    entrada: null,
    gestor: 'Henrique Alves',
  },
  {
    nome: 'Rafael Moura',
    cargo: 'Dev mobile',
    area: 'Engenharia',
    entrada: '08:58',
    gestor: 'Henrique Alves',
  },
  {
    nome: 'Isabela Rocha',
    cargo: 'Analista de DP',
    area: 'Pessoas',
    entrada: '08:30',
  },
  {
    nome: 'Otávio Lima',
    cargo: 'Assistente de DP',
    area: 'Pessoas',
    entrada: '07:45',
    gestor: 'Isabela Rocha',
  },
  {
    nome: 'Ana Ribeiro',
    cargo: 'Product manager',
    area: 'Produto',
    entrada: '08:40',
  },
  { nome: 'Júlia Prado', cargo: 'Estagiária', area: null, entrada: '10:00' },
];

const FUSO = 'America/Sao_Paulo';

/** Dia civil de São Paulo (AAAA-MM-DD), com deslocamento em dias. */
export function diaSp(deslocamento = 0): string {
  const ref = new Date(Date.now() + deslocamento * 86_400_000);
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(ref);
  return p;
}

async function ok<T>(
  resposta: {
    ok(): boolean;
    status(): number;
    json(): Promise<T>;
    text(): Promise<string>;
  },
  rotulo: string,
): Promise<T> {
  if (!resposta.ok())
    throw new Error(
      `semente: ${rotulo} ${resposta.status()} ${await resposta.text()}`,
    );
  return resposta.json();
}

export async function semearPainel(): Promise<APIRequestContext> {
  const api = await apiComo(ADMIN);
  const painel = await ok<{ contadores: { todos: number } }>(
    await api.get('pessoas/painel'),
    'painel',
  );
  if (painel.contadores.todos > 0) return api;

  const empresa = await ok<{ id: string }>(
    await escreverComo(api, 'post', 'empresas', {
      nome: 'Acme Pessoas Ltda',
      cnpj: '11444777000161',
    }),
    'empresa',
  );
  const vinculos = new Map<string, string>();
  for (const p of PESSOAS) {
    const pessoa = await ok<{ id: string }>(
      await escreverComo(api, 'post', 'pessoas', { nome: p.nome }),
      'pessoa',
    );
    const v = await ok<{ id: string }>(
      await escreverComo(api, 'post', `pessoas/${pessoa.id}/vinculos`, {
        empresaClienteId: empresa.id,
        cargo: p.cargo,
        dataAdmissao: p.nome === NOMES.comPedido ? '2024-03-01' : diaSp(-400),
        area: p.area,
        gestorVinculoId: p.gestor ? vinculos.get(p.gestor) : undefined,
      }),
      `vinculo ${p.nome}`,
    );
    vinculos.set(p.nome, v.id);
  }

  // Jornada de segunda a domingo: o resultado não depende do dia da semana em que a rodada roda.
  for (const id of vinculos.values()) {
    await ok(
      await escreverComo(api, 'put', `ponto/${id}/jornada`, {
        entradaPrevista: '09:00',
        jornadaDiariaMin: 480,
        diasUteis: [0, 1, 2, 3, 4, 5, 6],
      }),
      'jornada',
    );
  }

  // Batidas dos 30 dias anteriores (sem buracos, menos os três de propósito) e as de hoje.
  const buracos = new Set([
    `Isabela Rocha|${diaSp(-1)}`,
    `Henrique Alves|${diaSp(-2)}`,
    `Marcos Teixeira|${diaSp(-3)}`,
  ]);
  for (const p of PESSOAS) {
    const id = vinculos.get(p.nome) as string;
    for (let d = -30; d <= 0; d++) {
      const dia = diaSp(d);
      if (d === 0 && !p.entrada) continue;
      if (buracos.has(`${p.nome}|${dia}`)) continue;
      const corpo =
        d === 0
          ? {
              entrada: p.entrada,
              saidaIntervalo: null,
              retornoIntervalo: null,
              saida: null,
            }
          : {
              entrada: '08:30',
              saidaIntervalo: '12:00',
              retornoIntervalo: '13:00',
              saida: '17:30',
            };
      await ok(
        await escreverComo(api, 'put', `ponto/${id}/${dia}`, corpo),
        `ponto ${p.nome} ${dia}`,
      );
    }
  }

  const ausencia = (
    nome: string,
    tipo: string,
    inicio: string,
    fim: string,
    observacao?: string,
  ) =>
    escreverComo(api, 'post', 'ausencias', {
      vinculoId: vinculos.get(nome),
      tipo,
      inicio,
      fim,
      observacao,
    });
  await ok(
    await ausencia(NOMES.ferias, 'FERIAS', diaSp(-2), diaSp(7)),
    'ferias em curso',
  );

  const pedido = (
    nome: string,
    tipo: string,
    inicio: string,
    fim: string,
    observacao: string,
  ) =>
    escreverComo(api, 'post', 'ausencias/pedidos', {
      vinculoId: vinculos.get(nome),
      tipo,
      inicio,
      fim,
      observacao,
    });
  await ok(
    await pedido(
      NOMES.comPedido,
      'FERIAS',
      diaSp(60),
      diaSp(71),
      'Viagem em família',
    ),
    'pedido ferias',
  );
  await ok(
    await pedido(
      'Isabela Rocha',
      'ATESTADO',
      diaSp(1),
      diaSp(3),
      'Consulta e repouso',
    ),
    'pedido atestado',
  );
  return api;
}

export async function contarPainel(api: APIRequestContext): Promise<{
  todos: number;
  naEmpresa: number;
  atrasados: number;
  ausentes: number;
  emFerias: number;
}> {
  const r = await api.get('pessoas/painel');
  expect(r.ok()).toBe(true);
  return (await r.json()).contadores;
}
