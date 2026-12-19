import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DadosBancariosDto } from './mestre-dto';

const CHAVE_CPF_INVALIDO = '529.982.247-24';

function errosDe(corpo: Record<string, unknown>) {
  return validateSync(plainToInstance(DadosBancariosDto, corpo));
}

const bancario = { banco: '001', agencia: '1234', conta: '56789-0' };

describe('DadosBancariosDto com chave de destino', () => {
  it('sem chave continua valido', () => {
    expect(errosDe(bancario)).toHaveLength(0);
  });

  it('chave valida passa', () => {
    const erros = errosDe({
      ...bancario,
      chavePix: { tipo: 'CPF', valor: '52998224725' },
    });
    expect(erros).toHaveLength(0);
  });

  it('chave invalida reprova sem repetir o valor na mensagem', () => {
    const erros = errosDe({
      ...bancario,
      chavePix: { tipo: 'CPF', valor: CHAVE_CPF_INVALIDO },
    });
    expect(erros.length).toBeGreaterThan(0);
    const mensagens = erros.flatMap((e) =>
      Object.values(
        e.children?.length
          ? (e.children[0].constraints ?? {})
          : (e.constraints ?? {}),
      ),
    );
    expect(mensagens).toContain('chave invalida');
    expect(JSON.stringify(mensagens)).not.toContain(CHAVE_CPF_INVALIDO);
  });

  it('tipo fora da lista reprova', () => {
    const erros = errosDe({
      ...bancario,
      chavePix: { tipo: 'PHONE', valor: '+5511999998888' },
    });
    expect(erros.length).toBeGreaterThan(0);
  });
});
