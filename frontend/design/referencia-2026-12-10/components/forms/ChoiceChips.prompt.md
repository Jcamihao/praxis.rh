Single-choice pills for 2–5 short options; selected is black with white text (blue stays reserved for the primary action).

```jsx
<ChoiceChips label="Tipo" value={tipo} onChange={setTipo} options={['Férias', 'Licença', 'Atestado', 'Falta justificada']} />
<ChoiceChips tone="joined" value={sinal} onChange={setSinal} options={[{ value: '+', label: 'Creditar' }, { value: '-', label: 'Compensar' }]} />
```
