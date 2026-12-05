Module navigation pill for the black top bar; modules not in the client's plan are omitted (not greyed out).

```jsx
<NavPill active="adm" onChange={setScreen} items={[{ key: 'inicio', label: 'Início', icon: 'house' }, { key: 'adm', label: 'Admissões', icon: 'user-plus' }]} />
```
