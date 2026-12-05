Labeled input or textarea with Praxis error treatment (2px black border + bold message with icon).

```jsx
<TextField label="Cargo" value={cargo} onChange={e => setCargo(e.target.value)} maxLength={80} />
<TextField label="CPF" inputMode="numeric" value="123.456.789-00" error="CPF inválido. Confira os números." />
<TextField label="Nome" value="Lucas Ferreira" readOnly />
```

- Errors never rely on color: border weight + icon + text.
- Mask CPF/phone/date in the parent (000.000.000-00, (00) 00000-0000, dd/mm/aaaa).
