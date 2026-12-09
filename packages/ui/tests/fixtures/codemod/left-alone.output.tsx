import { cn } from "@/lib/utils";

function HStack({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

export function Shelf({ compact }: { compact: boolean }) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className={cn("flex gap-2", compact && "gap-1")} />
      <div className="flex gap-x-4 gap-y-2" />
      <div className="inline-flex items-center gap-1" />
      <div className="hidden md:flex gap-2" />
      <div className="flex md:items-center gap-2" />
      <div className="grid grid-flow-col gap-2" />
      <div className="grid justify-between gap-4" />
      <div className="flex gap-[var(--shelf-gap)]" />
      <div className="flex hover:gap-4 gap-2" />
      <div className="flex flex-row-reverse gap-2" />
      <div className="flex gap-2 items-center">
        <HStack>Jars</HStack>
      </div>
      <div className="grid place-items-center gap-2 p-6" />
      <div className="p-4 rounded-lg border" />
    </div>
  );
}
