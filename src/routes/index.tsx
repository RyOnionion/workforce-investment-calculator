import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        margin: 0,
        background: "#111",
        color: "#f4f4f4",
        fontFamily: "Georgia, serif",
      }}
    >
      <h1 style={{ margin: 0, fontSize: "clamp(2.5rem, 8vw, 5rem)", fontWeight: 500 }}>Sorry - I Died</h1>
    </main>
  );
}
