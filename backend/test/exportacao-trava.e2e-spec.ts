import { randomUUID } from 'node:crypto';
import { travarAdmissao } from '../src/admissoes/trava-admissao';
import { comoOwner } from './acesso-owner';
import {
  type Adm,
  type Cenario,
  completar,
  criarAdmissao,
  csvDe,
  encerrarCenario,
  exportar,
  ownerAdmissao,
  prepararCenario,
} from './exportacao-fixtures';

// SERIAL: segura o lock FOR NO KEY UPDATE de uma admissao COMPLETA numa transacao real e prova que a
// exportacao HTTP espera o COMMIT. Sem o lock, a exportacao termina antes do prazo e o teste falha.
const sufixo = randomUUID().slice(0, 8);
let c: Cenario;
let trancada: Adm;

beforeAll(async () => {
  c = await prepararCenario(sufixo);
  trancada = await criarAdmissao(c, 'Candidato Trava', 1);
  await completar(c, trancada);
});

afterAll(async () => {
  await encerrarCenario(c);
});

describe('trava de linha: a exportacao espera o COMMIT de quem segura a admissao', () => {
  it('com o lock preso a exportacao nao termina; apos o commit termina 200 com o CSV', async () => {
    let travou!: () => void;
    const lockTomado = new Promise<void>((r) => (travou = r));
    let liberar!: () => void;
    const segurar = new Promise<void>((r) => (liberar = r));
    const transacao = comoOwner(async (tx) => {
      await travarAdmissao(tx, c.A, trancada.id);
      travou();
      await segurar;
    }, c.A);
    try {
      await lockTomado;
      const exportando = exportar(c, 'anaA', trancada.id).then((r) => r);
      const prazo = new Promise<'pendente'>((r) =>
        setTimeout(() => r('pendente'), 500),
      );
      const primeiro = await Promise.race([
        exportando.then(() => 'terminou' as const),
        prazo,
      ]);
      expect(primeiro).toBe('pendente');
      liberar();
      await transacao;
      const res = await exportando;
      expect(res.status).toBe(200);
      expect(csvDe(res)).toContain(trancada.cpf);
      expect((await ownerAdmissao(c, trancada.id))?.status).toBe('EXPORTADA');
    } finally {
      liberar();
      await transacao.catch(() => undefined);
    }
  });
});
