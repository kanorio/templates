// components/preview-banner.tsx
"use client";
import { usePathname } from "next/navigation";

// On every page while draft mode is on, so the owner knows they see drafts and how to leave
export function PreviewBanner() {
  const pathname = usePathname();
  return (
    <div role="status">
      You are viewing drafts. <a href={`/api/draft/exit?redirect=${encodeURIComponent(pathname)}`}>Exit preview</a>
    </div>
  );
}
