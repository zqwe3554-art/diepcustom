/*
    DiepCustom - custom tank game server that shares diep.io's WebSocket protocol
    Copyright (C) 2022 ABCxFF (github.com/ABCxFF)

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU Affero General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU Affero General Public License for more details.

    You should have received a copy of the GNU Affero General Public License
    along with this program. If not, see <https://www.gnu.org/licenses/>
*/

import TankBody from "./Tank/TankBody";
import ObjectEntity from "./Object";
import { Entity } from "../Native/Entity";
import { InputFlags, Stat } from "../Const/Enums";
import { getTankById } from "../Const/TankDefinitions";
import { applyMovementInput } from "./InputController";

/**
 * Player-style combat controller for a TankBody.
 *
 * This controller only writes to the tank's shared Inputs object. It does not
 * create cameras, clients, sockets, or entities, so a local game runtime can
 * own bot spawning separately from the server transport.
 */
export default class BotController {
    public readonly owner: TankBody;
    public readonly stats: { kills: number; deaths: number };
    public viewRange = 1800;
    public preferredRange = 550;
    public retreatRange = 260;
    public fireWhenTargeted = true;

    private target: ObjectEntity | null = null;
    private nextTargetScan = 0;
    private nextUpgradeCheck = 0;

    public constructor(owner: TankBody, stats = { kills: 0, deaths: 0 }) {
        this.owner = owner;
        this.stats = stats;
    }

    private findTarget(): ObjectEntity | null {
        const owner = this.owner;
        const ownerPosition = owner.getWorldPosition();
        const ownTeam = owner.relationsData.values.team;
        let closestTank: ObjectEntity | null = null;
        let closestTankDistance = this.viewRange * this.viewRange;
        let closestObject: ObjectEntity | null = null;
        let closestObjectDistance = this.viewRange * this.viewRange;

        for (const candidate of owner.game.entities.inner) {
            if (!ObjectEntity.isObject(candidate) || !Entity.exists(candidate)) continue;
            if (candidate === owner || candidate.rootParent === owner) continue;
            if (!candidate.isPhysical || !candidate.healthData) continue;
            if (candidate.healthData.values.health <= 0 || candidate.deletionAnimation) continue;
            if (candidate.physicsData.values.sides === 0) continue;
            if (candidate.relationsData.values.team === ownTeam) continue;
            if (candidate.relationsData.values.owner !== null &&
                candidate.relationsData.values.owner.positionData) continue;

            const dx = candidate.positionData.values.x - ownerPosition.x;
            const dy = candidate.positionData.values.y - ownerPosition.y;
            const distance = dx * dx + dy * dy;

            if (TankBody.isTank(candidate)) {
                if (distance < closestTankDistance) {
                    closestTank = candidate;
                    closestTankDistance = distance;
                }
            } else if (distance < closestObjectDistance) {
                closestObject = candidate;
                closestObjectDistance = distance;
            }
        }

        // Prefer hostile tanks when one is visible; otherwise farm nearby shapes.
        return closestTank ?? closestObject;
    }

    private setMovement(dx: number, dy: number): void {
        let flags = this.owner.inputs.flags;
        flags &= ~(InputFlags.up | InputFlags.down | InputFlags.left | InputFlags.right);

        if (dy < -0.15) flags |= InputFlags.up;
        else if (dy > 0.15) flags |= InputFlags.down;

        if (dx < -0.15) flags |= InputFlags.left;
        else if (dx > 0.15) flags |= InputFlags.right;

        this.owner.inputs.flags = flags;
        if (dx || dy) {
            applyMovementInput(this.owner.inputs);
        } else {
            this.owner.inputs.movement.magnitude = 0;
        }
    }

    private progress(): void {
        const camera = this.owner.cameraEntity;
        const stats = camera.cameraData.values.statLevels.values;
        const limits = camera.cameraData.values.statLimits.values;
        const priority = [
            Stat.Reload,
            Stat.BulletDamage,
            Stat.BulletPenetration,
            Stat.MaxHealth,
            Stat.BulletSpeed,
            Stat.MovementSpeed,
            Stat.HealthRegen,
            Stat.BodyDamage
        ];

        while (camera.cameraData.values.statsAvailable > 0) {
            const stat = priority.find(id => stats[id] < limits[id]);
            if (stat === undefined) break;
            camera.addStat(stat, 1);
            camera.cameraData.statsAvailable -= 1;
        }

        const definition = getTankById(this.owner.currentTank);
        if (!definition) return;
        const availableUpgrade = definition.upgrades.find(id => {
            const candidate = getTankById(id);
            return !!candidate && !candidate.flags.devOnly &&
                candidate.levelRequirement <= camera.cameraData.values.level;
        });
        if (availableUpgrade !== undefined) this.owner.setTank(availableUpgrade);
    }

    public tick(tick: number): void {
        if (tick >= this.nextUpgradeCheck) {
            this.progress();
            this.nextUpgradeCheck = tick + 20;
        }

        if (tick >= this.nextTargetScan || !Entity.exists(this.target)) {
            this.target = this.findTarget();
            this.nextTargetScan = tick + 8;
        }

        const target = this.target;
        if (!Entity.exists(target)) {
            this.target = null;
            this.owner.inputs.flags &= ~InputFlags.leftclick;
            this.setMovement(0, 0);
            return;
        }

        const position = this.owner.getWorldPosition();
        const targetPosition = target.positionData.values;
        const dx = targetPosition.x - position.x;
        const dy = targetPosition.y - position.y;
        const distance = Math.sqrt(dx * dx + dy * dy) || 1;

        // Aim at the target's current position; prediction can be added later.
        this.owner.inputs.mouse.set(targetPosition);

        if (this.fireWhenTargeted) this.owner.inputs.flags |= InputFlags.leftclick;

        // Close distance when far away, hold range at medium distance, retreat
        // when an enemy gets too close. TankBody physics applies actual movement.
        let moveX = 0;
        let moveY = 0;

        if (distance > this.preferredRange + 100) {
            // Close in until the target enters the bot's preferred combat range.
            moveX = dx / distance;
            moveY = dy / distance;
        } else if (distance < this.retreatRange) {
            // Create space when an opponent gets too close.
            moveX = -dx / distance;
            moveY = -dy / distance;
        } else {
            // Circle the target instead of standing still while firing.
            // Bots switch orbit direction periodically so their movement is
            // less predictable and they do not all follow the same pattern.
            const orbitDirection = Math.floor(tick / 100 + this.owner.id) % 2 === 0 ? 1 : -1;
            const radialCorrection = distance > this.preferredRange ? 0.3 : -0.15;
            moveX = (dx / distance) * radialCorrection - (dy / distance) * orbitDirection;
            moveY = (dy / distance) * radialCorrection + (dx / distance) * orbitDirection;
        }

        this.setMovement(moveX, moveY);
    }

    public stop(): void {
        this.owner.inputs.flags &= ~(InputFlags.leftclick | InputFlags.up |
            InputFlags.down | InputFlags.left | InputFlags.right);
        this.owner.inputs.movement.magnitude = 0;
        this.target = null;
    }
}
