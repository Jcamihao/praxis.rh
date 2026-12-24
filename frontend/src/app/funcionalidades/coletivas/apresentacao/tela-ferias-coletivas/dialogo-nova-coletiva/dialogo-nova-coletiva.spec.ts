import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CriarFeriasColetivasUseCase,
  ListarFeriasColetivasUseCase,
} from '../../../aplicacao/ferias-coletivas.use-cases';
import {
  FALHA_CRIACAO,
  MENSAGENS_ERRO_CRIACAO,
  type FeriasColetivaDto,
} from '../../../dominio/ferias-coletivas';
import { TelaFeriasColetivas } from '../tela-ferias-coletivas';

const campanha: FeriasColetivaDto = {
  id: 'c1',
  empresaClienteId: 'e1',
  inicio: '2027-01-04',
  fim: '2027-01-15',
  situacao: 'PLANEJADA',
  avisoMinisterioEm: null,
  avisoSindicatoEm: null,
  avisoLocalEm: null,
  criadoEm: '2026-12-01T10:00:00Z',
  aplicadoEm: null,
  canceladoEm: null,
};

describe('DialogoNovaColetiva', () => {
  const listarEmpresas = vi.fn<() => Promise<unknown[]>>();
  const listar = vi.fn<() => Promise<FeriasColetivaDto[]>>();
  const criar = vi.fn<(nova: unknown) => Promise<FeriasColetivaDto>>();
  const navegar = vi.fn<(rota: unknown[]) => Promise<boolean>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaFeriasColetivas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === nome ||
          (b.textContent ?? '').trim() === nome,
      );
    botao('Nova férias coletivas')?.click();
    fixture.detectChanges();
    const digitar = (id: string, valor: string) => {
      const campo = elemento.querySelector<HTMLInputElement>(`#${id}`);
      if (!campo) throw new Error(`sem campo ${id}`);
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, elemento, botao, digitar };
  };

  beforeEach(() => {
    listarEmpresas.mockReset();
    listar.mockReset();
    criar.mockReset();
    navegar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Router, useValue: { navigate: navegar } },
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: { executar: listarEmpresas },
        },
        {
          provide: ListarFeriasColetivasUseCase,
          useValue: { executar: listar },
        },
        {
          provide: CriarFeriasColetivasUseCase,
          useValue: { executar: criar },
        },
      ],
    });
    listarEmpresas.mockResolvedValue([{ id: 'e1', nome: 'Acme' }]);
    listar.mockResolvedValue([]);
  });

  it('empresta a empresa da lista e envia o corpo do contrato', async () => {
    criar.mockResolvedValue(campanha);
    const { botao, digitar, elemento, fixture } = await montar();
    expect(
      elemento.querySelector<HTMLSelectElement>('#coletiva-empresa')?.value,
    ).toBe('e1');
    digitar('coletiva-inicio', '04/01/2027');
    digitar('coletiva-fim', '15/01/2027');
    botao('Criar período')?.click();
    await fixture.whenStable();
    expect(criar).toHaveBeenCalledWith({
      empresaClienteId: 'e1',
      inicio: '2027-01-04',
      fim: '2027-01-15',
    });
  });

  it('valida antes de enviar: datas vazias não chamam a API', async () => {
    const { botao, elemento, fixture } = await montar();
    botao('Criar período')?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Informe o início.');
    expect(elemento.textContent).toContain('Informe o fim.');
    expect(criar).not.toHaveBeenCalled();
  });

  it('rejeita data com dia que não existe e fim antes do início', async () => {
    const { botao, elemento, digitar, fixture } = await montar();
    digitar('coletiva-inicio', '31/02/2027');
    digitar('coletiva-fim', '01/01/2027');
    botao('Criar período')?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain(
      'Data de início inválida. Use dd/mm/aaaa.',
    );
    botao('Criar período')?.click();
    digitar('coletiva-inicio', '20/01/2027');
    botao('Criar período')?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain(
      'O fim precisa ser no mesmo dia ou depois do início.',
    );
    expect(criar).not.toHaveBeenCalled();
  });

  it.each([...MENSAGENS_ERRO_CRIACAO])(
    'mapeia o erro do backend %p para texto legível',
    async (chave, textoEsperado) => {
      criar.mockRejectedValue({
        status: chave.startsWith('limite') ? 409 : 400,
        mensagem: chave,
      });
      const { botao, elemento, digitar, fixture } = await montar();
      digitar('coletiva-inicio', '04/01/2027');
      digitar('coletiva-fim', '15/01/2027');
      botao('Criar período')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(elemento.textContent).toContain(textoEsperado);
      expect(elemento.querySelector('#coletiva-inicio')).not.toBeNull();
    },
  );

  it('erro 400 desconhecido mostra a mensagem genérica com o texto do backend, nunca vazio', async () => {
    criar.mockRejectedValue({ status: 400, mensagem: 'regra nova qualquer' });
    const { botao, elemento, digitar, fixture } = await montar();
    digitar('coletiva-inicio', '04/01/2027');
    digitar('coletiva-fim', '15/01/2027');
    botao('Criar período')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.textContent).toContain(FALHA_CRIACAO);
    expect(elemento.textContent).toContain('(regra nova qualquer)');
  });

  it('falha de rede mostra aviso legível e mantém o diálogo aberto', async () => {
    criar.mockRejectedValue({ status: 0, mensagem: 'sem conexão' });
    const { botao, elemento, digitar, fixture } = await montar();
    digitar('coletiva-inicio', '04/01/2027');
    digitar('coletiva-fim', '15/01/2027');
    botao('Criar período')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Sem conexão com o servidor.');
    expect(elemento.querySelector('#coletiva-inicio')).not.toBeNull();
  });

  it('sucesso fecha, recarrega a lista e abre o detalhe da criada', async () => {
    criar.mockResolvedValue(campanha);
    const { botao, elemento, digitar, fixture } = await montar();
    digitar('coletiva-inicio', '04/01/2027');
    digitar('coletiva-fim', '15/01/2027');
    botao('Criar período')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.querySelector('#coletiva-inicio')).toBeNull();
    expect(listar).toHaveBeenCalledTimes(2);
    expect(navegar).toHaveBeenCalledWith(['/ferias-coletivas', 'c1']);
  });
});
