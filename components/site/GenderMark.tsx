import { cn } from "@/lib/utils";

// The only place the blue/teal identity shows: a small dot before the title
// a candidate is running for.
export default function GenderMark({
  gender,
  className,
}: {
  gender: "male" | "female";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
        gender === "male" ? "bg-candidate-male-600" : "bg-candidate-female-700",
        className
      )}
    />
  );
}
