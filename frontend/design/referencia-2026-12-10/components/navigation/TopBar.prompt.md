Black full-width app header; put the page <Hero> as its child so header and hero share one black band.

```jsx
<TopBar items={NAV} active="adm" onNavigate={go} notifications user={{ name: 'Marina Santos', role: 'Pessoas e cultura', initials: 'MS' }}>
  <Hero title="Admissões" subtitle="12 admissões em 6 empresas." />
</TopBar>
```
