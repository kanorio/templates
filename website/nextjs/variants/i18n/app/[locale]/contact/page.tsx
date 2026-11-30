// app/[locale]/contact/page.tsx
import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";

export const metadata: Metadata = { title: "Contact" };

export default function Contact() {
  // <KanorioForm> draws its buttons and messages in the language of <html lang>; the questions come as written in the primary
  // language. For translated questions, build the form with forms.client({ locale }) (see the Forms guide)
  const formId = process.env.NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID;
  return (
    <>
      <h1>Contact</h1>
      {formId ? <ContactForm formId={formId} /> : <p>Set NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID to show the contact form.</p>}
    </>
  );
}
