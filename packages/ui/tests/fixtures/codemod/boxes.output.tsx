import { Button, Grid, HStack, Stack, VStack, Wrap } from "@angleos/ui";
import { formatWeight } from "@/lib/units";

type Parcel = { id: string; label: string; grams: number };

export function ParcelList({ parcels }: { parcels: Parcel[] }) {
  return (
    <VStack gap="md">
      <HStack as="header" gap="xs" align="center" justify="between" className="border-b pb-2">
        <h2 className="text-lg font-semibold">Parcels</h2>
        <Button size="sm">Add parcel</Button>
      </HStack>
      <VStack gap="lg">
        <Grid as="section" columns={{ base: 1, md: 3 }} gap="lg">
          {parcels.map((parcel) => (
            <VStack as="article" key={parcel.id} gap="sm" padding="md" className="min-w-0 rounded-xl border">
              <HStack gap="xs" align="center">
                <span className="truncate">{parcel.label}</span>
              </HStack>
              <p className="text-muted-foreground">{formatWeight(parcel.grams)}</p>
            </VStack>
          ))}
        </Grid>
      </VStack>
      <Wrap gap="xs" align="stretch">
        <Button variant="outline">Weigh</Button>
        <Button variant="outline">Label</Button>
      </Wrap>
      <HStack as="footer" gap="lg" paddingX="md" paddingY="sm" align="stretch">
        <span>Total</span>
      </HStack>
      <Stack direction={{ base: "column", md: "row" }} gap={{ base: "xs", md: "md" }} />
      <Grid as="ul" columns={{ base: 2, lg: 4 }} gap="sm" align="start">
        <li>Small</li>
        <li>Large</li>
      </Grid>
    </VStack>
  );
}
