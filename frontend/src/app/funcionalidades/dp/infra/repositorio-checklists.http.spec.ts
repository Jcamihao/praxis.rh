import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioChecklists } from '../aplicacao/repositorio-checklists';
import { RepositorioChecklistsHttp } from './repositorio-checklists.http';

function preparar(): {
  repositorio: RepositorioChecklists;
  http: HttpTestingController;
} {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RepositorioChecklists, useClass: RepositorioChecklistsHttp },
    ],
  });
  return {
    repositorio: TestBed.inject(RepositorioChecklists),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('RepositorioChecklistsHttp', () => {
  let ctx: ReturnType<typeof preparar>;

  beforeEach(() => {
    ctx = preparar();
  });

  afterEach(() => ctx.http.verify());

  it('lista pelo evento na query', async () => {
    const pendente = ctx.repositorio.listar('ADMISSAO');
    const req = ctx.http.expectOne((r) => r.url === '/dp/checklists');
    expect(req.request.params.get('evento')).toBe('ADMISSAO');
    req.flush({ itens: [], ilegiveis: 0 });
    await pendente;
  });

  it('marca passo por PATCH com o código na rota e feito no corpo', async () => {
    const marcar = ctx.repositorio.marcarPasso('c1', 'BENEFICIOS', true);
    const req = ctx.http.expectOne('/dp/checklists/c1/passos/BENEFICIOS');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ feito: true });
    req.flush({ codigo: 'BENEFICIOS', feitoEm: '2026-12-14', vencido: false });
    expect(await marcar).toEqual({
      codigo: 'BENEFICIOS',
      feitoEm: '2026-12-14',
      vencido: false,
    });
  });
});
