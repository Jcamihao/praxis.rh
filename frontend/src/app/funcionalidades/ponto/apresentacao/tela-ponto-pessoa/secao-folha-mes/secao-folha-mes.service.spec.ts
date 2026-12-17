import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../../auth/aplicacao/sessao.store';
import type { Perfil } from '../../../../auth/dominio/perfil';
import { CarregarVisaoFolhaUseCase } from '../../../aplicacao/carregar-visao-folha.use-case';
import { SecaoFolhaMesService } from './secao-folha-mes.service';

const perfilFolha: Perfil = {
  id: 'u1',
  nome: 'Ana',
  email: 'ana@exemplo.com',
  papel: 'ANALISTA',
  escritorio: { id: 'e1', nome: 'Escritório' },
  modulos: ['FOLHA'],
};

describe('SecaoFolhaMesService — erros da leitura', () => {
  const executar = vi.fn();

  const service = () => {
    TestBed.inject(SessaoStore).definir(perfilFolha);
    return TestBed.inject(SecaoFolhaMesService);
  };

  beforeEach(() => {
    executar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        SecaoFolhaMesService,
        { provide: CarregarVisaoFolhaUseCase, useValue: { executar } },
      ],
    });
  });

  it('404 "vinculo sem registro no periodo" é o vazio, não erro', async () => {
    executar.mockRejectedValue({
      status: 404,
      mensagem: 'vinculo sem registro no periodo',
    });
    const servico = service();
    await servico.iniciar('v1', '2026-12');
    expect(servico.semLeitura()).toBe(true);
    expect(servico.erro()).toBeNull();
  });

  it('403 não diz "Só administradores." (ANALISTA também lê)', async () => {
    executar.mockRejectedValue({ status: 403 });
    const servico = service();
    await servico.iniciar('v1', '2026-12');
    expect(servico.erro()).not.toContain('Só administradores.');
    expect(servico.erro()).toContain('não tem acesso');
  });
});
