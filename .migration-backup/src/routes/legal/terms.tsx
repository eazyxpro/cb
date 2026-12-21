import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/LegalLayout";

export const Route = createFileRoute("/legal/terms")({
  head: () => ({ meta: [{ title: "Terms of Service — Coyn Booster" }] }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalLayout title="Terms of Service" updated="19 July 2026">
      <p>
        These Terms of Service ("Terms") govern your access to and use of Coyn Booster (the "Service"),
        operated by Coyn Booster ("Coyn Booster," "we," "us," or "our"). By creating an account or using the
        Service, you agree to these Terms. If you do not agree, do not use the Service.
      </p>

      <h2>1. The Service</h2>
      <p>
        Coyn Booster's optional chart-scanning tools analyze chart images you upload and return an AI-generated, educational
        assessment based on proprietary strategy documents maintained by Coyn Booster. The current dashboard preview is not connected to MT5 and does not execute trades. The Service is a
        decision-support and learning tool. It is not a licensed financial advisory service, and it
        does not execute trades or manage funds on your behalf.
      </p>

      <h2>2. Accounts and Eligibility</h2>
      <p>
        You must register an account (email/password or Google Sign-In) to use the Service. You must
        be at least 18 years old, or the age of majority in your jurisdiction, whichever is greater.
        You are responsible for maintaining the confidentiality of your login credentials and for
        all activity under your account.
      </p>

      <h2>3. Free Trial and Subscriptions</h2>
      <p>
        New accounts may receive a free trial with limited daily and/or total scans, at a duration
        and limit we set and may change at any time, including reducing or disabling the free trial
        entirely. Paid plans (currently Pro and Elite) are billed on a recurring monthly basis
        through our payment processor, Paystack. Prices are shown in USD for reference; you are
        charged in the currency your Paystack transaction is processed in. Subscriptions renew
        automatically until cancelled. We do not store your card details — Paystack processes and
        stores payment information under its own security standards.
      </p>

      <h2>4. Acceptable Use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>
          Attempt to access, scrape, or reverse-engineer the strategy knowledge base underlying the
          Service.
        </li>
        <li>Share, resell, or sublicense your account access to third parties.</li>
        <li>
          Use automated tools to abuse the free trial, create multiple accounts to circumvent trial
          limits, or otherwise interfere with fair use of the Service.
        </li>
        <li>
          Upload content you do not have the right to upload, or content that is unlawful, abusive,
          or infringing.
        </li>
        <li>
          Use the Service in a way that violates any applicable law or regulation, including
          securities and financial services regulations in your jurisdiction.
        </li>
      </ul>

      <h2>5. Refund Policy</h2>
      <p>
        Purchased scan credits or tokens that have been used are not refundable. Where purchased
        scan credits or tokens have not been used, a refund may be considered in accordance with
        Coyn Booster's applicable business rules. You must explicitly accept this policy before Paystack
        checkout begins. This policy does not limit any non-excludable rights available under
        applicable law.
      </p>

      <h2>6. Intellectual Property</h2>
      <p>
        The Service, including its AI prompts, strategy knowledge base, branding, and underlying
        software, is the property of Coyn Booster and its licensors. Nothing in these Terms grants you
        ownership of any part of the Service. Analysis results generated for your own uploaded
        charts are yours to use personally; the strategy logic and prompts that produced them remain
        Coyn Booster's proprietary property.
      </p>

      <h2>7. No Financial Advice</h2>
      <p>
        See our <a href="/legal/disclaimer">Risk &amp; AI Disclaimer</a> for the full statement. In
        short: nothing produced by the Service is financial, investment, or trading advice. You are
        solely responsible for your own trading decisions.
      </p>

      <h2>8. Termination</h2>
      <p>
        We may suspend or terminate your account if we reasonably believe you have violated these
        Terms, engaged in trial abuse, or misused the Service. You may cancel your subscription at
        any time; cancellation takes effect at the end of your current billing period. We may
        discontinue the Service, or any part of it, at any time.
      </p>

      <h2>9. Disclaimers and Limitation of Liability</h2>
      <p>
        The Service is provided "as is" and "as available," without warranties of any kind, express
        or implied. To the maximum extent permitted by law, Coyn Booster shall not be liable for any
        indirect, incidental, special, consequential, or punitive damages, including trading losses,
        arising from your use of the Service.
      </p>

      <h2>10. Changes to These Terms</h2>
      <p>
        We may update these Terms from time to time. Continued use of the Service after changes take
        effect constitutes acceptance of the revised Terms.
      </p>

      <h2>11. Contact</h2>
      <p>Questions about these Terms can be sent to eazyxpro@support.com.</p>
    </LegalLayout>
  );
}
