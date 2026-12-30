import * as React from "react";
import { Table as BaseTable } from "@/components/ui/table";

/** Wide GMA result tables scroll horizontally; on small screens a visible cue says so. */
export const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>((props, ref) => (
  <div>
    <p className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground md:hidden" data-testid="gma-scroll-cue">
      <span aria-hidden="true">↔</span> Swipe sideways to see all columns
    </p>
    <BaseTable ref={ref} {...props} />
  </div>
));
Table.displayName = "GmaTable";
