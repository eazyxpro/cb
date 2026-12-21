import { createFileRoute } from "@tanstack/react-router";
import { CBAdminPage } from "@/components/cb/CBMemberPages";

export const Route = createFileRoute("/admin")({
  component: CBAdminPage,
});
