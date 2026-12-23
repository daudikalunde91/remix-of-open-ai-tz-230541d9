import { LegalLayout, type LegalSection } from "@/components/rafiki/LegalLayout";
import { Link, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · Rafiki AI" },
      { name: "description", content: "How Rafiki AI handles account information, conversations, memories, uploads and voice features." },
      { property: "og:title", content: "Privacy Policy · Rafiki AI" },
      { property: "og:description", content: "Read about your information and privacy choices when using Rafiki AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://rafikii-ai.lovable.app/privacy" }],
  }),
  component: PrivacyPage,
});

const sections: LegalSection[] = [
  { id: "about", title: "About this policy", content: <p>Rafiki AI is an AI assistant from DRS Company Limited. This policy describes the application's current handling of personal information. It is a draft pending the owner's confirmation of privacy contact details, service-provider terms and applicable legal requirements.</p> },
  { id: "information", title: "Information processed", content: <ul>
    <li>Account information: email address, full name, username, profile details and authentication information. If you use Google sign-in, the sign-in service processes information required to authenticate you.</li>
    <li>Conversation content: messages, AI replies, uploaded images and documents, and screen captures you choose to share.</li>
    <li>Saved memories: personal details you ask Rafiki to remember, and details detected from your messages, such as your name or interests.</li>
    <li>Technical information: requests, errors and diagnostic information needed to operate and troubleshoot the service.</li>
  </ul> },
  { id: "purposes", title: "How information is used", content: <p>Information is used to sign you in, maintain your profile, respond to messages, analyze attachments, generate images, personalize replies with saved memories, and maintain service reliability and security. Do not submit passwords, payment-card details or sensitive information that is unnecessary for your conversation.</p> },
  { id: "ai-providers", title: "AI and service providers", content: <>
    <p>Text conversations and supported attachments are sent to Google Gemini through a secure connector using the owner's Google API account. Saved account memories and profile information are not added to Gemini chat requests. Information you type or attach yourself, including personal details in earlier messages in the same conversation, is still sent as conversation context. Google's free tier may use inputs and outputs to improve its products. Avoid sending sensitive information.</p>
    <p>Optional live web research, image generation and voice features continue to use Lovable AI Gateway. Web reference images use Parallel. These services have separate usage limits; changing the text-chat provider does not make these features free.</p>
    <p>Lovable Cloud provides account and database services. These providers process information under their own service terms. Their retention, training practices and processing locations are not guaranteed by this application; the owner must verify and complete these disclosures before public store submission.</p>
  </> },
  { id: "storage", title: "Storage and retention", content: <>
    <p>Conversation history is stored in this browser's local storage. Saved memories are cached on your device and synchronized to the account database. Profile information is stored in Lovable Cloud. Authentication uses browser storage to keep your session.</p>
    <p>Locally stored conversations can remain on a shared device after sign-out. Clearing site data removes local history and cached information, but does not delete your account or cloud-stored memories. Cloud records remain until deleted; a fixed retention schedule and provider backup retention have not yet been confirmed.</p>
  </> },
  { id: "permissions", title: "Camera, microphone and screen", content: <>
    <p>Camera, gallery and file access are used when you choose an attachment. Screen sharing captures a still image of the screen or window you select; it is not a continuous broadcast. Check that a capture does not reveal private information before sending it.</p>
    <p>Voice input uses your browser's speech-recognition feature, which may process audio through the browser provider's services. Spoken replies use browser speech synthesis. Permissions can be denied or revoked in your browser or device settings.</p>
  </> },
  { id: "choices", title: "Your choices and deletion", content: <>
    <p>You can delete conversations from the history sidebar and review or delete saved memories on the <Link to="/memory">Memory page</Link>. Removing local conversation history does not retract content already sent to an AI provider. You can also avoid voice features and choose not to submit attachments.</p>
    <p>There is not currently a self-service account-deletion option. A verified contact and a working process for account deletion, access and correction requests must be supplied by the owner before store submission. Do not send requests to an unverified address.</p>
  </> },
  { id: "security", title: "Security and international processing", content: <p>The application requires sign-in for AI requests and restricts account database access. No internet service can promise complete security. Providers may process information outside your country; the owner must confirm any legally required transfer arrangements and privacy rights for the markets served.</p> },
  { id: "children", title: "Children's privacy", content: <p>A children's service and age-verification process have not been established. The owner must confirm the intended audience and any parental-consent requirements before distribution. Do not submit a child's personal information without appropriate authority.</p> },
  { id: "contact", title: "Contact and updates", content: <>
    <p>Privacy contact: DRS Company Limited — daudikalunde29@gmail.com or +255 665 926 575. A legally required business address and any other mandatory disclosures must still be confirmed through legal review before store submission.</p>
    <p>Changes will be reflected in this policy's update date. See also the <Link to="/terms">Terms of Service</Link>.</p>
  </> },
];

function PrivacyPage() {
  return <LegalLayout title="Privacy Policy" introduction="Your conversations can contain personal information. Here is what Rafiki processes, where information is stored, and the choices available to you." sections={sections} />;
}