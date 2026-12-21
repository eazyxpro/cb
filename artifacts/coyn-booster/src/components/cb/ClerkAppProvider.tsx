import { ClerkProvider } from "@clerk/tanstack-react-start";
import { useEffect, useState, type ReactNode } from "react";

const appearance = {
  variables: {
    colorPrimary: "#22c55e",
    colorPrimaryForeground: "#04130a",
    colorBackground: "#0d0d0d",
    colorForeground: "#ffffff",
    colorMutedForeground: "#a1a1aa",
    colorNeutral: "#ffffff",
    colorText: "#ffffff",
    colorTextSecondary: "#a1a1aa",
    colorInput: "#050505",
    colorInputForeground: "#ffffff",
    colorInputBackground: "#050505",
    colorInputText: "#ffffff",
    colorBorder: "rgba(255, 255, 255, 0.14)",
    borderRadius: "0.75rem",
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
  },
  elements: {
    card: "border border-white/15 shadow-2xl bg-[#0d0d0d]",
    headerTitle: "font-semibold tracking-tight text-white",
    headerSubtitle: "text-zinc-400",
    socialButtonsBlockButton:
      "border border-white/15 bg-[#050505] text-white hover:bg-white/10",
    socialButtonsBlockButtonText: "text-white font-medium",
    dividerLine: "bg-white/10",
    dividerText: "text-zinc-500",
    formFieldLabel: "text-zinc-300",
    formFieldInput:
      "bg-[#050505] border border-white/15 text-white placeholder:text-zinc-500",
    formButtonPrimary: "bg-[#22c55e] text-[#04130a] font-bold hover:bg-[#4ade80]",
    footerActionText: "text-zinc-400",
    footerActionLink: "font-semibold text-emerald-400 hover:text-emerald-300",
  },
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: "/",
    logoImageUrl: "https://localhost/coyn-booster-mark.svg",
  },
};

export function ClerkAppProvider({ children }: { children: ReactNode }) {
  const [origin, setOrigin] = useState("https://localhost");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const baseUrl = new URL(import.meta.env.BASE_URL, origin);
  const logoImageUrl = new URL("coyn-booster-mark.svg", baseUrl).toString();

  return (
    <ClerkProvider
      publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
      proxyUrl={import.meta.env.VITE_CLERK_PROXY_URL}
      signInUrl={`${import.meta.env.BASE_URL}sign-in`}
      signUpUrl={`${import.meta.env.BASE_URL}sign-up`}
      appearance={{
        ...appearance,
        options: { ...appearance.options, logoImageUrl },
      }}
    >
      {children}
    </ClerkProvider>
  );
}
