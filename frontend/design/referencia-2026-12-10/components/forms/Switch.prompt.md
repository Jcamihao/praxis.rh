On/off toggle; the label states the current value so it never depends on track color alone.

```jsx
<Switch checked={obrig} onChange={setObrig} label={obrig ? 'Obrigatório' : 'Opcional'} />
```
