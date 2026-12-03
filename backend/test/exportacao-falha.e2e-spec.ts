import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  type Adm,
  type Cenario,
  alterarGrantAuditoria,
  completar,
  criarAdmissao,
  csvDe,
  encerrarCenario,
  exportacoesAuditadas,
  exportar,
  ownerAdmissao,
  prepararCenario,
  RESTAURAR_GRANT_AUDITORIA,
} from './exportacao-fixtures';

// SERIAL: REVOKE na tabela Auditoria, compartilhada com os demais e2e. Por isso nao roda em paralelo.
// O GRANT volta no finally do teste e de novo no afterAll, mesmo se o teste falhar.
const sufixo = randomUUID().slice(0, 8);
let c: Cenario;
let falhou: Adm;

beforeAll(async () => {
  c = await prepararCenario(sufixo);
  falhou = await criarAdmissao(c, 'Candidato Falha Auditoria', 3);
  await completar(c, falhou);
});

afterAll(async () => {
  await alterarGrantAuditoria(RESTAURAR_GRANT_AUDITORIA);
  await encerrarCenario(c);
});

describe('falha da auditoria dentro da transacao real', () => {
  it('sem permissao de INSERT na Auditoria: 500, nada marcado, nenhum CSV', async () => {
    await alterarGrantAuditoria(
      'REVOKE INSERT ON "Auditoria" FROM praxis_rh_app',
    );
    let resposta: request.Response;
    try {
      resposta = await exportar(c, 'anaA', falhou.id);
    } finally {
      await alterarGrantAuditoria(RESTAURAR_GRANT_AUDITORIA);
    }
    expect(resposta.status).toBe(500);
    expect(resposta.headers['content-type'] ?? '').not.toContain('text/csv');
    const linha = await ownerAdmissao(c, falhou.id);
    expect(linha?.status).toBe('COMPLETA');
    expect(linha?.exportadoEm).toBeNull();
    expect(linha?.exportadoPorId).toBeNull();
    expect(await exportacoesAuditadas(c, falhou.id)).toHaveLength(0);
  });

  it('com a permissao de volta, a mesma admissao exporta normalmente', async () => {
    const res = await exportar(c, 'anaA', falhou.id).expect(200);
    expect(csvDe(res)).toContain(falhou.cpf);
    expect((await ownerAdmissao(c, falhou.id))?.status).toBe('EXPORTADA');
  });
});
