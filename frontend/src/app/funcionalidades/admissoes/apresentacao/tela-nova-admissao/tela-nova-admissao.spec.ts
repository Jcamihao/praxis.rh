import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioEmpresas } from '../../../empresas/aplicacao/repositorio-empresas';
import { CriarAdmissaoUseCase } from '../../aplicacao/criar-admissao.use-case';
import { RepositorioPessoas } from '../../aplicacao/repositorio-pessoas';
import { TelaNovaAdmissao } from './tela-nova-admissao';

describe('TelaNovaAdmissao', () => {
  const listarEmpresas =
    vi.fn<(pagina: number, limite: number) => Promise<unknown>>();
  const buscarPessoas = vi.fn<(termo: string) => Promise<unknown>>();
  const criarPessoa = vi.fn<(nome: string) => Promise<unknown>>();
  const criarAdmissao = vi.fn();
  const escreverClip = vi.fn<(texto: string) => Promise<void>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaNovaAdmissao);
    const elemento = fixture.nativeElement as HTMLElement;

    const estabilizar = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const preencher = async (seletor: string, valor: string) => {
      const campo = elemento.querySelector<HTMLInputElement>(seletor)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      await estabilizar();
    };
    const clicarBotao = async (texto: string) => {
      const botao = [...elemento.querySelectorAll('button')].find((b) =>
        (b.textContent ?? '').includes(texto),
      ) as HTMLButtonElement;
      botao.click();
      await estabilizar();
    };
    const escolherEmpresa = async (id: string) => {
      const seletor = elemento.querySelector('select')!;
      seletor.value = id;
      seletor.dispatchEvent(new Event('change'));
      await estabilizar();
    };
    const submeter = async () => {
      elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
      await estabilizar();
    };

    fixture.detectChanges();
    await estabilizar();
    return {
      elemento,
      estabilizar,
      preencher,
      clicarBotao,
      escolherEmpresa,
      submeter,
      salvarDireto: () =>
        (
          fixture.componentInstance as unknown as { salvar(): Promise<void> }
        ).salvar(),
    };
  };

  const preencherFormulario = async (t: Awaited<ReturnType<typeof montar>>) => {
    await t.escolherEmpresa('e1');
    await t.preencher('input[aria-label="Nome da nova pessoa"]', 'Maria Teste');
    await t.clicarBotao('Criar pessoa');
    await t.preencher('input[aria-label="Cargo"]', 'Auxiliar');
    await t.preencher('input[type="date"]', '2026-12-15');
    await t.submeter();
  };

  beforeEach(() => {
    listarEmpresas.mockReset();
    buscarPessoas.mockReset();
    criarPessoa.mockReset();
    criarAdmissao.mockReset();
    escreverClip.mockReset();
    listarEmpresas.mockResolvedValue({
      itens: [
        { id: 'e1', nome: 'Acme Ltda', cnpj: '11222333000181', criadoEm: '' },
      ],
      total: 1,
    });
    Object.assign(navigator, { clipboard: { writeText: escreverClip } });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: RepositorioEmpresas, useValue: { listar: listarEmpresas } },
        {
          provide: RepositorioPessoas,
          useValue: { buscar: buscarPessoas, criar: criarPessoa },
        },
        {
          provide: CriarAdmissaoUseCase,
          useValue: { executar: criarAdmissao },
        },
      ],
    });
  });

  it('carrega as empresas para escolha', async () => {
    const { elemento } = await montar();

    expect(listarEmpresas).toHaveBeenCalledWith(1, 50);
    expect(elemento.querySelector('option[value="e1"]')?.textContent).toContain(
      'Acme Ltda',
    );
  });

  it('campos vazios ou data irreal não chamam o servidor', async () => {
    criarPessoa.mockResolvedValue({ id: 'p1', nome: 'Maria Teste' });
    const t = await montar();

    await t.submeter();
    expect(criarAdmissao).not.toHaveBeenCalled();
    expect(t.elemento.textContent).toContain(
      'Preencha empresa, pessoa, cargo e uma data de início válida.',
    );

    await t.escolherEmpresa('e1');
    await t.preencher('input[aria-label="Nome da nova pessoa"]', 'Maria Teste');
    await t.clicarBotao('Criar pessoa');
    await t.preencher('input[aria-label="Cargo"]', 'Auxiliar');
    await t.preencher('input[type="date"]', '2026-02-30');
    await t.submeter();

    expect(criarAdmissao).not.toHaveBeenCalled();
    expect(t.elemento.textContent).toContain(
      'Data de início deve ser uma data real em AAAA-MM-DD.',
    );
  });

  it('cria a pessoa nova, salva e mostra o link copiável sem dado do candidato', async () => {
    criarPessoa.mockResolvedValue({ id: 'p1', nome: 'Maria Teste' });
    criarAdmissao.mockResolvedValue({
      id: 'a1',
      token: 'TOKEN43CARACTERES',
      linkExpiraEm: '2026-12-08T12:00:00.000Z',
    });
    const t = await montar();

    await preencherFormulario(t);

    expect(criarPessoa).toHaveBeenCalledWith('Maria Teste');
    expect(criarAdmissao).toHaveBeenCalledWith({
      empresaClienteId: 'e1',
      pessoaId: 'p1',
      cargo: 'Auxiliar',
      dataInicio: '2026-12-15',
    });
    const mensagem = t.elemento.querySelector('.mensagem')!.textContent ?? '';
    expect(mensagem).toContain(
      `${window.location.origin}/app/admissao/TOKEN43CARACTERES`,
    );
    expect(mensagem).not.toContain('Maria');

    await t.clicarBotao('Copiar link');
    expect(escreverClip).toHaveBeenCalledWith(mensagem);
  });

  it('404 do servidor vira a mensagem de atualizar a tela', async () => {
    criarPessoa.mockResolvedValue({ id: 'p1', nome: 'Maria Teste' });
    criarAdmissao.mockRejectedValue({
      status: 404,
      mensagem: 'não encontrado',
    });
    const t = await montar();

    await preencherFormulario(t);

    expect(t.elemento.textContent).toContain(
      'Empresa ou pessoa não encontrada. Atualize a tela.',
    );
  });

  it('salvar chamado duas vezes seguidas cria uma só admissão', async () => {
    criarPessoa.mockResolvedValue({ id: 'p1', nome: 'Maria Teste' });
    criarAdmissao.mockReturnValue(new Promise(() => undefined));
    const t = await montar();
    await preencherFormulario(t);

    void t.salvarDireto();
    void t.salvarDireto();
    await t.estabilizar();

    expect(criarAdmissao).toHaveBeenCalledTimes(1);
  });

  it('mais de 50 empresas mostra o aviso de busca pelo nome', async () => {
    listarEmpresas.mockResolvedValue({
      itens: [
        { id: 'e1', nome: 'Acme Ltda', cnpj: '11222333000181', criadoEm: '' },
      ],
      total: 77,
    });
    const t = await montar();

    expect(t.elemento.textContent).toContain(
      'Mostrando as 50 primeiras. Busque pelo nome.',
    );
  });
});
