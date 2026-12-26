"use client";

import { usePaginatedQuery } from "convex/react";
import { History } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { EmptyHint, SectionHeader, SkeletonRows } from "./shared";

// Owner only: every change made in the dashboard. Nobody can edit or delete it here.
export default function ActivityLog() {
  const { results, status, loadMore } = usePaginatedQuery(api.activity.list, {}, { initialNumItems: 50 });
  return (
    <div className="space-y-5">
      <SectionHeader icon={History} title="Activity" description="Who changed what, newest first. Only you can see this." />
      {status === "LoadingFirstPage" ? (
        <SkeletonRows rows={6} />
      ) : results.length === 0 ? (
        <EmptyHint title="Nothing yet" description="Changes made in the dashboard are listed here." />
      ) : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {results.map((r) => (
            <li key={r.id} className="px-3 py-2.5 text-sm sm:px-4">
              <p className="break-words text-gray-900">
                <span className="font-medium">{r.action}</span>
                {r.event && <span className="text-gray-600"> · {r.event}</span>}
              </p>
              {r.detail && <p className="mt-0.5 break-words text-gray-600">{r.detail}</p>}
              <p className="mt-0.5 break-words text-xs text-gray-500">{r.who} · {new Date(r.at).toLocaleString()}</p>
            </li>
          ))}
        </ul>
      )}
      {status === "CanLoadMore" && (
        <Button variant="outline" className="h-11 sm:h-10" onClick={() => loadMore(50)}>Show older</Button>
      )}
    </div>
  );
}
