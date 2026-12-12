import { expect, test, type Page } from '@playwright/test';
import { ADMIN, apiComo, entrar } from './comum';
import { falhasDeAlvo, falhasDeContraste } from './acessibilidade';
import { diaSp, semearPainel } from './semente-painel';

// Fluxo logado de Ponto, Ausências e das ações novas do Início, contra o backend real (desktop e celular).
// A semente cria as pessoas, as batidas (com três buracos de propósito), uma férias em curso e os pedidos.
// Cada teste deixa o estado como encontrou (aceitar/desfazer, ajustar/desfazer, lançar/remover), para rodar
// nos dois projetos em sequência. Um projeto por vez.
test.beforeAll(async () => {
  test.setTimeout(300_000);
  const api = await semearPainel();
  await api.dispose();
});

// Linha (li) que tem o botão da pessoa: evita pegar a faixa do banco ou a linha do tempo do Início.
const linha = (pagina: Page, nome: string) =>
  pagina
    .locator('li', {
      has: pagina.getByRole('button', { name: new RegExp(nome + '$') }),
    })
    .first();

async function acessibilidade(pagina: Page, celular: boolean): Promise<void> {
  expect.soft(await falhasDeContraste(pagina)).toEqual([]);
  if (celular) expect.soft(await falhasDeAlvo(pagina)).toEqual([]);
}

async function irPara(pagina: Page, nome: string): Promise<void> {
  const tempo = pagina.getByRole('button', { name: 'Tempo', exact: true });
  if (await tempo.isVisible()) await tempo.click();
  await pagina.getByRole('link', { name: nome, exact: true }).click();
  // Espera a tela nova: sem isso o teste enxerga a tela anterior (o Início também tem linhas das mesmas pessoas).
  await expect(
    pagina.getByRole('heading', { level: 1, name: new RegExp('^' + nome) }),
  ).toBeVisible();
}

test('Ausências: resumo, pedidos, calendário e saldos', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await irPara(page, 'Ausências');
  await expect(page).toHaveURL(/\/ausencias$/);

  await expect(
    page
      .getByRole('list', { name: 'Resumo de ausências' })
      .getByRole('listitem')
      .first()
      .getByText(isMobile ? 'pedidos' : 'pedidos para você', { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: /^Pedidos/ }),
  ).toBeVisible();
  await expect(linha(page, 'Camila Duarte')).toContainText('Férias · 12 dias');
  await expect(linha(page, 'Isabela Rocha')).toContainText(
    isMobile ? 'Atestado · 3 dias' : 'Atestado médico · 3 dias',
    { useInnerText: true },
  );

  await expect(page.locator('.gantt')).toBeVisible();
  await expect(
    page.locator('[role="img"][aria-label^="Férias"]').first(),
  ).toBeVisible();

  await expect(page.locator('.cartao')).toHaveCount(4);
  await expect(page.locator('.cartao .numero-grande').first()).toBeVisible();

  await acessibilidade(page, isMobile);
});

test('Ausências: aceitar um pedido e desfazer a decisão', async ({ page }) => {
  await entrar(page, ADMIN);
  await irPara(page, 'Ausências');
  const isabela = linha(page, 'Isabela Rocha');

  await isabela
    .getByRole('button', { name: 'Aceitar pedido de Isabela Rocha' })
    .click();
  await expect(isabela).toContainText('Aceito');
  await isabela
    .getByRole('button', {
      name: 'Desfazer decisão do pedido de Isabela Rocha',
    })
    .click();
  await expect(
    isabela.getByRole('button', { name: 'Aceitar pedido de Isabela Rocha' }),
  ).toBeVisible();
});

test('Ausências: Novo pedido valida antes de enviar', async ({ page }) => {
  await entrar(page, ADMIN);
  await irPara(page, 'Ausências');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(dialogo).toContainText('Escolha a pessoa.');
  await expect(dialogo).toContainText('Informe o início.');
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo).toBeHidden();
});

test('Ausências: Novo pedido mostra saldo e regras de férias e cria um atestado', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await irPara(page, 'Ausências');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Buscar pessoa por nome').fill('lariss');
  await dialogo.getByRole('button', { name: /Larissa Costa/ }).click();
  await expect(dialogo).toContainText('Pré-vendas');
  await expect(dialogo).toContainText('Saldo de férias');
  await expect(dialogo).toContainText('Depois de 12 meses de vínculo');

  await dialogo.getByLabel('Início').fill('01/03/2030');
  await dialogo.getByLabel('Fim').fill('10/04/2030');
  await expect(dialogo).toContainText('41 dias corridos');
  await expect(dialogo).toContainText(
    'Férias vão até 30 dias. Encurte o período.',
  );
  await acessibilidade(page, isMobile);
  await dialogo.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(dialogo).toBeVisible();

  await dialogo.getByRole('radio', { name: 'Atestado' }).click();
  await dialogo.getByLabel('Fim').fill('02/03/2030');
  await expect(dialogo).not.toContainText('Saldo de férias');
  await dialogo.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(dialogo).toBeHidden();

  const larissa = linha(page, 'Larissa Costa');
  await expect(larissa).toContainText(
    isMobile ? 'Atestado · 2 dias' : 'Atestado médico · 2 dias',
    { useInnerText: true },
  );
  // Deixa o estado como encontrou: o pedido criado aqui é recusado.
  await larissa
    .getByRole('button', { name: 'Recusar pedido de Larissa Costa' })
    .click();
  await expect(larissa).toContainText('Recusado');
});

test('Ponto: resumo, pendências, hoje e banco de horas', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await irPara(page, 'Ponto');
  await expect(page).toHaveURL(/\/ponto$/);

  await expect(page.locator('.numeros strong').first()).toHaveText('10');
  for (const nome of ['Isabela Rocha', 'Henrique Alves', 'Marcos Teixeira']) {
    await expect(linha(page, nome)).toContainText('Sem registro de ponto em');
  }
  await expect(page.locator('.tabela-wrap tbody tr')).toHaveCount(12);
  await expect(page.locator('.banco li')).toHaveCount(12);

  await acessibilidade(page, isMobile);
});

test('Ponto: lembrar uma pendência e ajustar e desfazer um dia', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await irPara(page, 'Ponto');

  // Lembrar: idempotente. Se já estiver lembrado de uma rodada anterior, só confere o estado.
  const henrique = linha(page, 'Henrique Alves');
  // Espera a lista carregar antes de contar os botões; sem isso, o teste pula o clique quando a tela ainda está no esqueleto.
  await expect(henrique).toBeVisible();
  if (
    (await henrique
      .getByRole('button', { name: 'Lembrar Henrique Alves' })
      .count()) > 0
  ) {
    await henrique
      .getByRole('button', { name: 'Lembrar Henrique Alves' })
      .click();
  }
  await expect(
    henrique.getByRole('button', { name: 'Lembrado: Henrique Alves' }),
  ).toBeDisabled();

  // Ajustar: abre o diálogo, grava as batidas e o desfazer devolve a pendência.
  const marcos = linha(page, 'Marcos Teixeira');
  await marcos
    .getByRole('button', { name: 'Ajustar registro de Marcos Teixeira' })
    .click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();
  await dialogo.getByLabel('Entrada').fill('09:00');
  await dialogo.getByLabel('Saída', { exact: true }).fill('18:00');
  await dialogo.getByRole('button', { name: 'Salvar ajuste' }).click();
  await expect(marcos).toContainText('• Ajustado');
  // Desfazer apaga as batidas do dia: pede confirmação. Voltar não muda nada.
  const desfazer = marcos.getByRole('button', {
    name: 'Desfazer ajuste de Marcos Teixeira',
  });
  await desfazer.click();
  await expect(page.getByRole('dialog')).toContainText('Marcos Teixeira');
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(marcos).toContainText('• Ajustado');
  await desfazer.click();
  await page
    .getByRole('button', { name: 'Apagar batidas do dia', exact: true })
    .click();
  await expect(
    marcos.getByRole('button', { name: 'Ajustar registro de Marcos Teixeira' }),
  ).toBeVisible();
});

test('Ponto da pessoa: mês, jornada, ajuste de banco com confirmação e feriados', async ({
  page,
  isMobile,
}) => {
  const api = await apiComo(ADMIN);
  const painel = await (await api.get('pessoas/painel?situacao=TODOS')).json();
  await api.dispose();
  const vinculo = (
    painel.areas as { itens: { nome: string; vinculoId: string }[] }[]
  )
    .flatMap((a) => a.itens)
    .find((p) => p.nome === 'Otávio Lima');
  expect(vinculo).toBeDefined();

  await entrar(page, ADMIN);
  await irPara(page, 'Ponto');
  await page
    .getByRole('link', { name: 'Ver ponto de Otávio Lima' })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/ponto/${vinculo?.vinculoId}$`));
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Otávio Lima',
  );

  // Mês: uma linha por dia, com as colunas do design.
  await expect(page.locator('prax-dia-ponto').first()).toBeVisible();
  expect(await page.locator('prax-dia-ponto').count()).toBeGreaterThanOrEqual(
    28,
  );
  await acessibilidade(page, isMobile);

  // Jornada: preenchida com a da API.
  await page.getByRole('tab', { name: 'Jornada' }).click();
  await expect(page.locator('#jornada-entrada')).toHaveValue('09:00');
  await acessibilidade(page, isMobile);

  // Banco de horas: lança, confere o toast, tenta apagar e volta, depois apaga de vez.
  await page.getByRole('tab', { name: 'Banco de horas' }).click();
  const [ano, mes, dia] = diaSp(-5).split('-');
  await page.locator('#ajuste-dia').fill(`${dia}/${mes}/${ano}`);
  await page.getByLabel('Minutos').fill('30');
  await page.locator('#ajuste-motivo').fill('Teste e2e');
  await page.getByRole('button', { name: 'Lançar ajuste' }).click();
  await expect(page.getByRole('status')).toContainText('Ajuste lançado.');
  const apagar = page.getByRole('button', { name: /^Apagar ajuste de/ });
  await expect(apagar.first()).toBeVisible();
  await acessibilidade(page, isMobile);
  await apagar.first().click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toContainText('Teste e2e');
  await dialogo.getByRole('button', { name: 'Voltar' }).click();
  await expect(dialogo).toHaveCount(0);
  await apagar.first().click();
  await dialogo.getByRole('button', { name: 'Apagar ajuste' }).click();
  await expect(page.getByRole('status')).toContainText('Ajuste apagado.');
  await expect(page.getByText('Teste e2e')).toHaveCount(0);

  // Feriados: a aba carrega o ano e o aviso de crédito.
  await page.getByRole('tab', { name: 'Feriados' }).click();
  await expect(
    page.getByText(
      'Quem trabalhar num feriado ganha crédito no banco de horas.',
    ),
  ).toBeVisible();
  await acessibilidade(page, isMobile);
});

test('Início: aceitar e desfazer pedido, lembrar ponto e links para as telas novas', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await expect(
    page.getByRole('link', { name: 'Ponto', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Ausências', exact: true }),
  ).toBeVisible();

  const pedido = page
    .locator('.pedido', {
      has: page.getByRole('button', { name: /Isabela Rocha$/ }),
    })
    .first();
  await pedido
    .getByRole('button', { name: 'Aceitar pedido de Isabela Rocha' })
    .click();
  await expect(pedido.locator('.estado')).toHaveText('Aceito');
  await pedido
    .getByRole('button', {
      name: 'Desfazer decisão do pedido de Isabela Rocha',
    })
    .click();
  await expect(
    pedido.getByRole('button', { name: 'Aceitar pedido de Isabela Rocha' }),
  ).toBeVisible();

  // O Início só lista pendências ainda não lembradas: usa a primeira que tem o botão Lembrar.
  // Se todas já foram lembradas em rodadas anteriores, o teste confere o estado vazio.
  const lembrarCartao = page
    .locator('.cartao')
    .getByRole('button', { name: /^Lembrar / })
    .first();
  if ((await lembrarCartao.count()) > 0) {
    const rotulo = await lembrarCartao.getAttribute('aria-label');
    const nome = (rotulo ?? '').replace(/^Lembrar /, '');
    await lembrarCartao.click();
    await expect(
      page.getByRole('button', { name: 'Lembrado: ' + nome }),
    ).toBeDisabled();
  } else {
    await expect(page.getByText('Nenhum registro faltando.')).toBeVisible();
  }

  if (isMobile) {
    await expect(
      page.getByRole('link', { name: /Ver as \d+ entradas/ }),
    ).toBeVisible();
  }
  await acessibilidade(page, isMobile);
});
