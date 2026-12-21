import { SignUp } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sign-up/$")({
  component: CBSignUpSplatRoute,
});

function CBSignUpSplatRoute() {
  const baseUrl = import.meta.env.BASE_URL;
  return (
    <SignUp
      routing="path"
      path={`${baseUrl}sign-up`}
      signInUrl={`${baseUrl}sign-in`}
      fallbackRedirectUrl={`${baseUrl}home`}
    />
  );
}
