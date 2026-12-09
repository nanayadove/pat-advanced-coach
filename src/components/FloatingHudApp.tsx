import React, { useCallback, useEffect, useRef, useState } from "react";
import type { PetCommand, PetStateSnapshot } from "../types";
import { PatPetWidget } from "./PatPetWidget";

const FALLBACK_PET_STATE: PetStateSnapshot = {
  problem: null,
  inProblemPage: false,
  phase: "idle",
  running: false,
  readingSec: 0,
  analysisSec: 0,
  codingSec: 0,
  readingBudgetSec: 300,
  analysisBudgetSec: 480,
  codingBudgetSec: 1320,
  promptOpen: false,
  celebrationMsg: null,
  hudPoppedOut: true,
};

export const FloatingHudApp: React.FC = () => {
  const [petState, setPetState] = useState<PetStateSnapshot>(FALLBACK_PET_STATE);
  const ignoringRef = useRef<boolean>(true);

  const setIgnore = useCallback((ignore: boolean) => {
    if (ignoringRef.current === ignore) return;
    ignoringRef.current = ignore;
    window.patCoach.setHudIgnoreMouse(ignore);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add("hud-transparent");
    window.patCoach.setHudIgnoreMouse(true);

    // Fetch latest state from main process
    window.patCoach.getPetState().then((st) => {
      if (st) setPetState({ ...st, hudPoppedOut: true });
    });

    const unsub = window.patCoach.onPetStateChanged((next) => {
      if (next) setPetState({ ...next, hudPoppedOut: true });
    });

    // Bulletproof transparent hit-testing via forwarded mousemove events
    const onMove = (e: MouseEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const isInteractive = Boolean(el && el.closest(".pointer-events-auto"));
      setIgnore(!isInteractive);
    };
    window.addEventListener("mousemove", onMove, { passive: true });

    return () => {
      unsub();
      window.removeEventListener("mousemove", onMove);
      document.documentElement.classList.remove("hud-transparent");
    };
  }, [setIgnore]);

  const handleCommand = useCallback((cmd: PetCommand) => {
    window.patCoach.sendPetCommand(cmd);
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden bg-transparent pointer-events-none">
      <PatPetWidget
        mode="os-hud"
        petState={petState}
        onCommand={handleCommand}
        onInteractiveEnter={() => setIgnore(false)}
        onInteractiveLeave={() => setIgnore(true)}
      />
    </div>
  );
};
