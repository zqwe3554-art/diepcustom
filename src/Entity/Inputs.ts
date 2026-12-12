/*
    DiepCustom - custom tank game server that shares diep.io's WebSocket protocol
    Copyright (C) 2022 ABCxFF (github.com/ABCxFF)

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU Affero General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU Affero General Public License for more details.

    You should have received a copy of the GNU Affero General Public License
    along with this program. If not, see <https://www.gnu.org/licenses/>
*/

import Vector from "../Physics/Vector";
import { InputFlags } from "../Const/Enums";

/**
 * Shared input state used by both human-controlled tanks and AI.
 * Kept independent from the AI implementation so local player controllers
 * can reuse the same input contract.
 */
export class Inputs {
    /** InputFlags. */
    public flags = 0;
    /** Mouse position. */
    public mouse: Vector = new Vector();
    /** Movement direction. */
    public movement: Vector = new Vector();
    /** Whether the inputs are deleted or not. */
    public deleted = false;

    public constructor() { }

    public attemptingShot(): boolean {
        return !!(this.flags & InputFlags.leftclick);
    }

    public attemptingRepel(): boolean {
        return !!(this.flags & InputFlags.rightclick);
    }
}
