Confirmation dialog for irreversible or sensitive actions (cancel, export, new link); bottom sheet on mobile.

```jsx
<Dialog title="Exportar CSV" onClose={close} actions={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button icon="download">Baixar CSV</Button></>}>
  <Notice tone="serious">O arquivo sai com CPF, RG e endereço em texto aberto. Guarde com cuidado e apague depois de usar.</Notice>
</Dialog>
```

- Two-step confirmation for destructive actions: step 1 explains, step 2 asks "Tem certeza?" with a dark button.
