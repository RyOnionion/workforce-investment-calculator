import { createFileRoute } from "@tanstack/react-router";
import { Calculator } from "@/components/service-repair/calculator";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <Calculator />;
}
