
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TILE_SIZE = 20;
const ROWS = 21;
const COLS = 19;

canvas.width = COLS * TILE_SIZE;
canvas.height = ROWS * TILE_SIZE;

// 0 = empty, 1 = wall, 2 = dot, 3 = power pellet, 4 = ghost house
let map = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,2,1],
    [1,3,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,3,1],
    [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
    [1,2,1,1,2,1,2,1,1,1,1,1,2,1,2,1,1,2,1],
    [1,2,2,2,2,1,2,2,2,1,2,2,2,1,2,2,2,2,1],
    [1,1,1,1,2,1,1,1,0,1,0,1,1,1,2,1,1,1,1],
    [0,0,0,1,2,1,4,4,4,4,4,4,4,1,2,1,0,0,0],
    [1,1,1,1,2,1,4,1,1,0,1,1,4,1,2,1,1,1,1],
    [2,2,2,2,2,0,4,1,0,0,0,1,4,0,2,2,2,2,2],
    [1,1,1,1,2,1,4,1,1,1,1,1,4,1,2,1,1,1,1],
    [0,0,0,1,2,1,4,4,4,4,4,4,4,1,2,1,0,0,0],
    [1,1,1,1,2,1,4,1,1,1,1,1,4,1,2,1,1,1,1],
    [1,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,2,1],
    [1,2,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,2,1],
    [1,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,3,1],
    [1,1,2,1,2,1,2,1,1,1,1,1,2,1,2,1,2,1,1],
    [1,2,2,2,2,1,2,2,2,1,2,2,2,1,2,2,2,2,1],
    [1,2,1,1,1,1,1,1,2,1,2,1,1,1,1,1,1,2,1],
    [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
];

let score = 0;
let lives = 3;
let dotCount = 0;
let isGameOver = false;
let gameStarted = false;
let frightenedMode = false;
let frightenedTimer = 0;

const initialPacmanState = { x: 9, y: 15 };

class Character {
    constructor(x, y, radius) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.direction = { x: 0, y: 0 };
        this.nextDirection = { x: 0, y: 0 };
    }

    canMove(dir, map) {
        const nextX = this.x + dir.x;
        const nextY = this.y + dir.y;

        if (nextX < 0 || nextX >= COLS || nextY < 0 || nextY >= ROWS) {
            if (nextY === 9 && (nextX < 0 || nextX >= COLS)) {
                this.x = (nextX < 0) ? COLS - 1 : 0;
                this.y = 9;
                return false;
            }
            return false;
        }
        // Ghosts and Pacman cannot move into walls or the ghost house
        const tile = map[nextY][nextX];
        return tile !== 1 && tile !== 4;
    }
}

class Player extends Character {
    constructor(x, y) {
        super(x, y, TILE_SIZE / 2 - 2);
        this.mouthOpen = 0;
    }

    draw() {
        const angle = Math.atan2(this.direction.y, this.direction.x);
        ctx.save();
        ctx.translate(this.x * TILE_SIZE + TILE_SIZE / 2, this.y * TILE_SIZE + TILE_SIZE / 2);
        ctx.rotate(angle);
        ctx.fillStyle = 'yellow';
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0.2 * Math.PI + this.mouthOpen, 1.8 * Math.PI - this.mouthOpen);
        ctx.lineTo(0, 0);
        ctx.fill();
        ctx.restore();
    }
    
    update() {
        this.mouthOpen = this.mouthOpen === 0 ? 0.2 * Math.PI : 0;
        if (this.canMove(this.nextDirection, map)) {
            this.direction = { ...this.nextDirection };
        }
        if (this.canMove(this.direction, map)) {
            this.x += this.direction.x;
            this.y += this.direction.y;
        }
        const currentTile = map[this.y][this.x];
        if (currentTile === 2) {
            map[this.y][this.x] = 0;
            score += 10;
        } else if (currentTile === 3) {
            map[this.y][this.x] = 0;
            score += 50;
            activateFrightenedMode();
        }
    }
}

class Ghost extends Character {
    constructor(x, y, color) {
        super(x, y, TILE_SIZE / 2 - 3);
        this.color = color;
        this.state = 'normal'; // normal, frightened, eaten
        this.home = {x, y};
    }

    draw() {
        ctx.fillStyle = this.state === 'frightened' ? '#0000FF' : this.color;
        ctx.beginPath();
        ctx.arc(this.x * TILE_SIZE + TILE_SIZE / 2, this.y * TILE_SIZE + TILE_SIZE / 2, this.radius, Math.PI, 0);
        ctx.lineTo(this.x * TILE_SIZE + TILE_SIZE, this.y * TILE_SIZE + TILE_SIZE);
        ctx.lineTo(this.x * TILE_SIZE, this.y * TILE_SIZE + TILE_SIZE);
        ctx.closePath();
        ctx.fill();
    }

    update(pacman) {
        if (this.state === 'eaten') {
            if (this.x === this.home.x && this.y === this.home.y) {
                this.state = 'normal';
            }
        }

        const possibleMoves = [
            { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }
        ].filter(dir => (dir.x !== -this.direction.x || dir.y !== -this.direction.y) && this.canMove(dir, map));

        if (possibleMoves.length > 0) {
            let bestMove = possibleMoves[0];
            let minDistance = Infinity;

            for (const move of possibleMoves) {
                const nextX = this.x + move.x;
                const nextY = this.y + move.y;
                const target = this.state === 'frightened' ? {x: -pacman.x, y: -pacman.y} : pacman; // Run away if frightened
                const distance = Math.hypot(nextX - target.x, nextY - target.y);
                if (distance < minDistance) {
                    minDistance = distance;
                    bestMove = move;
                }
            }
            this.direction = bestMove;
        }

        if (this.canMove(this.direction, map)) {
            this.x += this.direction.x;
            this.y += this.direction.y;
        }
    }
}

const GHOST_START_POS = { x: 9, y: 8 };

let pacman = new Player(initialPacmanState.x, initialPacmanState.y);
let ghosts = [
    new Ghost(GHOST_START_POS.x, GHOST_START_POS.y, '#FF0000'), // Blinky
    new Ghost(GHOST_START_POS.x, GHOST_START_POS.y, '#FFB8FF'), // Pinky
    new Ghost(GHOST_START_POS.x, GHOST_START_POS.y, '#00FFFF'), // Inky
    new Ghost(GHOST_START_POS.x, GHOST_START_POS.y, '#FFB852')  // Clyde
];

// Define home positions for when ghosts are eaten
ghosts[0].home = { x: 8, y: 9 };
ghosts[1].home = { x: 9, y: 9 };
ghosts[2].home = { x: 10, y: 9 };
ghosts[3].home = { x: 11, y: 9 };


function activateFrightenedMode() {
    frightenedMode = true;
    frightenedTimer = 5000; // 5 seconds
    ghosts.forEach(g => { if(g.state === 'normal') g.state = 'frightened'; });
}

function checkCollisions() {
    for (const ghost of ghosts) {
        if (pacman.x === ghost.x && pacman.y === ghost.y) {
            if (ghost.state === 'frightened') {
                ghost.state = 'eaten';
                score += 200;
                ghost.x = ghost.home.x;
                ghost.y = ghost.home.y;
            } else if (ghost.state === 'normal') {
                lives--;
                if (lives === 0) {
                    isGameOver = true;
                } else {
                    resetPositions();
                }
                return;
            }
        }
    }
}

function resetPositions() {
    pacman.x = initialPacmanState.x;
    pacman.y = initialPacmanState.y;
    pacman.direction = { x: 0, y: 0 };
    pacman.nextDirection = { x: 0, y: 0 };
    ghosts.forEach(g => {
        g.x = GHOST_START_POS.x;
        g.y = GHOST_START_POS.y;
        g.state = 'normal';
    });
}

function drawMap() {
    dotCount = 0;
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            const tile = map[y][x];
            ctx.fillStyle = tile === 1 ? 'blue' : 'black';
            ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            if (tile === 2) {
                dotCount++;
                ctx.fillStyle = 'white';
                ctx.beginPath();
                ctx.arc(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE / 2, 2, 0, 2 * Math.PI);
                ctx.fill();
            } else if (tile === 3) {
                dotCount++;
                ctx.fillStyle = 'white';
                ctx.beginPath();
                ctx.arc(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE / 2, 5, 0, 2 * Math.PI);
                ctx.fill();
            }
        }
    }
}

function drawUI() {
    ctx.fillStyle = 'white';
    ctx.font = '16px Arial';
    ctx.fillText(`Score: ${score}`, 10, TILE_SIZE - 4);
    ctx.fillText(`Lives: ${lives}`, canvas.width - 70, TILE_SIZE - 4);
    if (isGameOver) {
        ctx.fillStyle = 'red';
        ctx.font = '40px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('Game Over', canvas.width / 2, canvas.height / 2);
    }
    if (dotCount === 0) {
        ctx.fillStyle = 'yellow';
        ctx.font = '40px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('You Win!', canvas.width / 2, canvas.height / 2);
        isGameOver = true;
    }
}

let lastUpdateTime = 0;
const updateInterval = 150;

function gameLoop(timestamp) {
    if (isGameOver) {
        drawUI();
        return;
    }

    const deltaTime = timestamp - lastUpdateTime;
    if (deltaTime > updateInterval) {
        if (gameStarted) {
            lastUpdateTime = timestamp;
            pacman.update();
            ghosts.forEach(g => g.update(pacman));
            checkCollisions();

            if (frightenedMode) {
                frightenedTimer -= updateInterval;
                if (frightenedTimer <= 0) {
                    frightenedMode = false;
                    ghosts.forEach(g => { if(g.state === 'frightened') g.state = 'normal'; });
                }
            }
        }
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMap();
    pacman.draw();
    ghosts.forEach(g => g.draw());
    drawUI();

    requestAnimationFrame(gameLoop);
}

window.addEventListener('keydown', (e) => {
    if (isGameOver) return;

    if (!gameStarted) {
        gameStarted = true;
    }

    switch(e.key) {
        case 'ArrowUp': pacman.nextDirection = { x: 0, y: -1 }; break;
        case 'ArrowDown': pacman.nextDirection = { x: 0, y: 1 }; break;
        case 'ArrowLeft': pacman.nextDirection = { x: -1, y: 0 }; break;
        case 'ArrowRight': pacman.nextDirection = { x: 1, y: 0 }; break;
    }
});

resetPositions();
requestAnimationFrame(gameLoop);
