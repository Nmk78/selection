"use client";

import { useRouter } from "@/i18n/routing";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import Container from "@/components/site/Container";

// Signup is disabled - redirect to signin (invite-only)
export default function SignUpPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/signin");
  }, [router]);

  return (
    <Container>
      <div className="flex items-center gap-2 py-16 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Redirecting...
      </div>
    </Container>
  );
}
