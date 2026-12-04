import {
  expect,
  request as requisicaoApi,
  test,
  type Page,
} from '@playwright/test';

// Credenciais e endereço da API vêm do ambiente (geradas pela rodada, nunca em arquivo).
const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL ?? '',
  senha: process.env.E2E_ADMIN_SENHA ?? '',
};
const ANALISTA = {
  email: process.env.E2E_ANALISTA_EMAIL ?? '',
  senha: process.env.E2E_ANALISTA_SENHA ?? '',
};
const API = process.env.E2E_URL_API ?? 'http://127.0.0.1:3210';
const ORIGEM = 'http://127.0.0.1:3200';
const EMPRESA = 'Acme E2E Ltda';
const CNPJ = '11222333000181';
const DOCUMENTOS = ['CPF', 'RG_CNH', 'COMPROVANTE_RESIDENCIA'];
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< >>\nendobj\n%%EOF\n');

// Estado que passa de um teste para o outro (a rodada inteira é serial, com o mesmo banco).
const estado: { empresaId?: string; token?: string; admissaoId?: string } = {};

const botao = (pagina: Page, nome: string) =>
  pagina.getByRole('button', { name: nome, exact: true });

async function entrar(
  pagina: Page,
  conta: { email: string; senha: string },
): Promise<void> {
  await pagina.goto('login');
  await pagina.locator('input[type=email]').fill(conta.email);
  await pagina.locator('input[type=password]').fill(conta.senha);
  await botao(pagina, 'Entrar').click();
  await expect(pagina).not.toHaveURL(/\/login$/);
}

async function esvaziarModelo(pagina: Page): Promise<void> {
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

async function criarAdmissao(pagina: Page, pessoa: string): Promise<string> {
  await pagina.goto('admissoes/nova');
  await expect(
    pagina.locator('form select option', { hasText: EMPRESA }),
  ).toHaveCount(1);
  await pagina.locator('form select').selectOption({ label: EMPRESA });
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

async function abrirAdmissao(pagina: Page, pessoa: string): Promise<string> {
  await pagina.goto('admissoes');
  await pagina.getByRole('link', { name: pessoa }).click();
  await expect(pagina).toHaveURL(/\/admissoes\/[^/]+$/);
  await expect(
    pagina.getByRole('heading', { level: 1, name: pessoa }),
  ).toBeVisible();
  await expect(pagina.locator('li.documento')).toHaveCount(DOCUMENTOS.length);
  return pagina.url().split('/').pop() ?? '';
}

test.describe.configure({ mode: 'serial' });

test('ADMIN entra e cadastra a empresa', async ({ page }) => {
  await entrar(page, ADMIN);
  await page.getByRole('link', { name: 'Empresas' }).click();
  await botao(page, 'Nova empresa').click();
  await page.getByLabel('Nome da empresa').fill(EMPRESA);
  await page.getByLabel('CNPJ').fill(CNPJ);
  await botao(page, 'Salvar empresa').click();

  const link = page.getByRole('link', { name: 'Modelo de documentos' });
  await expect(link).toBeVisible();
  estado.empresaId = (await link.getAttribute('href'))?.match(
    /empresas\/([^/]+)\/modelo/,
  )?.[1];
  expect(estado.empresaId).toBeTruthy();
});

test('modelo: bloqueia o 21º item e salva com três documentos', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto(`empresas/${estado.empresaId}/modelo`);
  await expect(
    page.getByRole('heading', { name: /Modelo de documentos/ }),
  ).toBeVisible();

  await esvaziarModelo(page);
  for (let i = 1; i <= 20; i++) {
    await page
      .getByRole('combobox', { name: 'Tipo de documento' })
      .fill(`DOC_${i}`);
    await botao(page, 'Adicionar').click();
  }
  await expect(page.locator('.contagem')).toHaveText('20 de 20');

  await page
    .getByRole('combobox', { name: 'Tipo de documento' })
    .fill('DOC_21');
  await botao(page, 'Adicionar').click();
  await expect(page.locator('.aviso-erro')).toHaveText(
    'O modelo aceita no máximo 20 itens.',
  );
  await expect(page.locator('.contagem')).toHaveText('20 de 20');

  await esvaziarModelo(page);
  for (const tipo of DOCUMENTOS) {
    await page.getByRole('combobox', { name: 'Tipo de documento' }).fill(tipo);
    await botao(page, 'Adicionar').click();
  }
  await botao(page, 'Salvar modelo').click();
  await expect(page.getByText('Modelo salvo.')).toBeVisible();
});

test('nova admissão: salva, mostra o link e copia', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: ORIGEM,
  });
  await entrar(page, ADMIN);
  estado.token = await criarAdmissao(page, 'José da Silva');
  expect(estado.token).not.toBe('');

  await botao(page, 'Copiar link').click();
  await expect(botao(page, 'Copiado')).toBeVisible();
});

test('candidato simulado envia dados e documentos pela API pública', async () => {
  const api = await requisicaoApi.newContext({ baseURL: API });
  const cabecalho = { 'x-link-token': estado.token ?? '' };

  const dados = await api.put('publico/admissao/dados', {
    headers: cabecalho,
    data: {
      cpf: '529.982.247-25',
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100, Centro',
      telefone: '(11) 99999-0000',
    },
  });
  expect(dados.status()).toBe(200);

  for (const tipo of DOCUMENTOS) {
    const envio = await api.put(`publico/admissao/documentos/${tipo}`, {
      headers: cabecalho,
      multipart: {
        arquivo: {
          name: `${tipo}.pdf`,
          mimeType: 'application/pdf',
          buffer: PDF,
        },
      },
    });
    expect(envio.status()).toBe(200);
  }
  await api.dispose();
});

test('ADMIN confere e aprova todos os documentos, depois exporta com aviso', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  estado.admissaoId = await abrirAdmissao(page, 'José da Silva');

  const aprovar = botao(page, 'Aprovar');
  for (
    let antes = await aprovar.count();
    antes > 0;
    antes = await aprovar.count()
  ) {
    await aprovar.first().click();
    await expect(aprovar).toHaveCount(antes - 1);
  }
  await expect(
    page.getByText('Admissão completa. Falta exportar.'),
  ).toBeVisible();

  await botao(page, 'Exportar CSV').click();
  const dialogo = page.locator('prax-dialogo-exportacao');
  await expect(dialogo).toContainText(
    'O arquivo sai com CPF, RG e endereço em texto aberto.',
  );
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    dialogo.getByRole('button', { name: 'Baixar CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toBe(`admissao-${estado.admissaoId}.csv`);
  await expect(page.getByText('Admissão fechada.')).toBeVisible();

  const [novo] = await Promise.all([
    page.waitForEvent('download'),
    botao(page, 'Baixar de novo').click(),
  ]);
  expect(novo.suggestedFilename()).toBe(`admissao-${estado.admissaoId}.csv`);
});

test('ADMIN cancela outra admissão em duas etapas', async ({ page }) => {
  await entrar(page, ADMIN);
  await criarAdmissao(page, 'Maria Outra');
  await abrirAdmissao(page, 'Maria Outra');

  await botao(page, 'Cancelar admissão').click();
  const dialogo = page.locator('prax-dialogo-cancelamento');
  await dialogo.getByRole('button', { name: 'Continuar' }).click();
  await dialogo.getByRole('button', { name: 'Cancelar admissão' }).click();

  await expect(page.locator('p.aviso')).toHaveText('Admissão cancelada.');
  await expect(
    page.getByText('Admissão cancelada.', { exact: true }),
  ).toHaveCount(2);
});

test('busca com acento encontra a admissão e busca sem resultado mostra o vazio', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('admissoes');
  const busca = page.getByRole('searchbox', {
    name: 'Buscar por nome da pessoa ou da empresa',
  });

  await busca.fill('José');
  await expect(page.getByRole('link', { name: 'José da Silva' })).toBeVisible();

  await busca.fill('zzz-sem-resultado');
  await expect(page.getByTestId('vazio-busca')).toBeVisible();
});

test('sessão com cookie de acesso apagado renova sozinha', async ({
  page,
  context,
}) => {
  await entrar(page, ADMIN);
  await context.clearCookies({ name: 'praxis_rh_acesso' });

  await page.goto('admissoes');
  await expect(page.getByRole('heading', { name: 'Admissões' })).toBeVisible();
  await expect(page).not.toHaveURL(/\/login$/);
  expect(
    (await context.cookies()).some((c) => c.name === 'praxis_rh_acesso'),
  ).toBe(true);
});

test('ADMIN sai e volta ao login', async ({ page }) => {
  await entrar(page, ADMIN);
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('ANALISTA vê a lista mas não cadastra empresa nem salva o modelo', async ({
  page,
}) => {
  await entrar(page, ANALISTA);
  await page.goto('empresas');
  await expect(page.getByRole('heading', { name: /Empresas/ })).toBeVisible();
  await expect(botao(page, 'Nova empresa')).toHaveCount(0);

  await page.goto(`empresas/${estado.empresaId}/modelo`);
  await expect(
    page.getByRole('heading', { name: /Modelo de documentos/ }),
  ).toBeVisible();
  await expect(botao(page, 'Salvar modelo')).toHaveCount(0);
  await expect(botao(page, 'Adicionar')).toHaveCount(0);
});

test('URL direta de rota interna sem sessão vai ao login', async ({ page }) => {
  await page.goto('admissoes');
  await expect(page).toHaveURL(/\/login$/);
});
