export const squirrelRewardReceivePath = "/game/reward/receive";
export const squirrelRewardStorageKey = "hg:squirrel-reward-receive";
export const squirrelRewardTokenPattern = /^[a-f0-9]{64}$/;

export const squirrelGameOrigin = "https://game.hmghadam.app";
export const squirrelAccountOrigin = "https://web.hmghadam.app";

export function squirrelPlayEndpoint(origin: string, action: "session" | "claim") {
  const base = origin === squirrelGameOrigin ? squirrelAccountOrigin : "";
  return base + "/game/reward/" + action;
}
