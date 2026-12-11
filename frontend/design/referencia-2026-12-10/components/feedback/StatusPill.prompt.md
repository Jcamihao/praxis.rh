Status label = 9px dot whose SHAPE carries meaning + text; use for every status (admission, document, attendance, reminder).

```jsx
<StatusPill status="conferencia" />
<StatusPill status="ilegivel" size="sm" surface="page" />
<StatusPill status="atrasado" variant="plain" />
```

- Admission: Aguardando (outline) · Em conferência (blue) · Completa (black) · Exportada (black square) · Cancelada (gray dash).
- Document: Falta (dashed) · Para conferir (blue) · Aprovado (black) · Ilegível (hollow square). The candidate never sees "Aprovado" — use "Enviado".
- Blue is never the only carrier of meaning; the text is always present.
