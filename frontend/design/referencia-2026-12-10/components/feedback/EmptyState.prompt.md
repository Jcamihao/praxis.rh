Empty or error state for a list or page: white card, one big sentence, one action.

```jsx
<EmptyState title="Nenhuma admissão ainda. Crie a primeira." action={<Button icon="plus">Nova admissão</Button>} />
<EmptyState tone="error" title="Não foi possível carregar a lista." action={<Button variant="secondary">Tentar de novo</Button>} />
```
