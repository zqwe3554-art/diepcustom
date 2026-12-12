import { OfflineGameRuntime } from "./offline/OfflineEntry.mjs";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const hud = document.getElementById("hud");
const levelText = document.getElementById("leveltext");
const xpFill = document.getElementById("xpfill");
const statsTitle = document.getElementById("statstitle");
const statsPanel = document.getElementById("stats");
const tanksTitle = document.getElementById("tankstitle");
const tanksPanel = document.getElementById("tanks");
const leaderboardRows = document.getElementById("leaderboardrows");
let leaderboardSignature = "";
const deathScreen = document.getElementById("deathscreen");
const deathDetails = document.getElementById("deathdetails");
document.getElementById("respawnnow").addEventListener("click", () => runtime.respawnNow());
document.getElementById("restartrun").addEventListener("click", () => location.reload());
const statNames = ["Move","Reload","Damage","Penetration","Bullet speed","Body damage","Max health","Regen"];
let controlsSignature = "";
const runtime = new OfflineGameRuntime();
const held = new Set();
let view = { x: 0, y: 0, scale: 1 };
let lastStep = 0;
let accumulator = 0;
const tickMs = 40;

function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
}
addEventListener("resize", resize);
resize();

function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (clientX - rect.left - rect.width / 2) / view.scale + view.x,
        y: (clientY - rect.top - rect.height / 2) / view.scale + view.y
    };
}
function aimAt(clientX, clientY) {
    const p = screenToWorld(clientX, clientY);
    runtime.setAim(p.x, p.y);
}
function updateMovement() {
    const x = (held.has("d") || held.has("ArrowRight") ? 1 : 0) - (held.has("a") || held.has("ArrowLeft") ? 1 : 0);
    const y = (held.has("s") || held.has("ArrowDown") ? 1 : 0) - (held.has("w") || held.has("ArrowUp") ? 1 : 0);
    runtime.setMovement(x, y);
}
addEventListener("keydown", e => {
    if (["w","a","s","d","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key)) e.preventDefault();
    held.add(e.key);
    updateMovement();
    if (e.key === " ") runtime.setFire(true);
    if (/^[1-8]$/.test(e.key)) runtime.upgradeStat(Number(e.key) - 1);
});
addEventListener("keyup", e => {
    held.delete(e.key);
    updateMovement();
    if (e.key === " ") runtime.setFire(false);
});
addEventListener("blur", () => {
    held.clear();
    updateMovement();
    runtime.setFire(false);
});
canvas.addEventListener("pointermove", e => aimAt(e.clientX, e.clientY));
canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button === 0) runtime.setFire(true);
    aimAt(e.clientX, e.clientY);
});
addEventListener("pointerup", e => {
    if (e.pointerType === "mouse" && e.button === 0) runtime.setFire(false);
});

function attachStick(id, movement) {
    const stick = document.getElementById(id);
    const knob = stick.querySelector(".knob");
    let pointer = null;
    const move = e => {
        const rect = stick.getBoundingClientRect();
        const dx0 = e.clientX - (rect.left + rect.width / 2);
        const dy0 = e.clientY - (rect.top + rect.height / 2);
        const max = rect.width * .34;
        const len = Math.hypot(dx0, dy0) || 1;
        const dx = dx0 * Math.min(1, max / len);
        const dy = dy0 * Math.min(1, max / len);
        knob.style.transform = "translate(" + dx + "px," + dy + "px)";
        if (movement) runtime.setMovement(dx / max, dy / max);
        else {
            aimAt(e.clientX, e.clientY);
            runtime.setFire(true);
        }
    };
    stick.addEventListener("pointerdown", e => {
        e.preventDefault();
        if (pointer !== null) return;
        pointer = e.pointerId;
        stick.setPointerCapture(pointer);
        move(e);
    });
    stick.addEventListener("pointermove", e => { if (e.pointerId === pointer) move(e); });
    const release = e => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        knob.style.transform = "";
        if (movement) runtime.setMovement(0, 0);
        else runtime.setFire(false);
    };
    stick.addEventListener("pointerup", release);
    stick.addEventListener("pointercancel", release);
}
attachStick("left", true);
attachStick("right", false);

function polygon(sides, radius) {
    ctx.beginPath();
    const count = Math.max(3, Math.min(12, sides || 16));
    for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / count;
        const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
}
function updateProgression(snapshot) {
    const p = snapshot.player;
    if (!p) return;
    levelText.textContent = "Level " + p.level + " · " + p.tankName;
    const ratio = p.levelProgressMax > 0 ? Math.max(0, Math.min(1, p.levelProgress / p.levelProgressMax)) : 1;
    xpFill.style.width = (ratio * 100) + "%";
    statsTitle.textContent = "Stats · " + p.statsAvailable + " points";
    const signature = p.level + "|" + p.tankName + "|" + p.statLevels.join(",") + "|" + p.statLimits.join(",") + "|" + p.statsAvailable + "|" + p.upgrades.map(x => x ? x.id : "").join(",");
    if (signature === controlsSignature) return;
    controlsSignature = signature;
    statsPanel.replaceChildren();
    p.statLevels.forEach((level, index) => {
        const button = document.createElement("button");
        button.textContent = (index + 1) + " " + statNames[index] + " " + level + "/" + p.statLimits[index];
        button.disabled = p.statsAvailable <= 0 || level >= p.statLimits[index];
        button.addEventListener("click", () => { runtime.upgradeStat(index); controlsSignature = ""; });
        statsPanel.append(button);
    });
    const upgrades = (p.upgrades || []).filter(Boolean);
    tanksTitle.textContent = upgrades.length ? "Tank upgrades" : "No tank upgrades available";
    tanksPanel.replaceChildren();
    for (const upgrade of upgrades) {
        const button = document.createElement("button");
        button.textContent = upgrade.name + " · Lv " + upgrade.level;
        button.addEventListener("click", () => { runtime.upgradeTank(upgrade.id); controlsSignature = ""; });
        tanksPanel.append(button);
    }
}
function updateLeaderboard(snapshot) {
    const rows = (snapshot.leaderboard || []).slice(0, 5);
    const signature = rows.map(row => row.name + ":" + row.score + ":" + row.level + ":" + row.kills + ":" + row.deaths + ":" + row.isPlayer).join("|");
    if (signature === leaderboardSignature) return;
    leaderboardSignature = signature;
    leaderboardRows.replaceChildren();
    rows.forEach((row, index) => {
        const line = document.createElement("div");
        line.className = "leader-row" + (row.isPlayer ? " player" : "");
        const rank = document.createElement("span");
        rank.className = "leader-rank";
        rank.textContent = (index + 1) + ".";
        const name = document.createElement("span");
        name.className = "leader-name";
        name.textContent = row.name + " · Lv " + row.level + " · K " + row.kills + " / D " + row.deaths;
        const score = document.createElement("span");
        score.className = "leader-score";
        score.textContent = Math.floor(row.score).toLocaleString();
        line.append(rank, name, score);
        leaderboardRows.append(line);
    });
}
function draw(snapshot) {
    const dpr = canvas.width / Math.max(1, innerWidth);
    const w = canvas.width, h = canvas.height;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle = "#f4f4f4";
    ctx.fillRect(0,0,w,h);
    const p = snapshot.player;
    if (p) { view.x = p.x; view.y = p.y; }
    view.scale = Math.min(innerWidth / 3650, innerHeight / 2300);
    ctx.setTransform(dpr * view.scale,0,0,dpr * view.scale,w/2 - view.x*dpr*view.scale,h/2 - view.y*dpr*view.scale);
    const left = snapshot.arena.left, right = snapshot.arena.right, top = snapshot.arena.top, bottom = snapshot.arena.bottom;
    ctx.strokeStyle = "#d8d8d8"; ctx.lineWidth = 2 / view.scale;
    const halfWidth = innerWidth / view.scale / 2;
    const halfHeight = innerHeight / view.scale / 2;
    for (let x = Math.floor((view.x-halfWidth)/100)*100; x < view.x+halfWidth; x+=100) {
        ctx.beginPath(); ctx.moveTo(x,top); ctx.lineTo(x,bottom); ctx.stroke();
    }
    for (let y = Math.floor((view.y-halfHeight)/100)*100; y < view.y+halfHeight; y+=100) {
        ctx.beginPath(); ctx.moveTo(left,y); ctx.lineTo(right,y); ctx.stroke();
    }
    ctx.strokeStyle = "#999"; ctx.lineWidth = 10;
    ctx.strokeRect(left,top,right-left,bottom-top);
    for (const e of snapshot.entities) {
        ctx.save();
        ctx.translate(e.x,e.y);
        ctx.rotate(e.angle || 0);
        ctx.globalAlpha = Math.max(0,Math.min(1,e.alpha ?? 1));
        if (e.isTank) {
            for (const barrel of e.barrels) {
                ctx.save();
                const dx = barrel.x - e.x, dy = barrel.y - e.y;
                const rotation = -(e.angle || 0);
                ctx.translate(Math.cos(rotation) * dx - Math.sin(rotation) * dy, Math.sin(rotation) * dx + Math.cos(rotation) * dy);
                ctx.rotate(barrel.angle - (e.angle || 0));
                ctx.fillStyle = "#999";
                ctx.strokeStyle = "#555";
                ctx.lineWidth = 3;
                ctx.fillRect(0, -Math.max(5, barrel.width / 2), barrel.length, Math.max(10, barrel.width));
                ctx.strokeRect(0, -Math.max(5, barrel.width / 2), barrel.length, Math.max(10, barrel.width));
                ctx.restore();
            }
        }
        ctx.fillStyle = e.color || "#999";
        ctx.strokeStyle = "#555";
        ctx.lineWidth = 4;
        if (e.sides === 1 || e.sides === 0) {
            ctx.beginPath();
            ctx.arc(0, 0, e.size, 0, Math.PI * 2);
        } else if (e.sides === 2) {
            ctx.beginPath();
            ctx.rect(-e.size / 2, -Math.max(5, e.width / 2), e.size, Math.max(10, e.width));
        } else {
            polygon(e.sides, e.size);
        }
        ctx.fill(); ctx.stroke();
        if (e.isTank && e.health !== null && e.maxHealth > 0) {
            ctx.rotate(-(e.angle || 0));
            ctx.fillStyle = "#555"; ctx.fillRect(-35,-e.size-17,70,7);
            ctx.fillStyle = "#78d64b"; ctx.fillRect(-35,-e.size-17,70*Math.max(0,e.health/e.maxHealth),7);
        }
        ctx.restore();
    }
    ctx.setTransform(1,0,0,1,0,0);
    const hp = p ? Math.max(0,Math.round(p.health/p.maxHealth*100)) : 0;
    hud.textContent = p ? "HP " + hp + "% · Score " + Math.floor(p.score) + " · Kills " + snapshot.sessionStats.kills + " · Deaths " + snapshot.sessionStats.deaths + " · Bots " + runtime.bots.activeCount : "Respawning…";
    updateProgression(snapshot);
    updateLeaderboard(snapshot);
    if (snapshot.death) {
        deathScreen.style.display = "flex";
        deathDetails.textContent = "Destroyed by " + (snapshot.death.killedBy || "Unknown") + " · Score " + Math.floor(snapshot.death.score) + " · Level " + snapshot.death.level + " · Kills " + snapshot.sessionStats.kills + " · Respawning in " + Math.max(0, Math.ceil((snapshot.death.respawnAtTick - snapshot.tick) * tickMs / 1000)) + "s";
    } else {
        deathScreen.style.display = "none";
    }
}
function frame(now) {
    if (!lastStep) lastStep = now;
    accumulator += Math.min(200, now - lastStep);
    lastStep = now;
    while (accumulator >= tickMs) {
        runtime.step();
        accumulator -= tickMs;
    }
    draw(runtime.getSnapshot());
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
