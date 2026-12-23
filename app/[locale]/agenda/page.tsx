import { redirect } from "@/i18n/routing";

// The controls are in the admin dashboard; only the big screen lives here
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  redirect({ href: "/admin?tab=agenda", locale: (await params).locale });
}
