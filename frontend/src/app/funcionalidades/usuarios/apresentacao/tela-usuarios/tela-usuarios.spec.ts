import { provideHttpClient } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { RepositorioUsuarios } from '../../aplicacao/repositorio-usuarios';
import type { Usuario } from '../../dominio/usuario';
import { TelaUsuarios } from './tela-usuarios';
import { TelaUsuariosService } from './tela-usuarios.service';

const usuario = (extra: Partial<Usuario>): Usuario => ({
  id: 'outro',
  nome: 'Bia Souza',
  email: 'bia@empresa.com',
  papel: 'ANALISTA',
  estado: 'ATIVO',
  criadoEm: '2026-12-01T10:00:00.000Z',
  conviteExpiraEm: null,
  modulos: null,
  ...extra,
});

describe('TelaUsuarios', () => {
  const listar = vi.fn<() => Promise<Usuario[]>>();
  const criar = vi.fn();
  const alterar = vi.fn<(id: string, alteracao: unknown) => Promise<void>>();
  const reenviarConvite = vi.fn<(id: string) => Promise<{ estado: string }>>();
  const reativar = vi.fn<(id: string) => Promise<{ estado: string }>>();

  const assentar = async (fixture: ComponentFixture<TelaUsuarios>) => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const montar = async (): Promise<ComponentFixture<TelaUsuarios>> => {
    const fixture = TestBed.createComponent(TelaUsuarios);
    fixture.detectChanges();
    await assentar(fixture);
    return fixture;
  };

  const texto = (fixture: ComponentFixture<TelaUsuarios>) =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  const botao = (
    fixture: ComponentFixture<TelaUsuarios>,
    rotulo: string,
    dentro: HTMLElement = fixture.nativeElement as HTMLElement,
  ) =>
    Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) =>
        b.textContent?.trim() === rotulo ||
        b.getAttribute('aria-label') === rotulo,
    );

  const dialogoDesativar = (fixture: ComponentFixture<TelaUsuarios>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'prax-dialogo-desativar-usuario',
    ) as HTMLElement;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: RepositorioUsuarios,
          useValue: { listar, criar, alterar, reenviarConvite, reativar },
        },
      ],
    });
    TestBed.inject(SessaoStore).definir({
      id: 'eu',
      nome: 'Ana Admin',
      email: 'ana@empresa.com',
      papel: 'ADMIN',
      escritorio: { id: 'e1', nome: 'Escritório' },
      modulos: ['PESSOAS', 'DP'],
    });
  });

  it('lista os usuários com estado e papel', async () => {
    listar.mockResolvedValue([usuario({ estado: 'PENDENTE' })]);
    const fixture = await montar();
    expect(texto(fixture)).toContain('Bia Souza');
    expect(texto(fixture)).toContain('Convite pendente');
    expect(texto(fixture)).toContain('Analista');
  });

  it('lista vazia mostra a chamada para convidar', async () => {
    listar.mockResolvedValue([]);
    const fixture = await montar();
    expect(texto(fixture)).toContain(
      'Nenhum usuário ainda. Convide o primeiro.',
    );
  });

  it('erro de carga mostra alerta e Tentar de novo recarrega', async () => {
    listar.mockRejectedValueOnce({ status: 500, mensagem: '' });
    const fixture = await montar();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]'),
    ).not.toBeNull();
    listar.mockResolvedValueOnce([usuario({})]);
    botao(fixture, 'Tentar de novo')?.click();
    await assentar(fixture);
    expect(texto(fixture)).toContain('Bia Souza');
  });

  it('não oferece desativar o próprio usuário', async () => {
    listar.mockResolvedValue([usuario({ id: 'eu', nome: 'Ana Admin' })]);
    const fixture = await montar();
    expect(botao(fixture, 'Desativar Ana Admin')).toBeUndefined();
    expect(botao(fixture, 'Alterar acesso de Ana Admin')).toBeDefined();
  });

  it('reenviar convite só aparece para pendente', async () => {
    listar.mockResolvedValue([usuario({ estado: 'ATIVO' })]);
    const fixture = await montar();
    expect(botao(fixture, 'Reenviar convite de Bia Souza')).toBeUndefined();
  });

  it('desativar pede confirmação antes de chamar o servidor', async () => {
    listar.mockResolvedValue([usuario({})]);
    alterar.mockResolvedValue(undefined);
    const fixture = await montar();
    botao(fixture, 'Desativar Bia Souza')?.click();
    fixture.detectChanges();
    expect(alterar).not.toHaveBeenCalled();
    const dialogo = dialogoDesativar(fixture);
    botao(fixture, 'Desativar', dialogo)?.click();
    await assentar(fixture);
    expect(alterar).toHaveBeenCalledWith('outro', { ativo: false });
  });

  it('confirmar desativação duas vezes envia uma só vez', async () => {
    listar.mockResolvedValue([usuario({})]);
    let liberar!: () => void;
    alterar.mockImplementation(
      () => new Promise<void>((resolve) => (liberar = resolve)),
    );
    const fixture = await montar();
    botao(fixture, 'Desativar Bia Souza')?.click();
    fixture.detectChanges();
    const dialogo = dialogoDesativar(fixture);
    const confirmar = botao(fixture, 'Desativar', dialogo);
    confirmar?.click();
    confirmar?.click();
    expect(alterar).toHaveBeenCalledTimes(1);
    liberar();
    await assentar(fixture);
  });
  it('desativar o próprio usuário nunca chama o servidor', async () => {
    listar.mockResolvedValue([usuario({ id: 'eu', nome: 'Ana Admin' })]);
    const fixture = await montar();
    const servico = fixture.debugElement.injector.get(TelaUsuariosService);
    await servico.confirmarDesativacao(usuario({ id: 'eu' }));
    expect(alterar).not.toHaveBeenCalled();
  });

  it('falha de rede ao desativar manda conferir a lista e não repete', async () => {
    listar.mockResolvedValue([usuario({})]);
    alterar.mockRejectedValue({ status: 0, mensagem: '' });
    const fixture = await montar();
    botao(fixture, 'Desativar Bia Souza')?.click();
    fixture.detectChanges();
    botao(fixture, 'Desativar', dialogoDesativar(fixture))?.click();
    await assentar(fixture);
    expect(alterar).toHaveBeenCalledTimes(1);
    expect(texto(fixture)).toContain(
      'Confira a lista antes de tentar de novo.',
    );
  });

  const abrirEdicao = async (alvo: Partial<Usuario>, rotulo: string) => {
    listar.mockResolvedValue([usuario(alvo)]);
    alterar.mockResolvedValue(undefined);
    const fixture = await montar();
    botao(fixture, rotulo)?.click();
    fixture.detectChanges();
    return fixture;
  };

  const marcar = (fixture: ComponentFixture<TelaUsuarios>, rotulo: string) => {
    const caixa = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLLabelElement>(
        'prax-dialogo-editar-usuario label',
      ),
    )
      .find((l) => l.textContent?.trim() === rotulo)
      ?.querySelector('input');
    caixa?.click();
    fixture.detectChanges();
  };

  const salvar = async (fixture: ComponentFixture<TelaUsuarios>) => {
    botao(fixture, 'Salvar')?.click();
    await assentar(fixture);
  };

  it('alterar módulos de analista envia só os módulos marcados', async () => {
    const fixture = await abrirEdicao({}, 'Alterar acesso de Bia Souza');
    marcar(fixture, 'Pessoas');
    await salvar(fixture);
    expect(alterar).toHaveBeenCalledWith('outro', { modulos: ['PESSOAS'] });
  });

  it('não permite editar módulos do próprio usuário', async () => {
    const fixture = await abrirEdicao(
      { id: 'eu', nome: 'Ana Admin', papel: 'ANALISTA' },
      'Alterar acesso de Ana Admin',
    );
    expect(texto(fixture)).not.toContain('Nenhum marcado');
  });

  it('administrador não mostra módulos no diálogo', async () => {
    const fixture = await abrirEdicao(
      { papel: 'ADMIN' },
      'Alterar acesso de Bia Souza',
    );
    expect(texto(fixture)).not.toContain('Nenhum marcado');
  });
  it('salvar edição do próprio usuário nunca envia módulos', async () => {
    listar.mockResolvedValue([usuario({ id: 'eu', nome: 'Ana Admin' })]);
    alterar.mockResolvedValue(undefined);
    const fixture = await montar();
    const servico = fixture.debugElement.injector.get(TelaUsuariosService);
    await servico.salvarEdicao(usuario({ id: 'eu', papel: 'ANALISTA' }), {
      papel: 'ANALISTA',
      modulos: ['PESSOAS'],
    });
    expect(alterar).not.toHaveBeenCalled();
  });

  const abrirReativacao = async (alvo: Partial<Usuario>) => {
    listar.mockResolvedValue([usuario({ estado: 'DESATIVADO', ...alvo })]);
    const fixture = await montar();
    botao(fixture, 'Reativar Bia Souza')?.click();
    fixture.detectChanges();
    return fixture;
  };

  const dialogoReativar = (fixture: ComponentFixture<TelaUsuarios>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'prax-dialogo-reativar-usuario',
    ) as HTMLElement;

  it('reativar só aparece para desativado e pede confirmação antes do servidor', async () => {
    const fixture = await abrirReativacao({});
    expect(reativar).not.toHaveBeenCalled();
    expect(dialogoReativar(fixture).textContent).toContain(
      'A pessoa recebe um convite novo por e-mail e define uma senha nova; a senha antiga não volta a valer.',
    );
  });

  it('usuário ativo não tem a ação Reativar', async () => {
    listar.mockResolvedValue([usuario({ estado: 'ATIVO' })]);
    const fixture = await montar();
    expect(botao(fixture, 'Reativar Bia Souza')).toBeUndefined();
  });

  it('confirmar reativa, mostra Convite enviado e recarrega a lista', async () => {
    reativar.mockResolvedValue({ estado: 'PENDENTE' });
    const fixture = await abrirReativacao({});
    botao(fixture, 'Reativar', dialogoReativar(fixture))?.click();
    await assentar(fixture);
    expect(reativar).toHaveBeenCalledWith('outro');
    expect(texto(fixture)).toContain('Convite enviado.');
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('duplo clique em Reativar envia uma vez só', async () => {
    reativar.mockReturnValue(new Promise(() => undefined));
    const fixture = await abrirReativacao({});
    const confirmar = botao(fixture, 'Reativar', dialogoReativar(fixture));
    confirmar?.click();
    confirmar?.click();
    expect(reativar).toHaveBeenCalledTimes(1);
  });

  it.each([
    [409, 'Este usuário não está desativado.'],
    [429, 'Muitos convites enviados. Tente mais tarde.'],
    [
      0,
      'Não sabemos se a mudança foi salva. Confira a lista antes de tentar de novo.',
    ],
  ])(
    'falha %s mostra o texto certo e não repete sozinho',
    async (status, mensagem) => {
      reativar.mockRejectedValue({ status, mensagem: '' });
      const fixture = await abrirReativacao({});
      botao(fixture, 'Reativar', dialogoReativar(fixture))?.click();
      await assentar(fixture);
      expect(reativar).toHaveBeenCalledTimes(1);
      expect(dialogoReativar(fixture).textContent).toContain(mensagem);
    },
  );
});
