import Image from "next/image";
import Link from "next/link";

// Rendered outside the locale layout, so the text is in both languages.
export default function NotFound() {
  return (
    <div className="flex min-h-[80vh] w-full flex-col items-center justify-center px-6 text-center">
      <Image src="/logo-128.webp" alt="" width={40} height={40} className="h-10 w-10" />
      <p className="mt-6 text-sm text-gray-400">404</p>
      <h1 className="mt-1 text-xl font-semibold text-gray-900">စာမျက်နှာ ရှာမတွေ့ပါ</h1>
      <p className="mt-1 text-gray-500">Page not found</p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center rounded-md border border-gray-200 px-4 text-sm font-medium text-gray-900 transition-colors hover:border-gray-400"
      >
        PU Selection
      </Link>
    </div>
  );
}
