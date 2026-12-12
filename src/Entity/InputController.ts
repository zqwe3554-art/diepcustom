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

import { InputFlags } from "../Const/Enums";
import { Inputs } from "./Inputs";

/**
 * Converts directional input flags into the normalized movement vector
 * consumed by TankBody. This module has no server or transport dependency,
 * so local controllers and bots can share the same movement rules.
 */
export function applyMovementInput(inputs: Inputs): void {
    let x = 0;
    let y = 0;

    if (inputs.flags & InputFlags.up) y -= 1;
    if (inputs.flags & InputFlags.down) y += 1;
    if (inputs.flags & InputFlags.right) x += 1;
    if (inputs.flags & InputFlags.left) x -= 1;

    if (x || y) {
        inputs.movement.angle = Math.atan2(y, x);
        inputs.movement.magnitude = Math.min(Math.sqrt(x * x + y * y), 1);
    }
}
