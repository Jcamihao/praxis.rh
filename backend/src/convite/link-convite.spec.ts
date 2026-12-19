import { linkDoConvite } from './link-convite';

describe('linkDoConvite', () => {
  it('monta urlApp + /convite/ + token', () => {
    expect(linkDoConvite('tok123', 'https://app.exemplo.test')).toBe(
      'https://app.exemplo.test/convite/tok123',
    );
  });

  it('tira barras finais da urlApp', () => {
    expect(linkDoConvite('tok', 'https://app.exemplo.test///')).toBe(
      'https://app.exemplo.test/convite/tok',
    );
  });

  it('sem urlApp vira so o caminho', () => {
    expect(linkDoConvite('tok', '')).toBe('/convite/tok');
  });
});
