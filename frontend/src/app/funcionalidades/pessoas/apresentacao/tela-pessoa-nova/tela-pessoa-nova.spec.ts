import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CadastrarPessoaUseCase,
  PessoaCriadaSemVinculo,
  type EntradaCadastro,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import { TelaPessoaNova } from './tela-pessoa-nova';
import { TelaPessoaNovaService } from './tela-pessoa-nova.service';

const listar =
  vi.fn<
    (p: number, l: number) => Promise<{ itens: unknown[]; total: number }>
  >();
const painel = vi.fn<(f: unknown) => Promise<unknown>>();
const cadastrar =
  vi.fn<(e: EntradaCadastro, retomar?: unknown) => Promise<string>>();

function configurar(): void {
  listar.mockReset();
  painel.mockReset();
  cadastrar.mockReset();
  listar.mockResolvedValue({
    itens: [{ id: 'e1', nome: 'Padaria Trigo' }],
    total: 1,
  });
  painel.mockResolvedValue({
    areas: [{ itens: [{ vinculoId: 'v7', nome: 'Rafael Moura' }] }],
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ListarEmpresasUseCase, useValue: { executar: listar } },
      {
        provide: CarregarPainelPessoasUseCase,
        useValue: { executar: painel },
      },
      { provide: CadastrarPessoaUseCase, useValue: { executar: cadastrar } },
    ],
  });
}

function preencherTudo(servico: TelaPessoaNovaService): void {
  servico.definir('nome', '  Ana Souza ');
  servico.definir('cpf', '390.533.447-05');
  servico.definir('telefone', '(11) 97733-2190');
  servico.definir('empresaClienteId', 'e1');
  servico.definir('cargo', ' Vendedora ');
  servico.definir('area', ' Comercial ');
  servico.definir('admissao', '05/12/2026');
}

describe('TelaPessoaNovaService', () => {
  beforeEach(() => {
    configurar();
    TestBed.configureTestingModule({ providers: [TelaPessoaNovaService] });
  });

  afterEach(() => vi.restoreAllMocks());

  it('não chama a API com formulário incompleto e marca cada campo', async () => {
    const servico = TestBed.inject(TelaPessoaNovaService);
    const id = await servico.salvar();
    expect(id).toBeNull();
    expect(cadastrar).not.toHaveBeenCalled();
    expect(servico.erros()).toEqual({
      nome: 'Escreva o nome.',
      cpf: 'CPF inválido. Confira os números.',
      empresaClienteId: 'Escolha a empresa.',
      cargo: 'Escreva o cargo.',
      area: 'Escreva a área.',
      admissao: 'Informe a data de admissão.',
    });
  });

  it('editar um campo apaga só o erro dele', async () => {
    const servico = TestBed.inject(TelaPessoaNovaService);
    await servico.salvar();
    servico.definir('nome', 'Ana');
    expect(servico.erros()['nome']).toBeUndefined();
    expect(servico.erros()['cpf']).toBeDefined();
  });

  it('salva e manda CPF e telefone só com dígitos, datas em ISO e gestor vazio como null', async () => {
    cadastrar.mockResolvedValue('p9');
    const servico = TestBed.inject(TelaPessoaNovaService);
    preencherTudo(servico);
    const id = await servico.salvar();
    expect(id).toBe('p9');
    expect(cadastrar).toHaveBeenCalledWith(
      {
        nome: 'Ana Souza',
        dados: { cpf: '39053344705', telefone: '11977332190' },
        vinculo: {
          empresaClienteId: 'e1',
          cargo: 'Vendedora',
          dataAdmissao: '2026-12-05',
          area: 'Comercial',
          gestorVinculoId: null,
        },
        dataDesligamento: null,
      },
      undefined,
    );
  });

  it('telefone vazio não vai no corpo; desligamento e gestor escolhidos vão', async () => {
    cadastrar.mockResolvedValue('p9');
    const servico = TestBed.inject(TelaPessoaNovaService);
    preencherTudo(servico);
    servico.definir('telefone', '');
    servico.definir('gestorVinculoId', 'v7');
    servico.definir('desligamento', '10/12/2026');
    await servico.salvar();
    const [entrada] = cadastrar.mock.calls[0];
    expect(entrada.dados).toEqual({ cpf: '39053344705' });
    expect(entrada.vinculo.gestorVinculoId).toBe('v7');
    expect(entrada.dataDesligamento).toBe('2026-12-10');
  });

  it('escolher a empresa carrega os gestores dela e zera o gestor escolhido', async () => {
    const servico = TestBed.inject(TelaPessoaNovaService);
    servico.definir('gestorVinculoId', 'vX');
    servico.definir('empresaClienteId', 'e1');
    await vi.waitFor(() => expect(servico.gestores().length).toBe(1));
    expect(painel).toHaveBeenCalledWith({
      situacao: 'TODOS',
      empresaClienteId: 'e1',
    });
    expect(servico.rascunho().gestorVinculoId).toBe('');
  });

  it('cadastro que parou no meio mostra o texto da API e retoma do progresso', async () => {
    const parou = new PessoaCriadaSemVinculo(
      'p7',
      { status: 422, mensagem: 'data inválida' },
      null,
      true,
    );
    cadastrar.mockRejectedValueOnce(parou).mockResolvedValueOnce('p7');
    const servico = TestBed.inject(TelaPessoaNovaService);
    preencherTudo(servico);
    expect(await servico.salvar()).toBeNull();
    expect(servico.erroApi()).toBe('data inválida');
    await servico.salvar();
    expect(cadastrar.mock.calls[1][1]).toEqual({
      pessoaId: 'p7',
      vinculoId: null,
      dadosGravados: true,
    });
  });

  it('422 que fala do CPF vira erro no campo CPF', async () => {
    cadastrar.mockRejectedValue(
      new PessoaCriadaSemVinculo('p7', {
        status: 422,
        mensagem: 'cpf invalido',
      }),
    );
    const servico = TestBed.inject(TelaPessoaNovaService);
    preencherTudo(servico);
    await servico.salvar();
    expect(servico.erros()['cpf']).toBe('CPF inválido. Confira os números.');
    expect(servico.erroApi()).toBeNull();
  });

  it('pede as empresas e guarda o erro da carga', async () => {
    const servico = TestBed.inject(TelaPessoaNovaService);
    await servico.carregarEmpresas();
    for (const [, limite] of listar.mock.calls)
      expect(limite).toBeLessThanOrEqual(50);
    listar.mockRejectedValue({
      status: 429,
      mensagem: 'x',
      retryAfterSegundos: 7,
    });
    await servico.carregarEmpresas();
    expect(servico.erroCarga()).toBe(
      'Muitas tentativas. Tente de novo em 7 segundos.',
    );
  });
});

describe('TelaPessoaNova', () => {
  beforeEach(configurar);
  afterEach(() => vi.restoreAllMocks());

  async function abrir() {
    const fixture = TestBed.createComponent(TelaPessoaNova);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('hero com voltar, título e subtítulo do design; esqueleto enquanto carrega', () => {
    const fixture = TestBed.createComponent(TelaPessoaNova);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Nova pessoa');
    expect(el.querySelector('.voltar')?.getAttribute('href')).toBe('/pessoas');
    expect(el.textContent).toContain(
      'Cadastro e primeiro vínculo. Campos sem “(opcional)” são obrigatórios.',
    );
    expect(el.querySelector('prax-esqueleto-lista')).not.toBeNull();
  });

  it('mostra as duas seções, os campos e o botão do design (sem "Preencher com exemplo")', async () => {
    const { el } = await abrir();
    const titulos = [...el.querySelectorAll('h2')].map((h) => h.textContent);
    expect(titulos.map((t) => t?.trim())).toEqual(['Cadastro.', 'Vínculo.']);
    const rotulos = [...el.querySelectorAll('label')].map((l) =>
      l.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rotulos).toEqual([
      'Nome',
      'CPF',
      'Telefone (opcional)',
      'E-mail (opcional)',
      'Empresa-cliente',
      'Cargo',
      'Área 0/60',
      'Gestor (opcional)',
      'Data de admissão',
      'Desligamento (opcional)',
    ]);
    expect(el.querySelector('button[type=submit]')?.textContent).toContain(
      'Salvar pessoa',
    );
    expect(el.textContent).not.toContain('Preencher com exemplo');
  });

  it('e-mail aparece como no design, desabilitado (o backend não guarda e-mail)', async () => {
    const { el } = await abrir();
    const caixa = el.querySelector<HTMLInputElement>('#pessoa-email');
    expect(caixa?.disabled).toBe(true);
  });

  it('sem empresa cadastrada mostra o vazio do design com o botão para cadastrar', async () => {
    listar.mockResolvedValue({ itens: [], total: 0 });
    const { el } = await abrir();
    expect(el.textContent).toContain(
      'Nenhuma empresa cadastrada. Cadastre uma antes de criar a pessoa.',
    );
    const acao = el.querySelector('a.acao-azul') as HTMLAnchorElement;
    expect(acao.textContent).toContain('Cadastrar empresa');
    expect(acao.getAttribute('href')).toBe('/empresas');
    expect(el.querySelector('form')).toBeNull();
  });

  it('falha ao carregar mostra o erro rosa e Tentar de novo recarrega', async () => {
    listar.mockRejectedValueOnce({ status: 500 });
    const { fixture, el } = await abrir();
    expect(el.querySelector('.estado.erro')?.textContent).toContain(
      'Não deu para abrir o cadastro. Tente de novo.',
    );
    (el.querySelector('.contorno') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('salvar com campo faltando mostra o aviso e os erros nos campos', async () => {
    const { fixture, el } = await abrir();
    (el.querySelector('button[type=submit]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Confira os campos marcados.',
    );
    expect(el.textContent).toContain('Escreva o nome.');
    expect(el.textContent).toContain('CPF inválido. Confira os números.');
    expect(cadastrar).not.toHaveBeenCalled();
  });

  it('salvou: vai para o detalhe da pessoa com o aviso no estado da navegação', async () => {
    cadastrar.mockResolvedValue('p9');
    const { fixture } = await abrir();
    const navegar = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    const servico = fixture.debugElement.injector.get(TelaPessoaNovaService);
    preencherTudo(servico);
    fixture.detectChanges();
    (
      (fixture.nativeElement as HTMLElement).querySelector(
        'button[type=submit]',
      ) as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(navegar).toHaveBeenCalled());
    expect(navegar).toHaveBeenCalledWith(['/pessoas', 'p9'], {
      state: { aviso: 'Pessoa cadastrada.' },
    });
  });
});
