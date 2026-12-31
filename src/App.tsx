import { useEffect, useState } from "react";
import wordBankJson from "./assets/wordBank.json";
import type { AppSettings, WordBank } from "./types/game";
import { ensureInitialized, getSettings } from "./db/repository";
import { ModeSelector, type GameConfig } from "./components/ModeSelector";
import { GameScreen } from "./components/GameScreen";
import { RealLifeDrill } from "./components/RealLifeDrill";
import { StatsDashboard } from "./components/StatsDashboard";

const wordBank = wordBankJson as unknown as WordBank;

type Screen = "boot" | "menu" | "game" | "stats";

function App() {
  const [screen, setScreen] = useState<Screen>("boot");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [config, setConfig] = useState<GameConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    ensureInitialized()
      .then(async () => {
        const loaded = await getSettings();
        if (cancelled) return;
        setSettings(loaded);
        setScreen("menu");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (screen === "game" && config && settings && config.mode === "warmup") {
    return (
      <RealLifeDrill
        settings={settings}
        inputStyle={config.inputStyle}
        onExit={() => setScreen("menu")}
      />
    );
  }

  if (screen === "game" && config && settings) {
    return (
      <GameScreen
        mode={config.mode}
        wordCount={config.wordCount}
        inputStyle={config.inputStyle}
        settings={settings}
        bank={wordBank}
        onExit={() => setScreen("menu")}
      />
    );
  }

  if (screen === "stats" && settings) {
    return <StatsDashboard onBack={() => setScreen("menu")} />;
  }

  if (screen === "menu" && settings) {
    return (
      <ModeSelector
        settings={settings}
        onStart={(next) => {
          setConfig(next);
          setScreen("game");
        }}
        onShowStats={() => setScreen("stats")}
      />
    );
  }

  return (
    <main
      data-testid="app-boot"
      className="flex min-h-screen items-center justify-center p-8"
    >
      {error ? (
        <div className="text-center">
          <p className="text-xl font-semibold text-arcade-bad">
            Database error
          </p>
          <p data-testid="app-error" className="mt-2 text-arcade-muted">
            {error}
          </p>
        </div>
      ) : (
        <p className="animate-pulse text-xl text-arcade-muted">
          Initializing database…
        </p>
      )}
    </main>
  );
}

export default App;