// components/analytics.tsx
"use client";
import { KanorioAnalytics } from "@kanorio/elements/analytics";

// Elements are client components: import them in a file that starts with "use client", not in a Server Component such as
// app/layout.tsx. Sends an anonymous page view for the dashboard's Analytics on every page, client navigation included
export function Analytics() {
  return <KanorioAnalytics siteUrl={process.env.NEXT_PUBLIC_KANORIO_SITE_URL!} />;
}
