import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN,
  ANALISTA,
  botao,
  cadastrarEmpresa,
  cnpjUnico,
  criarAdmissao,
  entrar,
} from './comum';
import { falhasDeAlvo, falhasDeContraste } from './acessibilidade';
import { semearPainel } from './semente-painel';

// Fluxo logado das telas novas (Lembretes, Pessoa nova e detalhe, Admissões) contra o backend real.
// Cada rodada usa nomes com sufixo único, então o banco pode ter dados de rodadas anteriores.
// Roda em desktop e celular: um projeto por vez, um worker.
const RODADA = Date.now().toString(36);

test.beforeAll(async () => {
  test.setTimeout(300_000);
  const api = await semearPainel();
  await api.dispose();
});

/** Hoje em São Paulo como dd/mm/aaaa (o campo de data dos lembretes usa essa máscara). */
const hojeBr = () =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

async function criarLembrete(page: Page, titulo: string): Promise<void> {
  await page
    .locator('.hero')
    .getByRole('button', { name: 'Novo lembrete' })
    .click();
  await page.locator('#lembrete-titulo').fill(titulo);
  await page.locator('#lembrete-data').fill(hojeBr());
  await botao(page, 'Criar lembrete').click();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();
}

const linhaDe = (page: Page, titulo: string) =>
  page.locator('prax-linha-lembrete', { hasText: titulo });

test('Lembretes: criar um lembrete, editar na linha e concluir', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Lembretes/ }),
  ).toBeVisible();

  const titulo = 'Ligar para a contabilidade ' + RODADA;
  await criarLembrete(page, titulo);
  await expect(page.getByText('Lembrete criado.')).toBeVisible();

  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Editar lembrete' })
    .click();
  const novoTitulo = titulo + ' hoje';
  await page.locator('.edicao input').first().fill(novoTitulo);
  await botao(page, 'Salvar').click();
  await expect(page.getByText(novoTitulo, { exact: true })).toBeVisible();

  await linhaDe(page, novoTitulo).getByRole('checkbox').click();
  await expect(page.getByText('Lembrete concluído.')).toBeVisible();
  await expect(page.getByText(novoTitulo, { exact: true })).toHaveCount(0);
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
});

test('Lembretes: apagar pede confirmação, remove da lista e não deixa dado em armazenamento', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  const titulo = 'Renovar contrato ' + RODADA;
  await criarLembrete(page, titulo);

  const dialogo = page.getByRole('dialog');
  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Apagar lembrete' })
    .click();
  await dialogo.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();

  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Apagar lembrete' })
    .click();
  await dialogo
    .getByRole('button', { name: 'Apagar lembrete', exact: true })
    .click();
  await expect(page.getByText('Lembrete apagado.')).toBeVisible();
  await expect(page.getByText(titulo, { exact: true })).toHaveCount(0);

  const guardado = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(guardado).not.toContain(titulo);
  expect(page.url()).not.toContain(titulo);
});

test('Lembretes: apagar o lembrete de outra pessoa mostra o aviso do design', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  const titulo = 'Conferir ponto ' + RODADA;
  await criarLembrete(page, titulo);

  await page.context().clearCookies();
  await entrar(page, ANALISTA);
  await page.goto('lembretes');
  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Apagar lembrete' })
    .click();
  const dialogo = page.getByRole('dialog');
  await dialogo
    .getByRole('button', { name: 'Apagar lembrete', exact: true })
    .click();
  await expect(dialogo).toContainText('Você não pode apagar este lembrete');
  await expect(dialogo).toContainText(
    'Só quem criou o lembrete ou o administrador da empresa pode apagar.',
  );
  await dialogo.getByRole('button', { name: 'Marcar como concluído' }).click();
  await expect(page.getByText('Lembrete concluído.')).toBeVisible();
});

test('Pessoa nova e detalhe: cadastra com vínculo e abre o detalhe', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  const empresa = 'Empresa Telas ' + RODADA;
  await cadastrarEmpresa(page, empresa, cnpjUnico());

  await page.goto('pessoas/nova');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Nova pessoa/ }),
  ).toBeVisible();
  // Formulário vazio: cada campo obrigatório mostra o seu erro e o aviso do topo aparece.
  await botao(page, 'Salvar pessoa').click();
  await expect(page.getByText('Confira os campos marcados.')).toBeVisible();
  await expect(page.getByText('Escreva o nome.')).toBeVisible();
  await expect(
    page.getByText('CPF inválido. Confira os números.'),
  ).toBeVisible();
  await expect(page.getByText('Escolha a empresa.')).toBeVisible();
  await expect(page.getByText('Informe a data de admissão.')).toBeVisible();

  const nome = 'Ana Telas ' + RODADA;
  await page.getByLabel('Nome', { exact: true }).fill(nome);
  await page.getByLabel('CPF').fill('39053344705');
  await expect(page.getByLabel('CPF')).toHaveValue('390.533.447-05');
  await page.getByLabel(/^Telefone/).fill('11977332190');
  await expect(page.getByLabel(/^Telefone/)).toHaveValue('(11) 97733-2190');
  await page.getByLabel('Empresa', { exact: true }).selectOption({ label: empresa });
  await page.getByLabel('Cargo').fill('Analista de RH');
  await page.getByLabel(/^Área/).fill('Comercial');
  await page.getByLabel('Data de admissão').fill('15122026');
  await expect(page.getByLabel('Data de admissão')).toHaveValue('15/12/2026');
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
  await botao(page, 'Salvar pessoa').click();

  await expect(page).toHaveURL(/\/pessoas\/[^/]+$/);
  await expect(
    page.getByRole('heading', { level: 1, name: new RegExp(nome) }),
  ).toBeVisible();
  await expect(page.getByText('Pessoa cadastrada.')).toBeVisible();
  await expect(page.locator('.subtitulo')).toHaveText(
    'Analista de RH · ' + empresa,
  );
  expect(page.url()).not.toContain(nome.split(' ')[0]!);
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);

  // Aba Dados: CPF e telefone chegaram à API e voltam com máscara; editar o telefone.
  await expect(page.getByText('390.533.447-05')).toBeVisible();
  await expect(page.getByText('(11) 97733-2190')).toBeVisible();
  await page.getByRole('button', { name: 'Editar dados' }).click();
  await page.getByLabel(/^Telefone/).fill('11988887777');
  await botao(page, 'Salvar dados').click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  await expect(page.getByText('(11) 98888-7777')).toBeVisible();

  // Aba Vínculos: cartão do design, edição na linha e Novo vínculo repetido (409 da API).
  await page.getByRole('tab', { name: /^Vínculos/ }).click();
  await expect(page.getByText('Analista de RH · Comercial')).toBeVisible();
  await expect(page.getByText('Ativo', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Editar vínculo em/ }).click();
  await page.getByLabel(/^Área/).fill('Pessoas');
  await botao(page, 'Salvar vínculo').click();
  await expect(page.getByText('Vínculo salvo.')).toBeVisible();
  await expect(page.getByText('Analista de RH · Pessoas')).toBeVisible();
  expect(await falhasDeContraste(page)).toEqual([]);

  await page.getByRole('button', { name: 'Novo vínculo' }).click();
  await botao(page, 'Criar vínculo').click();
  await expect(page.getByText('Escolha a empresa.')).toBeVisible();
  await page.getByLabel('Empresa', { exact: true }).selectOption({ label: empresa });
  await page.getByLabel('Cargo').fill('Coordenadora');
  await page.getByLabel(/^Área/).fill('Pessoas');
  await page.getByLabel('Data de admissão').fill('16122026');
  await botao(page, 'Criar vínculo').click();
  await expect(page.locator('prax-aviso-erro')).toBeVisible();
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
  await botao(page, 'Cancelar').click();

  // Aba Admissões ligadas: nada ligado a esta pessoa.
  await page.getByRole('tab', { name: /^Admissões ligadas/ }).click();
  await expect(
    page.getByText('Nenhuma admissão ligada a esta pessoa.'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nova admissão' })).toBeVisible();
});

test('Admissões: painel com indicadores, detalhe e etiqueta de situação', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  const empresa = 'Empresa Adm ' + RODADA;
  const pessoa = 'Bruno Adm ' + RODADA;
  await cadastrarEmpresa(page, empresa, cnpjUnico());
  await criarAdmissao(page, empresa, pessoa);

  await page.goto('admissoes');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Admissões/ }),
  ).toBeVisible();
  const indicadores = page.locator('.indicadores');
  await expect(indicadores).toContainText('abertas');
  await expect(indicadores).toContainText('para conferir');

  const linha = page.getByRole('row', { name: new RegExp(pessoa) });
  await expect(linha.locator('.pill-status')).toHaveText(/\S/);
  await page.getByRole('link', { name: pessoa }).click();
  await expect(page).toHaveURL(/\/admissoes\/[^/]+$/);
  await expect(
    page.getByRole('heading', { level: 1, name: pessoa }),
  ).toBeVisible();
  await expect(page.locator('.resumo-admissao .pill-status')).toBeVisible();
});
