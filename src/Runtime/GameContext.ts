import type Client from "../Client";
import type EntityManager from "../Native/Manager";
import type ArenaEntity from "../Native/Arena";

/**
 * Runtime contract shared by simulation entities and the server host.
 * Call sites import this as a type so browser runtimes do not bundle
 * the Node.js GameServer implementation.
 */
export interface GameBroadcaster {
    u8(value: number): GameBroadcaster;
    stringNT(value: string): GameBroadcaster;
    u32(value: number): GameBroadcaster;
    float(value: number): GameBroadcaster;
    send(): void;
}

export interface GameContext {
    tick: number;
    offline?: boolean;
    arena: ArenaEntity;
    entities: EntityManager;
    playersOnMap: boolean;
    enableAchievements: boolean;
    clients: Set<Client>;
    clientsAwaitingSpawn: Map<Client, string>;
    gamemode: string;
    broadcast(): GameBroadcaster;
    broadcastMessage(text: string, color?: number, time?: number, id?: string): void;
    recordKill?(killer: object, victim: object): void;
    end(): void;
}
