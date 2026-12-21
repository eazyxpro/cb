import { useAuth } from "@clerk/tanstack-react-start";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { CBPublicEntry } from "@/components/cb";

export const Route = createFileRoute("/")({
  component: CBPublicRoute,
});

function CBPublicRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoaded && isSignedIn) void navigate({ to: "/home", replace: true });
  }, [isLoaded, isSignedIn, navigate]);

  return (
    <CBPublicEntry
      onSignIn={() => void navigate({ to: "/sign-in" })}
      onCreateAccount={() => void navigate({ to: "/sign-up" })}
    />
  );
}
