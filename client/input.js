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

window.setupInput = () => {
    window.input = {
        mouse: Module.exports.mouse,
        keyDown: Module.exports.keyDown,
        keyUp: Module.exports.keyUp,
        blur: Module.exports.resetKeys,
        wheel: Module.exports.mouseWheel,
        prevent_right_click: Module.exports.preventRightClick,
        flushInputHooks: Module.exports.flushInputHooks,
        print_convar_help: Module.exports.printConsoleHelp,
        should_prevent_unload: Module.exports.hasTank,
        get_convar: key => {
            const keyPtr = Module.allocateUTF8(key.toString());
            const res = Module.exports.getConvar(keyPtr);
            Module.exports.free(keyPtr);
            return res ? Module.UTF8ToString(res) : null;
        },
        set_convar: (key, val) => {
            const keyPtr = Module.allocateUTF8(key.toString());
            const valPtr = Module.allocateUTF8(val.toString());
            const res = Boolean(Module.exports.setConvar(keyPtr, valPtr));
            Module.exports.free(keyPtr);
            Module.exports.free(valPtr);
            return res;
        },
        execute: cmd => {
            const cmdPtr = Module.allocateUTF8(cmd.toString());
            Module.exports.execute(cmdPtr);
            Module.exports.free(cmdPtr);
        }
    };

    const onMouseWheel = e => window.input.wheel(e.wheelDelta / -120);

    /firefox/i.test(navigator.userAgent) ? document.addEventListener("DOMMouseScroll", onMouseWheel) : document.body.onmousewheel = onMouseWheel;

    let isTyping = false;

    const scale = window.localStorage.getItem("no_retina") ? 1 : window.devicePixelRatio;
    const canvas = document.getElementById("canvas");
    const loading = document.getElementById('loading');

    canvas.onmousemove = e => window.input.mouse(e.clientX * scale, e.clientY * scale);
    
    canvas.onmousedown = e => {
        window.input.flushInputHooks();
        window.input.keyDown(e.button + 1);
    }

    canvas.onmouseup = e => {
        window.input.flushInputHooks();
        window.input.keyUp(e.button + 1);
    }

    window.onkeydown = e => {
        if (e.repeat) return;
        window.input.flushInputHooks();
        if(e.keyCode >= 112 && e.keyCode <= 130 && e.keyCode !== 113) return;
        window.input.keyDown(e.keyCode);
        if(e.keyCode === 9 || !isTyping && e.ctrlKey && e.metaKey) e.preventDefault();
    }

    window.onkeyup = e => {
        window.input.flushInputHooks();
        if(e.keyCode >= 112 && e.keyCode <= 130 && e.keyCode !== 113) return;
        window.input.keyUp(e.keyCode);
        if(e.keyCode === 9 || !isTyping && e.ctrlKey && e.metaKey) e.preventDefault();
    }

    canvas.onclick = window.onclick = () => window.input.flushInputHooks();

    canvas.ondragstart = e => e.preventDefault();

    canvas.oncontextmenu = e => window.input.prevent_right_click() ? e.preventDefault() : null;
    
    window.setLoadingStatus = str => loading.innerText = str;

    window.setTyping = val => isTyping = val;

    window.unscale = val => val / scale;

    window.onresize = () => {
        canvas.width = window.innerWidth * scale;
        canvas.height = window.innerHeight * scale;
    }

    window.onresize()


    // Touch controls for phones and tablets. Desktop mouse/keyboard input stays unchanged.
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
        const style = document.createElement("style");
        style.textContent = `
            .dc-touch-stick {
                position: fixed; z-index: 20; bottom: max(22px, env(safe-area-inset-bottom));
                width: 142px; height: 142px; border: 2px solid rgba(255,255,255,.38);
                border-radius: 50%; background: rgba(20,20,20,.24); touch-action: none;
                user-select: none; -webkit-user-select: none; pointer-events: auto;
            }
            .dc-touch-stick.left { left: max(18px, env(safe-area-inset-left)); }
            .dc-touch-stick.right { right: max(18px, env(safe-area-inset-right)); }
            .dc-touch-knob {
                position: absolute; left: 50%; top: 50%; width: 54px; height: 54px;
                margin: -27px 0 0 -27px; border: 2px solid rgba(255,255,255,.7);
                border-radius: 50%; background: rgba(220,220,220,.28);
                pointer-events: none;
            }
            @media (orientation: landscape) {
                .dc-touch-stick { width: 124px; height: 124px; }
            }
        `;
        document.head.appendChild(style);

        const controls = document.createElement("div");
        controls.id = "dc-touch-controls";
        controls.innerHTML = '<div class="dc-touch-stick left" aria-label="Move"><div class="dc-touch-knob"></div></div><div class="dc-touch-stick right" aria-label="Aim and fire"><div class="dc-touch-knob"></div></div>';
        document.body.appendChild(controls);

        const leftStick = controls.children[0];
        const rightStick = controls.children[1];
        const leftKnob = leftStick.firstElementChild;
        const rightKnob = rightStick.firstElementChild;
        const movementKeys = { up: 87, down: 83, left: 65, right: 68 };
        const heldMovement = new Set();
        let leftPointer = null;
        let rightPointer = null;

        const setMovement = (x, y) => {
            const next = new Set();
            if (y < -0.32) next.add("up");
            if (y > 0.32) next.add("down");
            if (x < -0.32) next.add("left");
            if (x > 0.32) next.add("right");
            for (const key of heldMovement) {
                if (!next.has(key)) window.input.keyUp(movementKeys[key]);
            }
            for (const key of next) {
                if (!heldMovement.has(key)) window.input.keyDown(movementKeys[key]);
            }
            heldMovement.clear();
            for (const key of next) heldMovement.add(key);
        };

        const moveStick = (stick, knob, event, isMovement) => {
            const rect = stick.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            let dx = event.clientX - cx;
            let dy = event.clientY - cy;
            const max = rect.width * 0.34;
            const distance = Math.hypot(dx, dy);
            if (distance > max) {
                dx = dx / distance * max;
                dy = dy / distance * max;
            }
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            if (isMovement) {
                setMovement(dx / max, dy / max);
            } else {
                window.input.mouse(event.clientX * scale, event.clientY * scale);
            }
        };

        leftStick.addEventListener("pointerdown", event => {
            event.preventDefault();
            if (leftPointer !== null) return;
            leftPointer = event.pointerId;
            leftStick.setPointerCapture(event.pointerId);
            moveStick(leftStick, leftKnob, event, true);
        });
        leftStick.addEventListener("pointermove", event => {
            if (event.pointerId === leftPointer) moveStick(leftStick, leftKnob, event, true);
        });
        const releaseLeft = event => {
            if (event.pointerId !== leftPointer) return;
            leftPointer = null;
            leftKnob.style.transform = "";
            setMovement(0, 0);
        };
        leftStick.addEventListener("pointerup", releaseLeft);
        leftStick.addEventListener("pointercancel", releaseLeft);

        rightStick.addEventListener("pointerdown", event => {
            event.preventDefault();
            if (rightPointer !== null) return;
            rightPointer = event.pointerId;
            rightStick.setPointerCapture(event.pointerId);
            moveStick(rightStick, rightKnob, event, false);
            window.input.keyDown(1);
        });
        rightStick.addEventListener("pointermove", event => {
            if (event.pointerId === rightPointer) moveStick(rightStick, rightKnob, event, false);
        });
        const releaseRight = event => {
            if (event.pointerId !== rightPointer) return;
            rightPointer = null;
            rightKnob.style.transform = "";
            window.input.keyUp(1);
        };
        rightStick.addEventListener("pointerup", releaseRight);
        rightStick.addEventListener("pointercancel", releaseRight);

        window.addEventListener("blur", () => {
            for (const key of heldMovement) window.input.keyUp(movementKeys[key]);
            heldMovement.clear();
            if (rightPointer !== null) window.input.keyUp(1);
            rightPointer = null;
            leftPointer = null;
            leftKnob.style.transform = "";
            rightKnob.style.transform = "";
        });
    }

}
