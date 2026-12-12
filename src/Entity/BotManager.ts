/*
    DiepCustom - custom tank game server that shares diep.io's WebSocket protocol
    Copyright (C) 2022 ABCxFF (github.com/ABCxFF)

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU Affero General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.
*/

import type { GameContext } from "../Runtime/GameContext";
import { CameraEntity } from "../Native/Camera";
import { Entity } from "../Native/Entity";
import TankBody from "./Tank/TankBody";
import { Inputs } from "./Inputs";
import BotController from "./BotController";
import { Stat, Tank } from "../Const/Enums";
import { getTankById } from "../Const/TankDefinitions";
import { TeamEntity } from "./Misc/TeamEntity";
import { getRandomPosition } from "../MathUtils";

/** Owns player-like bot tanks for a game instance. */
export default class BotManager {
    public readonly game: GameContext;
    public readonly bots: BotController[] = [];
    public targetCount = 4;
    private nextBotId = 1;
    private readonly statsByName = new Map<string, { kills: number; deaths: number }>();
    private readonly progressionByName = new Map<string, { score: number; tankId: number; statLevels: number[] }>();

    public constructor(game: GameContext) {
        this.game = game;
        for (let i = 0; i < this.targetCount; ++i) this.spawnBot(this.nextBotId++);
    }

    private spawnBot(index: number): void {
        const camera = new CameraEntity(this.game);
        camera.cameraData.values.respawnLevel = 1;
        camera.cameraData.values.level = 1;
        camera.cameraData.values.score = 1;
        camera.cameraData.values.FOV = 0.35;
        camera.relationsData.values.team = camera;

        const inputs = new Inputs();
        const tank = new TankBody(this.game, camera, inputs);
        camera.cameraData.values.player = tank;
        camera.relationsData.values.owner = tank;
        camera.relationsData.values.parent = tank;

        tank.setTank(Tank.Basic);
        const botName = `Bot ${index}`;
        tank.nameData.values.name = botName;
        let stats = this.statsByName.get(botName);
        if (!stats) {
            stats = { kills: 0, deaths: 0 };
            this.statsByName.set(botName, stats);
        }

        // Restore the bot's career after respawn instead of resetting it to level 1.
        const progression = this.progressionByName.get(botName);
        if (progression) {
            const savedTank = getTankById(progression.tankId);
            if (savedTank && !savedTank.flags.devOnly) tank.setTank(progression.tankId as Tank);
            camera.setScore(progression.score);
            progression.statLevels.forEach((level, statId) => {
                if (statId < camera.cameraData.statLevels.values.length) {
                    camera.setStat(statId as Stat, Math.min(level, camera.cameraData.statLimits.values[statId]));
                }
            });
            const spent = camera.cameraData.statLevels.values.reduce((sum, level) => sum + level, 0);
            camera.cameraData.statsAvailable = Math.max(0, CameraEntity.calculateStatCount(camera.cameraData.values.level) - spent);
        }

        // Team arenas expose their team entities on the arena instance.
        // Distribute bots evenly so they fight opposing teams rather than
        // treating every bot as a separate FFA team.
        const arena = this.game.arena as typeof this.game.arena & {
            blueTeamEntity?: TeamEntity;
            redTeamEntity?: TeamEntity;
            greenTeamEntity?: TeamEntity;
            purpleTeamEntity?: TeamEntity;
        };
        const teams = [
            arena.blueTeamEntity,
            arena.redTeamEntity,
            arena.greenTeamEntity,
            arena.purpleTeamEntity
        ].filter((team): team is TeamEntity => TeamEntity.isTeam(team));

        const team = teams.length ? teams[(index - 1) % teams.length] : null;
        if (team) TeamEntity.setTeam(team, tank);

        const position = team?.base
            ? getRandomPosition(team.base)
            : this.game.arena.findSpawnLocation();
        tank.positionData.values.x = position.x;
        tank.positionData.values.y = position.y;

        this.bots.push(new BotController(tank, stats));
    }

    /** Adds kill/death credit to the persistent stats for each bot slot. */
    public recordKill(killer: object, victim: object): void {
        const killerBot = this.bots.find(bot => bot.owner === killer);
        if (killerBot) killerBot.stats.kills += 1;
        const victimBot = this.bots.find(bot => bot.owner === victim);
        if (victimBot) victimBot.stats.deaths += 1;
    }

    public tick(tick: number): void {
        for (let i = this.bots.length - 1; i >= 0; --i) {
            const bot = this.bots[i];
            if (!Entity.exists(bot.owner) || !Entity.exists(bot.owner.cameraEntity)) {
                if (Entity.exists(bot.owner.cameraEntity)) {
                    this.progressionByName.set(bot.owner.nameData.values.name || "Bot", {
                        score: bot.owner.cameraEntity.cameraData.values.score,
                        tankId: bot.owner.currentTank,
                        statLevels: Array.from(bot.owner.cameraEntity.cameraData.statLevels.values)
                    });
                }
                bot.stop();
                if (Entity.exists(bot.owner.cameraEntity)) bot.owner.cameraEntity.delete();
                this.bots.splice(i, 1);
                continue;
            }
            bot.tick(tick);
        }

        // Keep the arena populated after a bot is destroyed.
        while (this.bots.length < this.targetCount) this.spawnBot(((this.nextBotId++ - 1) % this.targetCount) + 1);
    }

    public get activeCount(): number {
        return this.bots.length;
    }
}
