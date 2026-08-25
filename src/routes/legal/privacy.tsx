import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/LegalLayout";

export const Route = createFileRoute("/legal/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy — Eazy X Capital" }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy" updated="19 July 2026">
      <p>
        This Privacy Policy explains what information Eazy X Capital ("we," "us") collects, why, and how
        it's handled. By using the Service you agree to this Policy.
      </p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li>
          <strong>Account information:</strong> email address, and if you sign in with Google, your
          name and profile photo as provided by Google.
        </li>
        <li>
          <strong>Chart images you upload:</strong> processed to generate your AI analysis. Analysis
          results and image data are stored in your scan history under your account.
        </li>
        <li>
          <strong>Usage data:</strong> scan counts, timestamps, and plan/subscription status, used
          to enforce trial and plan limits and to operate the Service.
        </li>
        <li>
          <strong>Device signals:</strong> a browser-generated device fingerprint and IP address,
          used only to detect free-trial abuse (e.g. one person creating many accounts). This is
          never used to identify you personally beyond that purpose.
        </li>
        <li>
          <strong>Payment information:</strong> processed directly by Paystack. We store the payment
          status, amount, and a transaction reference — never your card details.
        </li>
        <li>
          <strong>Testimonials you submit:</strong> your display name (optional), comment, and any
          screenshots you choose to attach.
        </li>
      </ul>

      <h2>2. How We Use Information</h2>
      <ul>
        <li>To provide the chart-scanning Service and generate your AI analysis.</li>
        <li>To enforce free-trial and subscription plan limits.</li>
        <li>To detect and reduce free-trial abuse.</li>
        <li>To process payments and manage your subscription.</li>
        <li>
          To send you Service-related notifications via email or optional notification channels when
          you opt in.
        </li>
        <li>To improve the Service and investigate misuse or security issues.</li>
      </ul>

      <h2>3. Third-Party Services</h2>
      <p>We rely on the following processors to operate the Service:</p>
      <ul>
        <li>
          <strong>Supabase</strong> — database, authentication, and storage.
        </li>
        <li>
          <strong>Google</strong> — AI chart analysis (Gemini) and, if you choose, Google Sign-In.
        </li>
        <li>
          <strong>Paystack</strong> — payment processing.
        </li>
        <li>
          <strong>Notification providers</strong> — optional notifications and public
          testimonial/signal posts you or an admin choose to publish.
        </li>
      </ul>
      <p>
        Each of these processors has its own privacy practices governing data they process on our
        behalf.
      </p>

      <h2>4. Data Retention</h2>
      <p>
        We keep your account and scan history for as long as your account is active. If you never
        convert from a free trial to a paid plan, your account and associated scan data may be
        automatically removed approximately 30 days after your trial ends. Paying customers' data is
        retained for as long as the account remains active.
      </p>

      <h2>5. Your Choices</h2>
      <p>
        You can request deletion of your account and associated data at any time. Contact us through
        eazyxpro@support.com to make this request.
      </p>

      <h2>6. Security</h2>
      <p>
        We use industry-standard measures (encrypted connections, row-level database security,
        server-side enforcement of access rules) to protect your data. No system is perfectly
        secure, and we can't guarantee absolute security.
      </p>

      <h2>7. Children</h2>
      <p>
        The Service is not directed at anyone under 18. We do not knowingly collect data from
        minors.
      </p>

      <h2>8. Changes to This Policy</h2>
      <p>
        We may update this Policy from time to time. Material changes will be reflected by updating
        the date above.
      </p>
    </LegalLayout>
  );
}
