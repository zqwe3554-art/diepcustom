import type Client from "../Client";
import EntityManager from "../Native/Manager";
import FFAArena from "../Gamemodes/FFA";
import BotManager from "../Entity/BotManager";
import TankBody from "../Entity/Tank/TankBody";
import { CameraEntity } from "../Native/Camera";
import { Entity } from "../Native/Entity";
import ObjectEntity from "../Entity/Object";
import { Inputs } from "../Entity/Inputs";
import { InputFlags, Tank, Stat, StatCount, ColorsHexCode } from "../Const/Enums";
import { getTankById } from "../Const/TankDefinitions";
import { applyMovementInput } from "../Entity/InputController";
import type ArenaEntity from "../Native/Arena";
import type { GameBroadcaster, GameContext } from "./GameContext";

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
    public readonly offline = true;
    public readonly playerCamera: CameraEntity;
    public player: TankBody | null = null;
    public kills = 0;
    public deaths = 0;
    public readonly playerInputs = new Inputs();
    private respawnAtTick = 0;
    private deathInfo: { killedBy: string; score: number; level: number; respawnAtTick: number } | null = null;

    public constructor() {
        this.entities = new EntityManager(this);
        this.arena = new FFAArena(this);
        this.playerCamera = new CameraEntity(this);
        this.playerCamera.cameraData.values.respawnLevel = 1;
        this.playerCamera.cameraData.values.level = 1;
        this.playerCamera.cameraData.values.score = 1;
        this.playerCamera.cameraData.values.FOV = 0.35;
        this.playerCamera.relationsData.values.team = this.playerCamera;

        // Arena spawn selection queries the spatial hash grid. The normal
        // server performs this work during a simulation tick, so open a
        // bootstrap tick while the initial bots and player are created.
        this.entities.preTick(this.tick);
        try {
            this.bots = new BotManager(this);
            this.spawnPlayer();
        } finally {
            this.entities.postTick(this.tick);
        }
    }

    /** Records player eliminations without coupling the simulation to its UI. */
    public recordKill(killer: object, victim: object): void {
        if (killer === this.player) this.kills += 1;
        this.bots.recordKill(killer, victim);
    }

    /** No-op packet sink: offline play has no connected WebSocket clients. */
    public broadcastMessage(_text: string, _color = 0x000000, _time = 5000, _id = ""): void { }

    public broadcast(): GameBroadcaster {
        const sink: GameBroadcaster = {
            u8: () => sink,
            stringNT: () => sink,
            u32: () => sink,
            float: () => sink,
            send: () => {}
        };
        return sink;
    }

    public spawnPlayer(): TankBody {
        const tank = new TankBody(this, this.playerCamera, this.playerInputs);
        this.player = tank;
        this.deathInfo = null;
        this.playerCamera.cameraData.values.player = tank;
        this.playerCamera.relationsData.values.owner = tank;
        this.playerCamera.relationsData.values.parent = tank;
        this.playerInputs.deleted = false;
        tank.setTank(Tank.Basic);
        tank.nameData.values.name = "Player";
        const position = this.arena.findPlayerSpawnLocation();
        tank.positionData.values.x = position.x;
        tank.positionData.values.y = position.y;
        return tank;
    }

    public setInput(flag: number, pressed: boolean): void {
        if (pressed) this.playerInputs.flags |= flag;
        else this.playerInputs.flags &= ~flag;
    }

    public setAim(x: number, y: number): void {
        this.playerInputs.mouse.set({ x, y });
    }

    public setMovement(x: number, y: number): void {
        const directions = InputFlags.up | InputFlags.down | InputFlags.left | InputFlags.right;
        this.playerInputs.flags &= ~directions;
        if (y < -0.25) this.playerInputs.flags |= InputFlags.up;
        if (y > 0.25) this.playerInputs.flags |= InputFlags.down;
        if (x < -0.25) this.playerInputs.flags |= InputFlags.left;
        if (x > 0.25) this.playerInputs.flags |= InputFlags.right;
    }

    public setFire(pressed: boolean): void {
        this.setInput(InputFlags.leftclick, pressed);
    }

    public setRepel(pressed: boolean): void {
        this.setInput(InputFlags.rightclick, pressed);
    }
    public upgradeStat(statId: number): boolean {
        if (!this.player || !Number.isInteger(statId) || statId < 0 || statId >= StatCount) return false;
        const camera = this.playerCamera.cameraData;
        if (camera.values.statsAvailable <= 0 || camera.statLevels[statId as Stat] >= camera.statLimits[statId as Stat]) return false;
        this.playerCamera.addStat(statId as Stat, 1);
        camera.statsAvailable -= 1;
        return true;
    }

    public upgradeTank(tankId: number): boolean {
        if (!this.player) return false;
        const current = getTankById(this.player.currentTank);
        const candidate = getTankById(tankId);
        if (!current || !candidate || candidate.flags.devOnly) return false;
        if (!current.upgrades.includes(tankId as Tank) || candidate.levelRequirement > this.playerCamera.cameraData.values.level) return false;
        this.player.setTank(tankId as Tank);
        return true;
    }
    public getSnapshot() {
        const objects = this.entities.inner.filter((entity): entity is ObjectEntity => ObjectEntity.isObject(entity) && Entity.exists(entity));
        return {
            tick: this.tick,
            death: this.deathInfo,
            sessionStats: { kills: this.kills, deaths: this.deaths },
            arena: { width: this.arena.width, height: this.arena.height, left: this.arena.arenaData.values.leftX, right: this.arena.arenaData.values.rightX, top: this.arena.arenaData.values.topY, bottom: this.arena.arenaData.values.bottomY },
            player: this.player ? { x: this.player.positionData.values.x, y: this.player.positionData.values.y, health: this.player.healthData.values.health, maxHealth: this.player.healthData.values.maxHealth, level: this.playerCamera.cameraData.values.level, score: this.playerCamera.cameraData.values.score, statsAvailable: this.playerCamera.cameraData.values.statsAvailable, levelProgress: this.playerCamera.cameraData.values.levelbarProgress, levelProgressMax: this.playerCamera.cameraData.values.levelbarMax, statLevels: Array.from({ length: StatCount }, (_, i) => this.playerCamera.cameraData.statLevels[i as Stat]), statLimits: Array.from({ length: StatCount }, (_, i) => this.playerCamera.cameraData.statLimits[i as Stat]), tankId: this.player.currentTank, tankName: this.player.definition.name, upgrades: this.player.definition.upgrades.map(id => { const definition = getTankById(id); return definition && !definition.flags.devOnly && definition.levelRequirement <= this.playerCamera.cameraData.values.level ? { id, name: definition.name, level: definition.levelRequirement } : null; }).filter(Boolean) } : null,
            leaderboard: [
                {
                    name: "Player",
                    score: this.playerCamera.cameraData.values.score,
                    level: this.playerCamera.cameraData.values.level,
                    isPlayer: true,
                    kills: this.kills,
                    deaths: this.deaths
                },
                ...this.bots.bots.map(bot => ({
                    name: bot.owner.nameData.values.name || "Bot",
                    score: bot.owner.cameraEntity.cameraData.values.score,
                    level: bot.owner.cameraEntity.cameraData.values.level,
                    isPlayer: false,
                    kills: bot.stats.kills,
                    deaths: bot.stats.deaths
                }))
            ].sort((a, b) => b.score - a.score),
            entities: objects.map(entity => {
                const worldPosition = entity.getWorldPosition();
                return {
                id: entity.id, x: worldPosition.x, y: worldPosition.y,
                size: entity.physicsData.values.size, width: entity.physicsData.values.width,
                sides: entity.physicsData.values.sides, angle: worldPosition.angle,
                color: "#" + (ColorsHexCode[entity.styleData.values.color] ?? 0x999999).toString(16).padStart(6, "0"),
                alpha: entity.styleData.values.opacity, isTank: TankBody.isTank(entity), isPlayer: entity === this.player,
                health: entity.healthData?.values.health ?? null, maxHealth: entity.healthData?.values.maxHealth ?? null,
                name: entity.nameData?.values.name ?? "",
                barrels: TankBody.isTank(entity) ? entity.barrels.map(barrel => { const position = barrel.getWorldPosition(); return { x: position.x, y: position.y, angle: position.angle, length: barrel.physicsData.values.size, width: barrel.physicsData.values.width }; }) : []
            }; })
        };
    }

    /** Advances one deterministic simulation tick. */
    public step(): void {
        if (!this.running) return;

        this.tick += 1;
        if (this.player && !Entity.exists(this.player)) {
            this.deaths += 1;
            this.respawnAtTick = this.tick + 75;
            this.deathInfo = {
                killedBy: this.playerCamera.cameraData.values.killedBy || "",
                score: this.playerCamera.cameraData.values.score,
                level: this.playerCamera.cameraData.values.level,
                respawnAtTick: this.respawnAtTick
            };
            this.player = null;
        }
        if (!this.player && this.tick >= this.respawnAtTick) this.spawnPlayer();
        applyMovementInput(this.playerInputs);
        this.entities.preTick(this.tick);
        this.bots.tick(this.tick);
        this.entities.tick(this.tick);
        this.entities.postTick(this.tick);
    }

    /** Respawns immediately from the death screen without resetting progression. */
    public respawnNow(): void {
        if (this.player) return;
        this.respawnAtTick = this.tick;
        this.spawnPlayer();
    }

    /** Stops advancing the offline simulation. */
    public end(): void {
        this.running = false;
    }
}
