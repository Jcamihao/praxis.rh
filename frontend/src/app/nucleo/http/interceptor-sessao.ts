import { HttpErrorResponse } from '@angular/common/http';
import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { RenovarSessaoUseCase } from '../../funcionalidades/auth/aplicacao/renovar-sessao.use-case';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { ehRotaPublica } from './rota-publica';

/**
 * 401 em rota de painel dispara uma única renovação compartilhada (o caso de
 * uso deduplica as chamadas simultâneas) e repete a requisição uma vez.
 * Renovação falha: o caso de uso limpa a sessão e nós vamos para /login; o aviso
 * ?sessao=vencida só vai se havia sessão (quem nunca entrou não teve sessão vencida).
 * /auth/login e /auth/renovar nunca passam por aqui (a tela trata estas), nem
 * /publico/* (o candidato não tem sessão).
 */
export const interceptoSessao: HttpInterceptorFn = (req, next) => {
  const renovador = inject(RenovarSessaoUseCase);
  const router = inject(Router);
  const sessao = inject(SessaoStore);

  return next(req).pipe(
    catchError((erro: unknown) => {
      if (!ehQuatroUmRenovavel(req.url, erro)) return throwError(() => erro);
      const tinhaSessao = sessao.autenticado();
      return from(renovador.executar()).pipe(
        switchMap((renovada) =>
          renovada
            ? next(req)
            : (void router.navigate(
                ['/login'],
                tinhaSessao ? { queryParams: { sessao: 'vencida' } } : {},
              ),
              throwError(() => erro)),
        ),
      );
    }),
  );
};

function ehQuatroUmRenovavel(url: string, erro: unknown): boolean {
  if (!(erro instanceof HttpErrorResponse) || erro.status !== 401) return false;
  return (
    !url.startsWith('/auth/login') &&
    !url.startsWith('/auth/renovar') &&
    !ehRotaPublica(url)
  );
}
