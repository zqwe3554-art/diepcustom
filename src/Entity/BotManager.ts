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
import { Tank } from "../Const/Enums";
import { TeamEntity } from "./Misc/TeamEntity";
import { getRandomPosition } from "../MathUtils";

/** Owns player-like bot tanks for a game instance. */
export default class BotManager {
    public readonly game: GameContext;
    public readonly bots: BotController[] = [];
    public targetCount = 4;
    private nextBotId = 1;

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
        tank.nameData.values.name = `Bot ${index}`;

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

        this.bots.push(new BotController(tank));
    }

    public tick(tick: number): void {
        for (let i = this.bots.length - 1; i >= 0; --i) {
            const bot = this.bots[i];
            if (!Entity.exists(bot.owner) || !Entity.exists(bot.owner.cameraEntity)) {
                bot.stop();
                if (Entity.exists(bot.owner.cameraEntity)) bot.owner.cameraEntity.delete();
                this.bots.splice(i, 1);
                continue;
            }
            bot.tick(tick);
        }

        // Keep the arena populated after a bot is destroyed.
        while (this.bots.length < this.targetCount) this.spawnBot(this.nextBotId++);
    }

    public get activeCount(): number {
        return this.bots.length;
    }
}
