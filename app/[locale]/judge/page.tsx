import { Suspense } from "react";
import JudgePageClient from "./JudgePageClient";

// useSearchParams in the client page needs a Suspense boundary in Next.js 15
export default function JudgePage() {
  return (
    <Suspense fallback={null}>
      <JudgePageClient />
    </Suspense>
  );
}
