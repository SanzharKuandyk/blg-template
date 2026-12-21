import type { HudSummary } from "../../shared/types.ts";
import type { LanternWorldSnapshot } from "../shared/types.ts";

export function extractHudSummary(snapshot: LanternWorldSnapshot): HudSummary {
  if (snapshot.kind === "projector") {
    return {
      primaryLabel: "Orbs",
      primaryValue: String(snapshot.orbTotal),
      secondaryLabel: "Drones",
      secondaryValue: String(snapshot.droneTotal),
    };
  }
  const self = snapshot.selfId ? snapshot.crafts.find((c) => c[0] === snapshot.selfId) : undefined;
  const score = self ? self[6] : 0;
  const pulseCd = self ? self[7] : 0;
  return {
    primaryLabel: "Score",
    primaryValue: String(score),
    secondaryLabel: "Pulse",
    secondaryValue: pulseCd > 0 ? `${pulseCd.toFixed(1)}s` : "READY",
    place: snapshot.topPlace || undefined,
    totalPlayers: snapshot.playerTotal,
  };
}
