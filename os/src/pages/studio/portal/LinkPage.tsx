// /p/studio/link/<token>: the link from the team signs this device in
// (POST /enter sets the cookie), then the address becomes /p/studio, so
// the link doesn't stay in the address bar or the browser's history.
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../../lib/api.ts";
import { Loading } from "../../../components/ui.tsx";
import { portalPost } from "./api.ts";
import { SignedOut, type SignedOutWhy } from "./SignedOut.tsx";
export function LinkPage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const started = useRef(false);
  const [failed, setFailed] = useState<{ why: SignedOutWhy; message?: string } | null>(null);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        await portalPost("/enter", { token });
        qc.removeQueries({ queryKey: ["portal"] });
        navigate("/p/studio", { replace: true });
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 401) return setFailed({ why: "error", message: e instanceof Error ? e.message : undefined });
        setFailed({ why: /expired/i.test(e.message) ? "expired" : "stopped" });
      }
    })();
  }, [token, navigate, qc]);
  if (failed) return <SignedOut why={failed.why} message={failed.message} />;
  return (
    <div className="portal pt-bare">
      <main className="pt-bare__main">
        <Loading label="Opening your portal" />
      </main>
    </div>
  );
}
