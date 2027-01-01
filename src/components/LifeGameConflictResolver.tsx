import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { accountStorageKey } from "@/lib/accountStorage";
import { lifeGameBackupKey, moduleBaseKey, moduleCheckpointKey, moduleDigest } from "@/lib/personalModuleSync";
import { isLifeGameCopy } from "@/lib/lifeGameReconcile";
import { journeyDateLabel } from "@/lib/lifeGameDates";
import type { Json } from "@/integrations/supabase/types";

const key = "neuro-recovery-v1";
type Copies = { localRaw: string; cloud: Json; revision: string };

function describe(copy: unknown): string {
  if (!isLifeGameCopy(copy)) return "não foi possível ler os detalhes";
  const start = copy.startDate === null ? "sem jornada em andamento" : `início em ${journeyDateLabel(copy.startDate)}${copy.startTime ? ` às ${copy.startTime}` : ""}`;
  return `${start}, recorde de ${copy.bestStreakDays} ${copy.bestStreakDays === 1 ? "dia" : "dias"}`;
}

/** For the copies that cannot be told apart automatically: show both and keep the one the user picks. */
export function LifeGameConflictResolver({ userId, onResolved }: { userId: string; onResolved: () => void }) {
  const [copies, setCopies] = useState<Copies | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const storageKey = accountStorageKey(userId, key);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível sincronizar o LifeGame."); }
    finally { setBusy(false); }
  };
  const open = () => run(async () => {
    const localRaw = localStorage.getItem(storageKey);
    const { data: row, error: readError } = await supabase.from("personal_module_data").select("data,revision").eq("user_id", userId).eq("module_key", key).maybeSingle();
    if (readError || !row || !localRaw) throw new Error("Não foi possível ler as duas versões. Elas permanecem intactas.");
    setCopies({ localRaw, cloud: row.data, revision: row.revision });
  });
  const keep = (choice: "local" | "cloud") => run(async () => {
    if (!copies) return;
    const { data: auth } = await supabase.auth.getUser();
    if (auth.user?.id !== userId) throw new Error("A conta mudou. Entre novamente e tente outra vez.");
    const unchanged = () => localStorage.getItem(storageKey) === copies.localRaw;
    if (!unchanged()) { setCopies(null); throw new Error("Os dados deste dispositivo mudaram. Abra as versões de novo."); }
    localStorage.setItem(lifeGameBackupKey(userId), JSON.stringify({ local: JSON.parse(copies.localRaw), cloud: copies.cloud, cloudRevision: copies.revision }));
    const chosen = choice === "local" ? JSON.parse(copies.localRaw) as Json : copies.cloud;
    // Saving the cloud copy again also confirms that it is still the version shown here.
    const { data, error: saveError } = await supabase.from("personal_module_data").update({ data: chosen, revision: crypto.randomUUID(), updated_at: new Date().toISOString() }).eq("user_id", userId).eq("module_key", key).eq("revision", copies.revision).select("revision").maybeSingle();
    if (saveError || !data) { setCopies(null); throw new Error("A versão da conta mudou ou não pôde ser salva. Abra as versões de novo; nada foi perdido."); }
    if (!unchanged()) { setCopies(null); throw new Error("Os dados deste dispositivo mudaram durante o salvamento. Abra as versões de novo; nada foi perdido."); }
    const raw = JSON.stringify(chosen);
    localStorage.setItem(storageKey, raw);
    localStorage.setItem(moduleCheckpointKey(userId, key), await moduleDigest(raw));
    localStorage.setItem(moduleBaseKey(userId, key), raw);
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
    onResolved();
  });
  const choice = "rounded bg-amber-950 px-3 py-2 text-white disabled:opacity-50";
  return <div className="mx-auto mt-2 max-w-xl">
    {!copies ? <button type="button" className="underline disabled:opacity-50" disabled={busy} onClick={() => void open()}>Escolher a versão do LifeGame</button>
      : <div className="space-y-3 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2"><p><strong>Neste dispositivo:</strong> {describe(JSON.parse(copies.localRaw))}</p><button type="button" className={choice} disabled={busy} onClick={() => void keep("local")}>Usar a deste dispositivo</button></div>
        <div className="flex flex-wrap items-center justify-between gap-2"><p><strong>Na sua conta:</strong> {describe(copies.cloud)}</p><button type="button" className={choice} disabled={busy} onClick={() => void keep("cloud")}>Usar a da conta</button></div>
        <p>A escolhida passa a valer em todos os dispositivos. <button type="button" className="underline" disabled={busy} onClick={() => setCopies(null)}>Cancelar</button></p>
      </div>}
    {error && <p role="alert" className="mt-2 font-semibold">{error}</p>}
  </div>;
}
