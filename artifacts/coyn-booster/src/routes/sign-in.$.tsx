import { SignIn } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sign-in/$")({
  component: CBSignInSplatRoute,
});

function CBSignInSplatRoute() {
  const baseUrl = import.meta.env.BASE_URL;
  return (
    <SignIn
      routing="path"
      path={`${baseUrl}sign-in`}
      signUpUrl={`${baseUrl}sign-up`}
      fallbackRedirectUrl={`${baseUrl}home`}
    />
  );
}
