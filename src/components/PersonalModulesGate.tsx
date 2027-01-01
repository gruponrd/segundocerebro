import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { accountStorageKey } from "@/lib/accountStorage";
import { isPreviewMode } from "@/lib/previewMode";
import { resolveLifeGameCopies } from "@/lib/lifeGameReconcile";
import { decideModuleSync, lifeGameBackupKey, moduleBaseKey, moduleCheckpointKey, moduleDigest, SYNCED_MODULE_KEYS, type ModuleKey } from "@/lib/personalModuleSync";
import type { Json } from "@/integrations/supabase/types";
import { LifeGameConflictResolver } from "./LifeGameConflictResolver";
import { WorkspaceLoading } from "./WorkspaceLoading";

// Modules whose hooks reread their storage on a "storage" event, so a newer cloud copy can be applied while they are open.
const LIVE_RELOAD_KEYS: readonly ModuleKey[] = ["neuro-recovery-v1"];
const labels: Record<ModuleKey, string> = { fin_wishes_v1: "Desejos", fin_dreamboard: "Dream Board", "neuro-recovery-v1": "LifeGame", "routine-store-v1": "Rotina", "payment-session-income-map-v1": "Datas de pagamentos" };

export function PersonalModulesGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [ready, setReady] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<ModuleKey[]>([]);
  const [updates, setUpdates] = useState<ModuleKey[]>([]);
  const [offline, setOffline] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!userId || isPreviewMode) return;
    const id = userId;
    let active = true;
    let initialized = false;
    let running = false;
    const timeout = window.setTimeout(() => { if (active && !initialized) { active = false; setOffline(true); setReady(id); } }, 12000);
    const pending = new Set<ModuleKey>();
    const conflictKeys = new Set<ModuleKey>();
    const updateKeys = new Set<ModuleKey>();
    const saveCheckpoint = (key: ModuleKey, digest: string, raw: string) => {
      localStorage.setItem(moduleCheckpointKey(id, key), digest);
      if (key === "neuro-recovery-v1") localStorage.setItem(moduleBaseKey(id, key), raw);
    };
    /** Both sides changed: keep the current journey instead of asking on every browser. Returns false when only the user can tell. */
    const settleLifeGame = async (localRaw: string, row: { data: Json; revision: string }, remoteHash: string, checkpoint: string | null) => {
      const key = "neuro-recovery-v1" as const;
      const storageKey = accountStorageKey(id, key);
      const baseRaw = localStorage.getItem(moduleBaseKey(id, key));
      const base = baseRaw !== null && await moduleDigest(baseRaw) === checkpoint ? JSON.parse(baseRaw) as Json : null;
      const settled = resolveLifeGameCopies(JSON.parse(localRaw), row.data, base);
      if (settled === null) return false;
      const raw = JSON.stringify(settled);
      const digest = await moduleDigest(raw);
      if (!active) return true;
      if (localStorage.getItem(storageKey) !== localRaw) { pending.add(key); return true; }
      localStorage.setItem(lifeGameBackupKey(id), JSON.stringify({ local: JSON.parse(localRaw), cloud: row.data, cloudRevision: row.revision }));
      if (digest !== remoteHash) {
        const { data, error } = await supabase.from("personal_module_data").update({ data: settled, revision: crypto.randomUUID(), updated_at: new Date().toISOString() }).eq("user_id", id).eq("module_key", key).eq("revision", row.revision).select("revision").maybeSingle();
        if (error) throw error;
        if (!active) return true;
        if (!data || localStorage.getItem(storageKey) !== localRaw) { pending.add(key); return true; }
      }
      localStorage.setItem(storageKey, raw);
      saveCheckpoint(key, digest, raw);
      window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
      return true;
    };
    const reconcile = async (key: ModuleKey) => {
      const storageKey = accountStorageKey(id, key);
      const { data: row, error } = await supabase.from("personal_module_data").select("data,revision").eq("user_id", id).eq("module_key", key).maybeSingle();
      if (error) throw error;
      if (!active) return;
      const localRaw = localStorage.getItem(storageKey);
      const remoteRaw = row ? JSON.stringify(row.data) : null;
      const localHash = localRaw === null ? null : await moduleDigest(localRaw);
      const remoteHash = remoteRaw === null ? null : await moduleDigest(remoteRaw);
      if (!active) return;
      const checkpoint = localStorage.getItem(moduleCheckpointKey(id, key));
      const decision = decideModuleSync(localHash, remoteHash, checkpoint);
      if (decision === "conflict") {
        updateKeys.delete(key);
        if (key === "neuro-recovery-v1" && localRaw !== null && row && await settleLifeGame(localRaw, row, remoteHash!, checkpoint)) conflictKeys.delete(key);
        else conflictKeys.add(key);
        return;
      }
      if (decision === "equal") { if (localHash) saveCheckpoint(key, localHash, localRaw!); conflictKeys.delete(key); updateKeys.delete(key); return; }
      if (decision === "empty") { conflictKeys.delete(key); updateKeys.delete(key); return; }
      if (decision === "download") {
        // This device is unchanged since the last sync, so the cloud copy is simply newer.
        // Mounted modules hold their own state: only those that reread storage on a
        // "storage" event take it while open; the others ask for a reload, which hydrates
        // the newer copy before mounting.
        conflictKeys.delete(key);
        if (initialized && !LIVE_RELOAD_KEYS.includes(key)) { updateKeys.add(key); return; }
        if (localStorage.getItem(storageKey) !== localRaw) { pending.add(key); return; }
        localStorage.setItem(storageKey, remoteRaw!);
        saveCheckpoint(key, remoteHash!, remoteRaw!);
        updateKeys.delete(key);
        window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
        return;
      }
      if (localRaw === null) throw new Error("Cópia local indisponível");
      const revision = crypto.randomUUID();
      const payload = { data: JSON.parse(localRaw) as Json, revision, updated_at: new Date().toISOString() };
      const result = row
        ? await supabase.from("personal_module_data").update(payload).eq("user_id", id).eq("module_key", key).eq("revision", row.revision).select("revision").maybeSingle()
        : await supabase.from("personal_module_data").insert({ ...payload, user_id: id, module_key: key }).select("revision").maybeSingle();
      if (!active) return;
      if (result.error) {
        if (!row && result.error.code === "23505") { pending.add(key); return; }
        throw result.error;
      }
      if (!result.data) { pending.add(key); return; }
      saveCheckpoint(key, localHash!, localRaw);
      conflictKeys.delete(key);
      if (localStorage.getItem(storageKey) !== localRaw) pending.add(key);
    };
    const drain = async () => {
      if (running || !active) return;
      running = true;
      try {
        while (active && pending.size) {
          // Primeira leitura: os módulos são independentes (linhas e chaves locais distintas), então
          // são conferidos ao mesmo tempo. Depois da abertura, alterações seguem uma de cada vez.
          const keys = initialized ? [pending.values().next().value as ModuleKey] : [...pending];
          keys.forEach(key => pending.delete(key));
          const results = await Promise.allSettled(keys.map(reconcile));
          const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
          if (failure) throw failure.reason;
        }
        if (active) { setOffline(false); setConflicts([...conflictKeys]); setUpdates([...updateKeys]); }
      } catch { if (active) setOffline(true); }
      finally { running = false; if (active && !initialized) { initialized = true; window.clearTimeout(timeout); setReady(id); } }
    };
    const changed = (event: Event) => {
      const { userId, key } = (event as CustomEvent<{ userId: string; key: string }>).detail;
      if (userId === id && SYNCED_MODULE_KEYS.includes(key as ModuleKey)) { pending.add(key as ModuleKey); void drain(); }
    };
    const storage = (event: StorageEvent) => {
      const key = SYNCED_MODULE_KEYS.find(item => event.key === accountStorageKey(id, item));
      if (key) { pending.add(key); void drain(); }
    };
    const focus = () => { for (const key of SYNCED_MODULE_KEYS) pending.add(key); void drain(); };
    // A phone bringing the app back, or a tab switch, does not always fire "focus".
    const visible = () => { if (document.visibilityState === "visible") focus(); };
    setReady(null); setOffline(false); setConflicts([]); setUpdates([]);
    window.addEventListener("personal-module-changed", changed);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", visible);
    for (const key of SYNCED_MODULE_KEYS) pending.add(key);
    void drain();
    return () => { active = false; window.clearTimeout(timeout); window.removeEventListener("personal-module-changed", changed); window.removeEventListener("storage", storage); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", visible); };
  }, [userId, retry]);
  if (!user || loading || isPreviewMode) return children;
  if (ready !== user.id) return <WorkspaceLoading message="Carregando seus módulos pessoais…" />;
  const newer = !offline && conflicts.length === 0 && updates.length > 0;
  return <>{newer && <div role="status" className="bg-amber-100 px-4 py-3 text-center text-sm text-amber-950">{`Há uma versão mais nova de ${updates.map(key => labels[key]).join(", ")} salva em outro dispositivo. `}<button type="button" className="underline" onClick={() => window.location.reload()}>Recarregar para ver</button></div>}{(offline || conflicts.length > 0) && <div role="status" className="bg-amber-100 px-4 py-3 text-center text-sm text-amber-950">{offline ? "Módulos pessoais ainda não sincronizados. Os dados deste dispositivo continuam aqui. " : `Existem versões diferentes em ${conflicts.map(key => labels[key]).join(", ")}. Nenhuma foi substituída. Faça uma cópia em Mais e revise antes de trocar de dispositivo. `}<button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button>{!offline && conflicts.includes("neuro-recovery-v1") && <LifeGameConflictResolver userId={user.id} onResolved={() => setRetry(value => value + 1)} />}</div>}{children}</>;
}
