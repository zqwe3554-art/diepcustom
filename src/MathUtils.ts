/*
 * Pure helpers shared by the simulation runtime.
 * Kept separate from util.ts so browser runtimes do not pull Node-only logging dependencies.
 */
import type ObjectEntity from "./Entity/Object";
import type { VectorAbstract } from "./Physics/Vector";

/** Unordered removal by index. */
export const removeFast = <T>(array: T[], index: number): void => {
    if (index < 0 || index >= array.length) throw new RangeError("Index out of range. In `removeFast`");
    if (index === array.length - 1) array.pop();
    else array[index] = array.pop() as T;
};

/** Picks a random element from a non-empty array. */
export const randomFrom = <T>(array: T[]): T => array[Math.floor(Math.random() * array.length)];

/** Constrains a value between inclusive bounds. */
export const constrain = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, value));

/** Normalize an angle into the [0, 2PI) interval. */
export const normalizeAngle = (angle: number): number => ((angle % PI2) + PI2) % PI2;

/** 2PI / TAU. */
export const PI2 = Math.PI * 2;

/** Returns a random position inside an entity. */
export const getRandomPosition = (entity: ObjectEntity): VectorAbstract => {
    const pos = entity.getWorldPosition();
    if (entity.physicsData.values.sides === 2) {
        pos.x += (Math.random() - 0.5) * entity.physicsData.values.size;
        pos.y += (Math.random() - 0.5) * entity.physicsData.values.width;
    } else {
        const radius = Math.sqrt(Math.random()) * entity.physicsData.values.size;
        const angle = Math.random() * PI2;
        pos.x += Math.cos(angle) * radius;
        pos.y += Math.sin(angle) * radius;
    }
    return pos;
};
