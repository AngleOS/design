"use client";

import { useState } from "react";
import { Badge, Card, CardContent, CardHeader, CardTitle, HStack, type TextProps } from "@angleos/ui";
import type { ButtonProps } from "@/components/shell/button";
import { SeedPacket } from "@/components/shell/seed-packet";
import { cn } from "@/lib/utils";

export function SeedCard({ name, sown, action, note }: { name: string; sown: boolean; action: ButtonProps; note: TextProps }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader>
        <HStack gap="xs" align="center">
          <CardTitle>{name}</CardTitle>
          {sown ? <Badge>Sown</Badge> : null}
        </HStack>
      </CardHeader>
      <CardContent className={cn(open && "border-t")}>
        <SeedPacket name={name} onToggle={() => setOpen(!open)} {...action} />
      </CardContent>
    </Card>
  );
}
