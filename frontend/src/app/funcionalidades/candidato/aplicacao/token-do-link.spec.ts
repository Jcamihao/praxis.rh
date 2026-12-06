import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { TokenDoLink } from './token-do-link';

describe('TokenDoLink', () => {
  let token: TokenDoLink;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    token = TestBed.inject(TokenDoLink);
  });

  it('começa sem token', () => {
    expect(token.obter()).toBeNull();
  });

  it('guarda e limpa o token só em memória', () => {
    token.definir('abc123');
    expect(token.obter()).toBe('abc123');
    expect(sessionStorage.length + localStorage.length).toBe(0);

    token.limpar();
    expect(token.obter()).toBeNull();
  });
});
