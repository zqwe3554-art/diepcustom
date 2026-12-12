import type Client from "../Client";
import EntityManager from "../Native/Manager";
import FFAArena from "../Gamemodes/FFA";
import BotManager from "../Entity/BotManager";
import type ArenaEntity from "../Native/Arena";
import type { GameContext } from "./GameContext";

/**
 * Minimal in-process host for running the existing simulation without
 * opening a WebSocket server. A browser loop can call step() once per frame.
 */
export default class OfflineGameRuntime implements GameContext {
    public tick = 0;
    public arena: ArenaEntity;
    public entities: EntityManager;
    public playersOnMap = true;
    public enableAchievements = false;
    public clients = new Set<Client>();
    public clientsAwaitingSpawn = new Map<Client, string>();
    public gamemode = "ffa";
    public readonly bots: BotManager;
    public running = true;

    public constructor() {
        this.entities = new EntityManager(this);
        this.arena = new FFAArena(this);
        this.bots = new BotManager(this);
    }

    /** Advances one deterministic simulation tick. */
    public step(): void {
        if (!this.running) return;

        this.tick += 1;
        this.entities.preTick(this.tick);
        this.bots.tick(this.tick);
        this.entities.tick(this.tick);
        this.entities.postTick(this.tick);
    }

    /** Stops advancing the offline simulation. */
    public end(): void {
        this.running = false;
    }
}
