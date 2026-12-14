// Lista carregando (#357, DEC-146): três cartões vazios no lugar da lista, em todos os níveis de
// animação. Só no nível Vivas eles "respiram" (a única animação que se repete), e por isso não
// têm texto: o "Carregando…" fica embaixo, parado. Ao chegar a lista, o componente sai de cena e
// a respiração para junto. Três cartões no máximo, para não pesar num celular simples.
export function ListLoading() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="flex flex-col gap-3" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="list-skeleton h-16 rounded-lg bg-border" />
        ))}
      </div>
      <p className="text-muted">Carregando…</p>
    </div>
  );
}
