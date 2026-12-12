import { test, expect } from '@playwright/test';
import { capturar, type Captura } from './captura';
import { avaliar, caixaTotal, salvarPng } from './medicao';
import { ROTAS } from './secoes';
import { abrir, baseDe } from './estabilizar';

for (const { rota, nome, secoes } of ROTAS) {
  test(
    'matriz ' + nome + ' (build de produção)',
    async ({ page, context }, info) => {
      const projeto = info.project.name;
      const comparador = await context.newPage();
      await comparador.goto('about:blank');

      await abrir(page, baseDe('referencia'), rota);
      const ref: Captura = await capturar(page, secoes);
      await abrir(page, baseDe('producao'), rota);
      const ang: Captura = await capturar(page, secoes);
      salvarPng(projeto, nome + '--referencia', ref.png);
      salvarPng(projeto, nome + '--angular', ang.png);

      await avaliar(
        comparador,
        projeto,
        nome,
        'pagina',
        { png: ref.png, caixa: caixaTotal(ref) },
        { png: ang.png, caixa: caixaTotal(ang) },
      );
      for (const secao of Object.keys(secoes)) {
        const a = ref.caixas[secao];
        const b = ang.caixas[secao];
        expect.soft(b, secao + ' ausente no Angular').not.toBeNull();
        if (!a || !b) continue;
        await avaliar(
          comparador,
          projeto,
          nome,
          secao,
          { png: ref.png, caixa: a, alturaExata: a.alturaExata },
          { png: ang.png, caixa: b, alturaExata: b.alturaExata },
        );
      }
    },
  );
}
