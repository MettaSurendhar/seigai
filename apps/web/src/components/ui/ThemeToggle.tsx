import { useTheme } from "../../lib/theme";
import { Icon } from "./Icon";
import { track } from "../../lib/analytics";

export function ThemeToggle({ className = "btn btn-ghost btn-icon" }: { className?: string }) {
  const { mode, toggle } = useTheme();
  const next = mode === "dark" ? "light" : "dark";
  return (
    <button type="button" className={className} onClick={() => { track("theme_toggle", { to: next }); toggle(); }} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      <Icon name={mode === "dark" ? "moon" : "sun"} />
    </button>
  );
}
