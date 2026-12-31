// A person's initials on a colour picked from their name, so the same
// person always looks the same. Decorative: the name is said beside it.
import { avatarColour, initials } from "./logic.ts";
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span className="st-avatar" style={{ inlineSize: size, blockSize: size, fontSize: Math.round(size * 0.4), background: avatarColour(name) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
