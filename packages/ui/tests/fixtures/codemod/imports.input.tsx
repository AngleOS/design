"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/shell/card";
import { Badge } from "@/components/shell/badge";
import type { ButtonProps } from "@/components/shell/button";
import type { TextProps } from "@/components/shell/text";
import { SeedPacket } from "@/components/shell/seed-packet";
import { cn } from "@/lib/utils";

export function SeedCard({ name, sown, action, note }: { name: string; sown: boolean; action: ButtonProps; note: TextProps }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle>{name}</CardTitle>
          {sown ? <Badge>Sown</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className={cn(open && "border-t")}>
        <SeedPacket name={name} onToggle={() => setOpen(!open)} {...action} />
      </CardContent>
    </Card>
  );
}
