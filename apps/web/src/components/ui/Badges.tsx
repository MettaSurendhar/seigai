import { useEffect, useState } from "react";
import { getMe } from "../../lib/api";
import { useMockMode } from "../../lib/useHealth";

/** "Admin" when signed in with the admin passcode, and "Mock mode" while testing. */
export function SessionBadges() {
  const mock = useMockMode();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    getMe().then((me) => setAdmin(me.role === "admin"), () => undefined);
  }, []);
  return (
    <>
      {mock && <span className="badge max-md:hidden" title="Recognition and speech are simulated. No Sign-Speak minutes are used.">Mock mode</span>}
      {admin && <span className="badge" title="Signed in with the admin passcode. It can use the reserved demo minutes.">Admin</span>}
    </>
  );
}
