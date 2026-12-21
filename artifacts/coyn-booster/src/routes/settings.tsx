import { createFileRoute } from "@tanstack/react-router";
import { CBMemberPage } from "@/components/cb/CBMemberPages";

export const Route = createFileRoute("/settings")({
  component: () => <CBMemberPage screen="settings" />,
});
