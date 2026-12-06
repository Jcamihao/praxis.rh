import { expect, request as requisicaoApi, test } from '@playwright/test';
import {
  ADMIN,
  ANALISTA,
  API,
  abrirAdmissao,
  botao,
  cadastrarEmpresa,
  cnpjUnico,
  criarAdmissao,
  entrar,
  esvaziarModelo,
  ORIGEM,
} from './comum';

// Dados compartilhados com o banco: roda só no projeto de desktop (o celular duplicaria a empresa).
test.skip(({ isMobile }) => isMobile, 'fluxo do analista roda só no desktop');

// Nomes e CNPJ únicos por rodada: o banco pode já ter dados de rodadas anteriores.
const RODADA = Date.now().toString(36);
const EMPRESA = 'Acme E2E Ltda ' + RODADA;
const CNPJ = cnpjUnico();
const PESSOA_A = 'José da Silva ' + RODADA;
const PESSOA_B = 'Maria Outra ' + RODADA;
const DOCUMENTOS = ['CPF', 'RG_CNH', 'COMPROVANTE_RESIDENCIA'];
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< >>\nendobj\n%%EOF\n');

// Estado que passa de um teste para o outro (a rodada inteira é serial, com o mesmo banco).
const estado: { empresaId?: string; token?: string; admissaoId?: string } = {};

test.describe.configure({ mode: 'serial' });

test('ADMIN entra e cadastra a empresa', async ({ page }) => {
  await entrar(page, ADMIN);
  estado.empresaId = await cadastrarEmpresa(page, EMPRESA, CNPJ);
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

  // Com 20 itens o design desabilita o campo e o Adicionar: o 21º nem entra.
  await expect(
    page.getByRole('combobox', { name: 'Tipo de documento' }),
  ).toBeDisabled();
  await expect(botao(page, 'Adicionar')).toBeDisabled();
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
  estado.token = await criarAdmissao(page, EMPRESA, PESSOA_A);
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
  estado.admissaoId = await abrirAdmissao(page, PESSOA_A, DOCUMENTOS.length);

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
  await criarAdmissao(page, EMPRESA, PESSOA_B);
  await abrirAdmissao(page, PESSOA_B, DOCUMENTOS.length);

  await botao(page, 'Cancelar admissão').click();
  const dialogo = page.locator('prax-dialogo-cancelamento');
  await dialogo.getByRole('button', { name: 'Continuar' }).click();
  await dialogo.getByRole('button', { name: 'Cancelar admissão' }).click();

  await expect(page.locator('p.aviso')).toHaveText('Admissão cancelada.');
  await expect(
    page.getByText('Admissão cancelada.', { exact: true }),
  ).toHaveCount(2);
});

test('lista permite filtrar por status sem campo de busca', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('admissoes');
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(page.getByRole('link', { name: PESSOA_A })).toBeVisible();
  await page.getByRole('button', { name: 'Em conferência' }).click();
  const vazio = page.locator('.vazio-principal');
  await expect(vazio).toContainText('Nenhuma admissão ainda. Crie a primeira.');
  await expect(
    vazio.getByRole('link', { name: 'Nova admissão' }),
  ).toBeVisible();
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
