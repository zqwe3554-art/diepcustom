import type Client from "../Client";
import type EntityManager from "../Native/Manager";
import type ArenaEntity from "../Native/Arena";

/**
 * Runtime contract shared by simulation entities and the server host.
 * Call sites import this as a type so browser runtimes do not bundle
 * the Node.js GameServer implementation.
 */
export interface GameContext {
    tick: number;
    arena: ArenaEntity;
    entities: EntityManager;
    playersOnMap: boolean;
    enableAchievements: boolean;
    clients: Set<Client>;
    clientsAwaitingSpawn: Map<Client, string>;
    gamemode: string;
    end(): void;
}
