import { Button } from "@angleos/ui";
import { formatWeight } from "@/lib/units";

type Parcel = { id: string; label: string; grams: number };

export function ParcelList({ parcels }: { parcels: Parcel[] }) {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2 border-b pb-2">
        <h2 className="text-lg font-semibold">Parcels</h2>
        <Button size="sm">Add parcel</Button>
      </header>
      <div className="grid gap-6">
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {parcels.map((parcel) => (
            <article key={parcel.id} className="flex min-w-0 flex-col gap-3 rounded-xl border p-4">
              <div className="flex items-center gap-2">
                <span className="truncate">{parcel.label}</span>
              </div>
              <p className="text-muted-foreground">{formatWeight(parcel.grams)}</p>
            </article>
          ))}
        </section>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline">Weigh</Button>
        <Button variant="outline">Label</Button>
      </div>
      <footer className="flex gap-5 px-4 py-3">
        <span>Total</span>
      </footer>
      <div className="flex flex-col md:flex-row gap-2 md:gap-4" />
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-start">
        <li>Small</li>
        <li>Large</li>
      </ul>
    </div>
  );
}
