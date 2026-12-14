import { cn } from "@orca/ui/lib/utils";
import type * as React from "react";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return (
		<textarea
			className={cn(
				"border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 disabled:bg-input/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 flex field-sizing-content min-h-24 w-full resize-none rounded-2xl border bg-background px-4 py-3 text-[15px] transition-[border-color,box-shadow] outline-none hover:border-foreground/25 focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-1 md:text-[15px]",
				className
			)}
			data-slot="textarea"
			{...props}
		/>
	);
}

export { Textarea };
