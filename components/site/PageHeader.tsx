import { cn } from "@/lib/utils";

// One heading style for every page: title, optional line under it, optional
// content on the right (actions, a key field).
export default function PageHeader({
  title,
  description,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-5 border-b border-gray-200 pb-6 pt-8 md:flex-row md:items-end md:justify-between md:pb-8 md:pt-12",
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold leading-snug tracking-tight text-gray-900 md:text-[28px]">
          {title}
        </h1>
        {description && (
          <div className="mt-1.5 text-sm text-gray-500">{description}</div>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </header>
  );
}
