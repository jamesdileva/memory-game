import { useEffect, useState } from "react";
import { ensureInitialized, getSettings } from "./db/repository";

function App() {
  const [status, setStatus] = useState("initializing database…");

  useEffect(() => {
    ensureInitialized()
      .then(async () => {
        const settings = await getSettings();
        setStatus(`database ready — input style: ${settings.preferredInputStyle}`);
      })
      .catch((err: unknown) => setStatus(`database error: ${String(err)}`));
  }, []);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "system-ui, sans-serif",
        background: "#0b1020",
        color: "#e6e9f2",
      }}
    >
      <h1>{status}</h1>
    </main>
  );
}

export default App;