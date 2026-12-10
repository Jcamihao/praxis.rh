The single error tone for praxis.rh: pink #F7CDEA background, 2px black border, alert icon and bold text. No red anywhere.

```jsx
<ErrorNotice>Confira os campos marcados.</ErrorNotice>
<ErrorNotice size="lg" action={<Button variant="secondary" icon="rotate-cw">Tentar de novo</Button>}>Não foi possível carregar os lembretes.</ErrorNotice>
```

- Field errors stay on the field (2px black border + bold line). Use ErrorNotice for form-level, dialog and screen errors.
- On an error state the only action is "Tentar de novo".
