"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export type InstallState = {
  /** already running as an installed app */
  installed: boolean;
  /** the browser can show its own install prompt */
  canPrompt: boolean;
  /** iPhone/iPad Safari: needs the manual Share > Add to Home Screen steps */
  ios: boolean;
  install: () => Promise<void>;
};

const Ctx = createContext<InstallState>({ installed: false, canPrompt: false, ios: false, install: async () => {} });

export const useInstall = () => useContext(Ctx);

export function InstallProvider({ children }: { children: React.ReactNode }) {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    if (outcome === "accepted") setInstalled(true);
    setEvt(null);
  }, [evt]);

  return <Ctx.Provider value={{ installed, canPrompt: !!evt, ios, install }}>{children}</Ctx.Provider>;
}
