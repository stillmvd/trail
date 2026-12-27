import { useEffect } from "react";
import { useToast } from "./ui/Toast";
import { maybeAutoBackup } from "@/lib/backup";
import { windowFocused, winToast } from "@/lib/notifications";

const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const FAILED = "Автобэкап не удался";

export function AutoBackup() {
  const { show } = useToast();

  useEffect(() => {
    let reported = "";
    const check = async () => {
      try {
        await maybeAutoBackup();
        reported = "";
      } catch (e) {
        const reason = String(e);
        if (reason === reported) return;
        reported = reason;
        if (await windowFocused()) show(`${FAILED}: ${reason}`, "error");
        else await winToast("backup", 0, FAILED, reason);
      }
    };
    check();
    const timer = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [show]);

  return null;
}
