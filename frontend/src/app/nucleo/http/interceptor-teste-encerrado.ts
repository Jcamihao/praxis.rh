import {
  HttpErrorResponse,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { CODIGO_TESTE_ENCERRADO } from '../../funcionalidades/auth/dominio/teste';
import { ehRotaPublica } from './rota-publica';

export const ROTA_TESTE_ENCERRADO = '/teste-encerrado';

/** Login e renovação têm tratamento próprio: a tela mostra o aviso e a renovação falha sem redirecionar aqui. */
const ROTAS_COM_TRATAMENTO_PROPRIO = ['/auth/login', '/auth/renovar'];

/** Várias chamadas podem falhar juntas com 402: só a primeira navega; a navegação em curso ainda não mudou a URL. */
@Injectable({ providedIn: 'root' })
class IrParaTesteEncerrado {
  private readonly router = inject(Router);
  private emCurso = false;

  executar(): void {
    if (this.emCurso || this.router.url === ROTA_TESTE_ENCERRADO) return;
    this.emCurso = true;
    void this.router.navigate([ROTA_TESTE_ENCERRADO]).finally(() => {
      this.emCurso = false;
    });
  }
}

/**
 * 402 TESTE_ENCERRADO numa chamada autenticada limpa a sessão e leva à tela de teste encerrado.
 * Quem já está nessa tela não é redirecionado de novo; outros 402 seguem para quem chamou.
 */
export const interceptorTesteEncerrado: HttpInterceptorFn = (req, next) => {
  const irParaTeste = inject(IrParaTesteEncerrado);
  const sessao = inject(SessaoStore);

  return next(req).pipe(
    catchError((erro: unknown) => {
      if (ehTesteEncerradoEmChamadaAutenticada(req.url, erro)) {
        sessao.limpar();
        irParaTeste.executar();
      }
      return throwError(() => erro);
    }),
  );
};

function ehTesteEncerradoEmChamadaAutenticada(
  url: string,
  erro: unknown,
): boolean {
  if (!(erro instanceof HttpErrorResponse) || erro.status !== 402) return false;
  const corpo = erro.error as { codigo?: unknown } | null;
  if (corpo?.codigo !== CODIGO_TESTE_ENCERRADO) return false;
  return (
    !ehRotaPublica(url) &&
    !ROTAS_COM_TRATAMENTO_PROPRIO.some((rota) => url.startsWith(rota))
  );
}
