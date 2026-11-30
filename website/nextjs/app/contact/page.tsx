// app/contact/page.tsx
import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";

export const metadata: Metadata = { title: "Contact" };

export default function Contact() {
  // The id of a form in the Kanorio dashboard (Marketing › Forms). A form id is not a secret
  const formId = process.env.NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID;
  return (
    <>
      <h1>Contact</h1>
      {formId ? <ContactForm formId={formId} /> : <p>Set NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID to show the contact form.</p>}
    </>
  );
}
