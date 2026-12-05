Inline notice banner in two weights: white for information, black for serious warnings.

```jsx
<Notice tone="error">Não foi possível carregar os pacientes. Confira sua conexão.</Notice>
<Notice tone="ok">Paciente cadastrado.</Notice>
<Notice>A mudança vale só para admissões novas.</Notice>
<Notice tone="serious">O arquivo sai com CPF, RG e endereço em texto aberto. Guarde com cuidado e apague depois de usar.</Notice>
<Notice tone="serious" icon="clock" action={<Button variant="light" size="sm" disabled>Tentar de novo (24)</Button>}>Muitas tentativas. Tente de novo em 24 segundos.</Notice>
```
