Editorial list row (e.g. people by area) that expands in place; only one row open at a time.

```jsx
<ExpandableRow title="Ana Ribeiro" subtitle="Product designer" meta={<StatusPill status="presente" variant="plain" />} open={open} onToggle={toggle}>
  <DetailGrid items={[{ label: 'Gestor', value: 'Henrique Alves' }]} />
</ExpandableRow>
```
