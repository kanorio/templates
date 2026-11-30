// components/contact-form.tsx
"use client";
import { KanorioProvider } from "@kanorio/elements/provider";
import { KanorioForm } from "@kanorio/elements/form";
import "@kanorio/elements/elements.css";

// The form element draws every question type, checks answers as they are typed, runs the site's bot check and submits from
// the browser with no key: the form is public. Hosted Kanorio sites use the same component. Add your front end's domain
// under allowed origins on the site's Frontend page, or the browser cannot reach the form.
// After a successful submit the component shows the form's success message, or goes to the URL set for the form
export function ContactForm({ formId }: { formId: string }) {
  return (
    <KanorioProvider siteUrl={process.env.NEXT_PUBLIC_KANORIO_SITE_URL!}>
      <KanorioForm formId={formId} />
    </KanorioProvider>
  );
}
