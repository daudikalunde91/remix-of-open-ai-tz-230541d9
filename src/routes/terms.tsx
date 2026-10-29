import { LegalLayout, type LegalSection } from "@/components/rafiki/LegalLayout";
import { Link, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service · Rafiki AI" },
      { name: "description", content: "Read the draft terms covering Rafiki AI accounts, AI-generated content, acceptable use and service limitations." },
      { property: "og:title", content: "Terms of Service · Rafiki AI" },
      { property: "og:description", content: "Terms for using Rafiki AI and understanding the limits of AI-generated content." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://rafikii-ai.lovable.app/terms" }],
  }),
  component: TermsPage,
});

const sections: LegalSection[] = [
  { id: "service", title: "About the service", content: <p>Rafiki AI is an AI assistant from DRS Company Limited for conversation, learning, writing, document and image analysis, and image generation. These terms are a draft for owner and legal review, not confirmation that the application is approved for Google Play or compliant in every jurisdiction.</p> },
  { id: "account", title: "Your account", content: <p>Keep your sign-in credentials secure and provide accurate account information. Do not access another person's account without authorization. Eligibility and any age or parental-consent requirements must be finalized by the owner before public store distribution.</p> },
  { id: "ai-limitations", title: "AI limitations", content: <>
    <p>AI replies may be inaccurate, incomplete, outdated or unsuitable for your situation. Verify important information independently. Rafiki is not a substitute for qualified medical, legal, financial or other professional advice, and is not an emergency service.</p>
    <p>Generated images and text may resemble other outputs. No guarantee is made that an output is original, exclusive, copyrightable or free of third-party rights.</p>
  </> },
  { id: "content", title: "Your content and permissions", content: <>
    <p>Submitting content does not transfer ownership of your existing rights to DRS Company Limited. You must have the necessary rights and permissions to upload files, images or screen captures, including information belonging to other people.</p>
    <p>Your submissions are processed by the application and its providers to deliver the requested response and maintain the service, as described in the <Link to="/privacy">Privacy Policy</Link>. Rights in generated content remain subject to applicable law and provider terms. Review content before publishing or relying on it.</p>
  </> },
  { id: "use", title: "Responsible use", content: <p>Use the service lawfully. Do not use it for fraud, harassment, exploitation, impersonation, infringement, malware or unauthorized access. Do not attempt to bypass security or expose another person's private information. The AI providers' safety and acceptable-use rules also apply.</p> },
  { id: "availability", title: "Availability and external services", content: <p>Features depend on internet access, device support and external services, and may be interrupted, limited or changed. Voice, camera and screen features may not be available on every device. These terms do not promise unlimited access or permanently free AI usage; any future paid offering must disclose its price and conditions before purchase.</p> },
  { id: "rights", title: "Brand and third-party rights", content: <p>Use of Rafiki AI does not grant ownership of its name, logo or other protected materials. Respect third-party copyright, trademarks, privacy and other rights. A chatbot's general functionality does not by itself resolve questions about copied code, branding, designs or generated content.</p> },
  { id: "responsibility", title: "Responsibility and legal rights", content: <p>You are responsible for how you use and share outputs. No statement in these draft terms removes rights or protections that applicable law does not allow to be waived. Governing law, dispute procedures and any liability provisions must be confirmed through legal review rather than assumed from the creator's location.</p> },
  { id: "deletion", title: "Ending use and data deletion", content: <p>You can stop using the service, sign out, delete local conversations and manage saved memories. Signing out does not delete an account. The owner must provide a verified account-deletion contact and process before store submission; see the <Link to="/privacy">Privacy Policy</Link> for current controls and outstanding details.</p> },
  { id: "contact", title: "Contact and changes", content: <p>Service contact: DRS Company Limited — daudikalunde29@gmail.com or +255 665 926 575. Governing law and dispute procedures still require legal review before these terms are finalized. Updates will be shown with a revised date; material changes should be communicated as required by applicable law.</p> },
];

function TermsPage() {
  return <LegalLayout title="Terms of Service" introduction="The terms below describe using Rafiki responsibly, your content, and the important limitations of an AI assistant." sections={sections} />;
}