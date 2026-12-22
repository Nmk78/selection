import { cn } from "@/lib/utils";

// Page width and side padding, the same on every page.
export default function Container({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10", className)}>
      {children}
    </div>
  );
}
