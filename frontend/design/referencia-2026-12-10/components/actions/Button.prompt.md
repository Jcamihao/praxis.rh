Pill-shaped action button; primary is sky blue with black bold text, everything else is neutral.

```jsx
<Button icon="plus">Nova admissão</Button>
<Button variant="secondary">Recusar</Button>
<Button variant="dark">Cancelar admissão</Button>
<Button loading>Salvando…</Button>
```

- Text on the blue button is always black (#0B0B0C), never white.
- One primary per area. Secondary for the opposite action (Recusar beside Aceitar).
- Use `variant="inverse"` / `"light"` on black heroes.
- Mobile: `size="lg"` or `"xl"` with `fullWidth`.
