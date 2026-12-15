import { useEffect, useState } from "react";
import { parseResetTarget, resetDelay, resetTargetText } from "../../../shared/password-reset";

// Keep deadlines per normalized destination while this form is open.
export function useResetCooldown(input: string) {
  const [deadlines, setDeadlines] = useState(() => new Map<string, number>());
  const [revision, tick] = useState(0);
  const target = parseResetTarget(input);
  const key = target ? resetTargetText(target) : "";
  const deadline = deadlines.get(key) ?? 0;
  const cooldown = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => tick(n => n + 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown, key, deadline, revision]);
  function startCooldown(seconds?: number) {
    const until = Date.now() + resetDelay(seconds) * 1000;
    setDeadlines(previous => new Map(previous).set(key, until));
  }
  return { cooldown, startCooldown };
}
