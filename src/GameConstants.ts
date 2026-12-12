/*
 * Browser-safe constants used by the simulation.
 * Server-only environment configuration remains in config.ts.
 */

/** Milliseconds per simulation tick. */
export const mspt = 40;
/** Simulation ticks per second. */
export const tps = 1000 / mspt;
/** Arena countdown duration in ticks. */
export const countdownDuration = 10 * tps;
/** Chance for a shape to spawn as shiny. */
export const shinyChance = 1 / 1_000_000;
/** Chance for a player to spawn out of an allied factory. */
export const factorySpawnChance = 0.05;
/** Enable achievement event handling. */
export const enableAchievements = true;
/** Scoreboard update interval in ticks. */
export const scoreboardUpdateInterval = 1 * tps;
/** Interval between boss spawn attempts, in ticks. */
export const bossSpawningInterval = 45 * 60 * tps;
/** Maximum level available to player tanks. */
export const maxPlayerLevel = 45;

/** Access levels used by tank and arena gameplay rules. */
export const enum AccessLevel {
    FullAccess = 3,
    BetaAccess = 2,
    kReserved = 1,
    PublicAccess = 0,
    NoAccess = -1
}
