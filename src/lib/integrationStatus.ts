import { useEffect, useState } from "react";

const KEY = "sc_telegram_configured";
const EVENT = "segundo-cerebro:telegram-status";

/** Guarda o último status conhecido do bot para decidir se Integrações aparece no menu. */
export function rememberTelegramStatus(configured: boolean) {
  try { localStorage.setItem(KEY, configured ? "1" : "0"); } catch { /* armazenamento indisponível */ }
  window.dispatchEvent(new Event(EVENT));
}

export function useTelegramActive() {
  const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
  const [active, setActive] = useState(read);
  useEffect(() => {
    const update = () => setActive(read());
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update);
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener("storage", update); };
  }, []);
  return active;
}
