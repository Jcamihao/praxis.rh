Row of the month grid in /ponto/:vinculoId. Put rows inside a white Card; on desktop add a header row (Dia · Entrada · Saída p/ intervalo · Retorno · Saída · Horas · Situação).

```jsx
<PunchDayRow day="04" weekday="qua" punches={['08:58','12:04','13:05','18:09']} hours="8h 10min" />
<PunchDayRow day="11" weekday="qua" kind="pendente" label="Sem registro" onAdjust={open} />
```
