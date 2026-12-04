import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  abrirAdmissao,
  ADMIN,
  ANALISTA,
  apiComo,
  botao,
  cadastrarEmpresa,
  criarAdmissao,
  entrar,
  escreverComo,
  salvarModelo,
} from './comum';

// Rodada compartilhada com o banco: cada projeto (desktop e celular) cria a sua empresa e a sua admissão.
const TIPOS = [
  'CPF',
  'RG_CNH',
  'COMPROVANTE_RESIDENCIA',
  'FOTO_3X4',
  'CTPS',
  'TITULO_ELEITOR',
  'CERTIDAO',
];
const CNPJ_POR_PROJETO: Record<string, string> = {
  desktop: '11444777000161',
  celular: '45623187000118',
};
const CPF_VALIDO = '52998224725';
const CPF_FORMATADO = '529.982.247-25';
const CPF_INVALIDO = '11111111111';
const MENSAGEM_CPF_INVALIDO = 'CPF inválido. Confira os números.';
const AVISO_ILEGIVEL = 'Envie uma foto mais nítida ou um arquivo legível.';
const MENSAGEM_GRANDE = 'Arquivo maior que 5 MB. Envie um arquivo menor.';
const MENSAGEM_FORMATO = 'Formato não aceito. Envie PDF, JPG ou PNG.';
const TITULO_CONFIRMACAO = 'Tudo certo. Seu RH vai conferir os documentos.';
const TITULO_LINK_INVALIDO = 'Este link não está mais disponível.';
const TOKEN_INEXISTENTE = 'token-inexistente-e2e';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< >>\nendobj\n%%EOF\n');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
// Cabeçalho de executável com extensão de imagem: o navegador aceita, a API barra o conteúdo.
const EXECUTAVEL_RENOMEADO = Buffer.concat([
  Buffer.from('MZ'),
  Buffer.alloc(64),
]);
const ACIMA_DO_LIMITE = Buffer.alloc(5_242_881);

const estado = { token: '', admissaoId: '' };

const nomeEmpresa = (projeto: string) => `Candidato E2E ${projeto} Ltda`;
const nomePessoa = (projeto: string) => `Candidata E2E ${projeto}`;
const linhaDoDocumento = (pagina: Page, tipo: string) =>
  pagina.locator(`li[data-tipo="${tipo}"]`);

async function abrirLink(pagina: Page, token: string): Promise<void> {
  await pagina.goto(`admissao/${token}`);
}

type Arquivo = { name: string; mimeType: string; buffer: Buffer };

/** Arquivo válido do tipo: PNG para a foto 3x4, PDF para o resto. */
const arquivoValido = (tipo: string): Arquivo =>
  tipo === 'FOTO_3X4'
    ? { name: 'foto.png', mimeType: 'image/png', buffer: PNG }
    : { name: `${tipo}.pdf`, mimeType: 'application/pdf', buffer: PDF };

async function enviarArquivo(
  pagina: Page,
  tipo: string,
  arquivo: Arquivo,
): Promise<void> {
  await pagina.locator(`#arquivo-${tipo}`).setInputFiles(arquivo);
}

async function semRolagemHorizontal(pagina: Page): Promise<void> {
  const sobra = await pagina.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
}

async function alturaEmPixels(pagina: Page, seletor: string): Promise<number> {
  return (await pagina.locator(seletor).first().boundingBox())?.height ?? 0;
}

test.describe('fluxo do candidato', () => {
  test.describe.configure({ mode: 'serial' });

  test('ADMIN prepara empresa, modelo de sete documentos e admissão', async ({
    page,
  }, testInfo: TestInfo) => {
    const projeto = testInfo.project.name;
    const cnpj = CNPJ_POR_PROJETO[projeto];
    expect(cnpj, `sem CNPJ para o projeto ${projeto}`).toBeTruthy();

    await entrar(page, ADMIN);
    const empresaId = await cadastrarEmpresa(page, nomeEmpresa(projeto), cnpj);
    expect(empresaId).toBeTruthy();
    await salvarModelo(page, empresaId, TIPOS);

    estado.token = await criarAdmissao(
      page,
      nomeEmpresa(projeto),
      nomePessoa(projeto),
    );
    expect(estado.token).not.toBe('');
    estado.admissaoId = await abrirAdmissao(
      page,
      nomePessoa(projeto),
      TIPOS.length,
    );
  });

  test('abre o link, tira o token da barra e nunca mostra o token', async ({
    page,
  }) => {
    await abrirLink(page, estado.token);
    await expect(page).toHaveURL(/\/app\/admissao\/?$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Sua admissão',
    );
    await expect(page.locator('form.dados')).toBeVisible();
    expect(await page.content()).not.toContain(estado.token);
    expect(await page.title()).not.toContain(estado.token);
  });

  test('dados pessoais: CPF com máscara, CPF inválido e salvar', async ({
    page,
  }, testInfo) => {
    await abrirLink(page, estado.token);
    await page.locator('#cpf').fill(CPF_INVALIDO);
    await botao(page, 'Salvar dados').click();
    await expect(page.locator('#erro-cpf')).toHaveText(MENSAGEM_CPF_INVALIDO);

    await page.locator('#cpf').fill(CPF_VALIDO);
    await expect(page.locator('#cpf')).toHaveValue(CPF_FORMATADO);
    await page.locator('#rg').fill('12.345.678-9');
    await page.locator('#nascimento').fill('1990-05-17');
    await page.locator('#endereco').fill('Rua Exemplo, 100, Centro');
    await page.locator('#telefone').fill('(11) 99999-0000');
    await semRolagemHorizontal(page);
    if (testInfo.project.name === 'celular') {
      expect(await alturaEmPixels(page, 'button.acao')).toBeGreaterThanOrEqual(
        44,
      );
    }
    await botao(page, 'Salvar dados').click();
    await expect(page.locator('section.documentos')).toBeVisible();
  });

  test('documentos: recusa arquivo grande e falso antes de enviar os sete', async ({
    page,
  }, testInfo) => {
    await abrirLink(page, estado.token);
    await expect(page.locator('section.documentos')).toBeVisible();
    await semRolagemHorizontal(page);
    if (testInfo.project.name === 'celular') {
      expect(await alturaEmPixels(page, 'label.acao')).toBeGreaterThanOrEqual(
        44,
      );
    }

    await enviarArquivo(page, 'RG_CNH', {
      name: 'grande.pdf',
      mimeType: 'application/pdf',
      buffer: ACIMA_DO_LIMITE,
    });
    await expect(linhaDoDocumento(page, 'RG_CNH').locator('p.erro')).toHaveText(
      MENSAGEM_GRANDE,
    );

    await enviarArquivo(page, 'RG_CNH', {
      name: 'documento.png',
      mimeType: 'image/png',
      buffer: EXECUTAVEL_RENOMEADO,
    });
    await expect(linhaDoDocumento(page, 'RG_CNH').locator('p.erro')).toHaveText(
      MENSAGEM_FORMATO,
    );

    for (const tipo of TIPOS.slice(0, -1)) {
      await enviarArquivo(page, tipo, arquivoValido(tipo));
      await expect(
        linhaDoDocumento(page, tipo).locator('.situacao'),
      ).toContainText('Enviado');
    }
    await enviarArquivo(
      page,
      TIPOS[TIPOS.length - 1],
      arquivoValido(TIPOS[TIPOS.length - 1]),
    );
    await expect(
      page.getByRole('heading', { name: TITULO_CONFIRMACAO }),
    ).toBeVisible();
  });

  test('analista (API) aprova o CPF e marca o RG como ilegível', async () => {
    const api = await apiComo(ANALISTA);
    const detalhe = (await (
      await api.get(`admissoes/${estado.admissaoId}`)
    ).json()) as {
      documentos: { id: string; tipo: string }[];
    };
    const idDo = (tipo: string) =>
      detalhe.documentos.find((d) => d.tipo === tipo)?.id ?? '';

    const aprovado = await escreverComo(
      api,
      'post',
      `admissoes/${estado.admissaoId}/documentos/${idDo('CPF')}/aprovar`,
    );
    expect(aprovado.ok()).toBe(true);
    const ilegivel = await escreverComo(
      api,
      'post',
      `admissoes/${estado.admissaoId}/documentos/${idDo('RG_CNH')}/ilegivel`,
    );
    expect(ilegivel.ok()).toBe(true);
    await api.dispose();
  });

  test('candidato reabre: vê Ilegível, nunca "aprovado", e reenvia o RG', async ({
    page,
  }) => {
    await abrirLink(page, estado.token);
    const rg = linhaDoDocumento(page, 'RG_CNH');
    await expect(rg).toHaveClass(/ilegivel/);
    await expect(rg.locator('.situacao')).toContainText('Ilegível');
    await expect(rg.locator('p.aviso')).toHaveText(AVISO_ILEGIVEL);
    await expect(
      linhaDoDocumento(page, 'CPF').locator('.situacao'),
    ).toContainText('Enviado');
    await expect(page.locator('body')).not.toContainText(/aprovad/i);

    await enviarArquivo(page, 'RG_CNH', {
      name: 'rg-nitido.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(
      page.getByRole('heading', { name: TITULO_CONFIRMACAO }),
    ).toBeVisible();
  });

  test('token errado e token ausente mostram a mesma tela de link inválido', async ({
    page,
  }) => {
    await page.goto(`admissao/${TOKEN_INEXISTENTE}`);
    await expect(
      page.getByRole('heading', { name: TITULO_LINK_INVALIDO }),
    ).toBeVisible();
    const comTokenErrado = await page.locator('section.estado').innerText();

    await page.goto('admissao');
    await expect(
      page.getByRole('heading', { name: TITULO_LINK_INVALIDO }),
    ).toBeVisible();
    expect(await page.locator('section.estado').innerText()).toBe(
      comTokenErrado,
    );
  });

  test('recarregar a página leva ao link inválido (token só em memória)', async ({
    page,
  }) => {
    await abrirLink(page, estado.token);
    await expect(
      page.getByRole('heading', { name: TITULO_CONFIRMACAO }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('heading', { name: TITULO_LINK_INVALIDO }),
    ).toBeVisible();
  });

  test('link público no navegador do analista não derruba nem renova a sessão', async ({
    page,
    context,
  }) => {
    await entrar(page, ANALISTA);
    const publico = await context.newPage();
    await abrirLink(publico, estado.token);
    await expect(
      publico.getByRole('heading', { name: TITULO_CONFIRMACAO }),
    ).toBeVisible();

    await page.goto('admissoes');
    await expect(
      page.getByRole('heading', { name: 'Admissões' }),
    ).toBeVisible();
    await expect(page).not.toHaveURL(/\/login$/);
  });

  test('admissão cancelada pela API: link vira inválido, com o analista logado', async ({
    page,
    context,
  }) => {
    const api = await apiComo(ADMIN);
    const cancelada = await escreverComo(
      api,
      'post',
      `admissoes/${estado.admissaoId}/cancelar`,
    );
    expect(cancelada.ok()).toBe(true);
    await api.dispose();

    await entrar(page, ANALISTA);
    const publico = await context.newPage();
    await abrirLink(publico, estado.token);
    await expect(
      publico.getByRole('heading', { name: TITULO_LINK_INVALIDO }),
    ).toBeVisible();

    await page.goto('admissoes');
    await expect(
      page.getByRole('heading', { name: 'Admissões' }),
    ).toBeVisible();
    expect(
      (await context.cookies()).some((c) => c.name === 'praxis_rh_acesso'),
    ).toBe(true);
  });
});
