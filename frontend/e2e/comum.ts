import {
  expect,
  request as requisicaoApi,
  type APIRequestContext,
  type Page,
} from '@playwright/test';

// Credenciais e endereço da API vêm do ambiente (geradas pela rodada, nunca em arquivo).
export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? '',
  senha: process.env.E2E_ADMIN_SENHA ?? '',
};
export const ANALISTA = {
  email: process.env.E2E_ANALISTA_EMAIL ?? '',
  senha: process.env.E2E_ANALISTA_SENHA ?? '',
};
export const API = process.env.E2E_URL_API ?? 'http://127.0.0.1:3210';
export const ORIGEM = 'http://127.0.0.1:3200';
const COOKIE_CSRF = 'praxis_rh_csrf';

type Conta = { email: string; senha: string };

export const botao = (pagina: Page, nome: string) =>
  pagina.getByRole('button', { name: nome, exact: true });

export async function entrar(pagina: Page, conta: Conta): Promise<void> {
  await pagina.goto('login');
  await pagina.locator('input[type=email]').fill(conta.email);
  await pagina.locator('input[type=password]').fill(conta.senha);
  await botao(pagina, 'Entrar').click();
  await expect(pagina).not.toHaveURL(/\/login$/);
}

export async function esvaziarModelo(pagina: Page): Promise<void> {
  const remover = pagina.locator('button.remover');
  for (
    let antes = await remover.count();
    antes > 0;
    antes = await remover.count()
  ) {
    await remover.first().click();
    await expect(remover).toHaveCount(antes - 1);
  }
}

/** Cadastra a empresa pela tela e devolve o id (lido do link do modelo). */
export async function cadastrarEmpresa(
  pagina: Page,
  nome: string,
  cnpj: string,
): Promise<string> {
  const empresas = pagina.getByRole('link', { name: 'Empresas' });
  if (await empresas.isVisible()) {
    await empresas.click();
  } else {
    await pagina.getByRole('button', { name: 'Abrir mais opções' }).click();
    await pagina
      .getByRole('menu', { name: 'Mais opções' })
      .getByRole('menuitem', { name: 'Empresas' })
      .click();
  }
  // Com a lista vazia o botão aparece também no estado vazio: vale o do topo.
  await botao(pagina, 'Nova empresa').first().click();
  await pagina.getByLabel('Nome da empresa').fill(nome);
  await pagina.getByLabel('CNPJ').fill(cnpj);
  await botao(pagina, 'Salvar empresa').click();

  // Desktop: linha da tabela; celular: cartão da lista.
  const link = pagina
    .locator('[role=row], li')
    .filter({ hasText: nome })
    .getByRole('link', { name: 'Modelo de documentos' });
  await expect(link).toBeVisible();
  return (
    (await link.getAttribute('href'))?.match(
      /empresas\/([^/]+)\/modelo/,
    )?.[1] ?? ''
  );
}

export async function salvarModelo(
  pagina: Page,
  empresaId: string,
  tipos: readonly string[],
): Promise<void> {
  await pagina.goto(`empresas/${empresaId}/modelo`);
  await expect(
    pagina.getByRole('heading', { name: /Modelo de documentos/ }),
  ).toBeVisible();
  await esvaziarModelo(pagina);
  for (const tipo of tipos) {
    await pagina
      .getByRole('combobox', { name: 'Tipo de documento' })
      .fill(tipo);
    await botao(pagina, 'Adicionar').click();
  }
  await botao(pagina, 'Salvar modelo').click();
  await expect(pagina.getByText('Modelo salvo.')).toBeVisible();
}

export async function criarAdmissao(
  pagina: Page,
  empresa: string,
  pessoa: string,
): Promise<string> {
  await pagina.goto('admissoes/nova');
  await expect(
    pagina.locator('form select option', { hasText: empresa }),
  ).toHaveCount(1);
  await pagina.locator('form select').selectOption({ label: empresa });
  await pagina.getByLabel('Nome da nova pessoa').fill(pessoa);
  await botao(pagina, 'Criar pessoa').click();
  await pagina.getByLabel('Cargo').fill('Auxiliar Administrativo');
  await pagina.locator('input[type=date]').fill('2026-12-15');
  await botao(pagina, 'Salvar admissão').click();
  const mensagem = pagina.locator('pre.mensagem');
  await expect(mensagem).toContainText('/app/admissao/');
  return (
    ((await mensagem.textContent()) ?? '').match(
      /\/app\/admissao\/([A-Za-z0-9_-]+)/,
    )?.[1] ?? ''
  );
}

export async function abrirAdmissao(
  pagina: Page,
  pessoa: string,
  totalDocumentos: number,
): Promise<string> {
  await pagina.goto('admissoes');
  await pagina.getByRole('link', { name: pessoa }).click();
  await expect(pagina).toHaveURL(/\/admissoes\/[^/]+$/);
  await expect(
    pagina.getByRole('heading', { level: 1, name: pessoa }),
  ).toBeVisible();
  await expect(pagina.locator('li.documento')).toHaveCount(totalDocumentos);
  return pagina.url().split('/').pop() ?? '';
}

/** Cliente de API com a sessão do usuário: passa pelo proxy do front (mesma origem, cookies). */
export async function apiComo(conta: Conta): Promise<APIRequestContext> {
  const api = await requisicaoApi.newContext({
    baseURL: ORIGEM,
    extraHTTPHeaders: { origin: ORIGEM },
  });
  const login = await api.post('auth/login', { data: conta });
  expect(login.status()).toBe(200);
  return api;
}

/** Nome do usuário logado (da própria API), para os testes não fixarem o nome semeado. */
export async function nomeDoUsuario(conta: Conta): Promise<string> {
  const api = await apiComo(conta);
  const perfil = (await (await api.get('auth/eu')).json()) as { nome: string };
  await api.dispose();
  return perfil.nome;
}

/** Escrita com a sessão: o cabeçalho x-csrf-token repete o cookie CSRF (CONTRATO-R1). */
export async function escreverComo(
  api: APIRequestContext,
  metodo: 'post' | 'put',
  caminho: string,
  corpo?: unknown,
) {
  const csrf =
    (await api.storageState()).cookies.find((c) => c.name === COOKIE_CSRF)
      ?.value ?? '';
  return api[metodo](caminho, {
    headers: { 'x-csrf-token': csrf },
    data: corpo,
  });
}

/** Modelo de documentos pela API, obrigatórios como a tela os cria. Usado na preparação do e2e do candidato. */
export async function salvarModeloPorApi(
  empresaId: string,
  tipos: readonly string[],
): Promise<void> {
  const api = await apiComo(ADMIN);
  const itens = tipos.map((tipo) => ({ tipo, obrigatorio: true }));
  const resposta = await escreverComo(
    api,
    'put',
    `empresas/${empresaId}/modelo`,
    { itens },
  );
  expect(resposta.ok()).toBe(true);
  await api.dispose();
}

let sementeCnpj = Date.now() % 100_000_000;

/** CNPJ com dígitos verificadores válidos e diferente a cada chamada: o e2e roda em banco já usado. */
export function cnpjUnico(): string {
  const base = String(++sementeCnpj).padStart(8, '0').slice(-8) + '0001';
  const digitos = base.split('').map(Number);
  const dv = (pesos: number[]) => {
    const soma = pesos.reduce((s, p, i) => s + p * digitos[i]!, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = dv([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  digitos.push(d1);
  const d2 = dv([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return base + String(d1) + String(d2);
}
