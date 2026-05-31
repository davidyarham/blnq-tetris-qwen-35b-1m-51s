// Tetris — full game logic with ghost piece, next preview, scoring, levels

const COLS = 10;
const ROWS = 20;
const CELL = 30;
const NEXT_CELL = 24;

// Tetromino shapes (each rotation state)
const SHAPES = {
  I: [
    [[0,0],[1,0],[2,0],[3,0]],
    [[1,-1],[1,0],[1,1],[1,2]],
    [[0,1],[1,1],[2,1],[3,1]],
    [[2,-1],[2,0],[2,1],[2,2]]
  ],
  O: [
    [[0,0],[1,0],[0,1],[1,1]],
    [[0,0],[1,0],[0,1],[1,1]],
    [[0,0],[1,0],[0,1],[1,1]],
    [[0,0],[1,0],[0,1],[1,1]]
  ],
  T: [
    [[0,0],[1,0],[2,0],[1,-1]],
    [[1,0],[1,-1],[1,1],[0,0]],
    [[0,0],[1,0],[2,0],[1,1]],
    [[1,0],[1,1],[1,-1],[2,0]]
  ],
  S: [
    [[1,0],[2,0],[0,1],[1,1]],
    [[1,-1],[1,0],[0,0],[0,1]],
    [[1,0],[2,0],[0,1],[1,1]],
    [[1,-1],[1,0],[0,0],[0,1]]
  ],
  Z: [
    [[0,0],[1,0],[1,1],[2,1]],
    [[1,-1],[1,0],[0,0],[0,1]],
    [[0,0],[1,0],[1,1],[2,1]],
    [[1,-1],[1,0],[0,0],[0,1]]
  ],
  J: [
    [[0,0],[0,1],[1,1],[2,1]],
    [[1,0],[2,0],[1,1],[1,-1]],
    [[0,0],[1,0],[2,0],[2,1]],
    [[1,0],[1,1],[0,-1],[1,-1]]
  ],
  L: [
    [[2,0],[0,1],[1,1],[2,1]],
    [[1,0],[1,1],[1,-1],[2,-1]],
    [[0,0],[1,0],[2,0],[0,1]],
    [[1,0],[1,1],[1,-1],[0,-1]]
  ]
};

const COLORS = {
  I: '#06b6d4',
  O: '#eab308',
  T: '#a855f7',
  S: '#22c55e',
  Z: '#ef4444',
  J: '#3b82f6',
  L: '#f97316'
};

const PIECE_NAMES = ['I','O','T','S','Z','J','L'];

// Scoring: lines cleared → points (multiplied by level)
const LINE_SCORES = [0, 100, 300, 500, 800];

class Tetris {
  constructor() {
    this.boardCanvas = document.getElementById('board');
    this.nextCanvas = document.getElementById('next');
    this.boardCtx = this.boardCanvas.getContext('2d');
    this.nextCtx = this.nextCanvas.getContext('2d');
    
    this.scoreEl = document.getElementById('score');
    this.levelEl = document.getElementById('level');
    this.linesEl = document.getElementById('lines');
    this.overlay = document.getElementById('overlay');
    this.overlayTitle = document.getElementById('overlay-title');
    this.overlayMsg = document.getElementById('overlay-msg');

    this.reset();
    this.bindInput();
    this.lastTime = 0;
    this.dropCounter = 0;
    this.running = true;
    this.paused = false;
    
    requestAnimationFrame(t => this.loop(t));
  }

  reset() {
    this.board = Array.from({length: ROWS}, () => Array(COLS).fill(null));
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.bag = [];
    this.currentPiece = null;
    this.nextPiece = this.randomPiece();
    this.spawnPiece();
    this.updateUI();
    this.overlay.classList.add('hidden');
    this.running = true;
    this.paused = false;
  }

  randomPiece() {
    if (this.bag.length === 0) {
      this.bag = [...PIECE_NAMES];
      // Fisher-Yates shuffle
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  spawnPiece() {
    const name = this.nextPiece;
    this.nextPiece = this.randomPiece();
    
    // Center the piece horizontally, start at top
    const shape = SHAPES[name][0];
    const minX = Math.min(...shape.map(([x]) => x));
    const maxX = Math.max(...shape.map(([x]) => x));
    const width = maxX - minX + 1;
    
    this.currentPiece = {
      name,
      rotation: 0,
      x: Math.floor((COLS - width) / 2) - minX,
      y: 0
    };

    // Check if spawn position is valid
    if (!this.isValid(this.currentPiece)) {
      this.gameOver();
    }
  }

  isValid(piece) {
    const shape = SHAPES[piece.name][piece.rotation];
    return shape.every(([bx, by]) => {
      const x = piece.x + bx;
      const y = piece.y + by;
      return x >= 0 && x < COLS && y < ROWS && (y < 0 || !this.board[y][x]);
    });
  }

  movePiece(dx, dy) {
    if (!this.currentPiece || this.paused) return false;
    
    const next = {...this.currentPiece, x: this.currentPiece.x + dx, y: this.currentPiece.y + dy};
    if (this.isValid(next)) {
      this.currentPiece = next;
      return true;
    }
    return false;
  }

  rotate() {
    if (!this.currentPiece || this.paused) return;
    
    const currentRot = this.currentPiece.rotation;
    const newRot = (currentRot + 1) % 4;
    const next = {...this.currentPiece, rotation: newRot};
    
    // Try normal position first
    if (this.isValid(next)) {
      this.currentPiece = next;
      return;
    }
    
    // Wall kicks — try shifting left/right by 1-2 cells
    for (const kick of [-1, -2, 1, 2]) {
      const kicked = {...next, x: next.x + kick};
      if (this.isValid(kicked)) {
        this.currentPiece = kicked;
        return;
      }
    }
  }

  hardDrop() {
    if (!this.currentPiece || this.paused) return;
    
    let dropped = 0;
    while (this.movePiece(0, 1)) {
      dropped++;
    }
    this.score += dropped * 2;
    this.lockPiece();
  }

  lockPiece() {
    if (!this.currentPiece) return;
    
    const shape = SHAPES[this.currentPiece.name][this.currentPiece.rotation];
    const color = COLORS[this.currentPiece.name];
    
    shape.forEach(([bx, by]) => {
      const x = this.currentPiece.x + bx;
      const y = this.currentPiece.y + by;
      if (y >= 0 && y < ROWS) {
        this.board[y][x] = color;
      }
    });

    // Clear completed lines
    let cleared = 0;
    for (let row = ROWS - 1; row >= 0; row--) {
      if (this.board[row].every(cell => cell !== null)) {
        this.board.splice(row, 1);
        this.board.unshift(Array(COLS).fill(null));
        cleared++;
        row++; // re-check same row index
      }
    }

    if (cleared > 0) {
      this.lines += cleared;
      this.score += LINE_SCORES[cleared] * this.level;
      
      // Level up every 10 lines
      const newLevel = Math.floor(this.lines / 10) + 1;
      if (newLevel !== this.level) {
        this.level = newLevel;
      }
    }

    this.updateUI();
    this.spawnPiece();
  }

  getGhostY() {
    if (!this.currentPiece) return 0;
    
    let ghostY = this.currentPiece.y;
    const shape = SHAPES[this.currentPiece.name][this.currentPiece.rotation];
    
    while (true) {
      let canMove = true;
      for (const [bx, by] of shape) {
        const x = this.currentPiece.x + bx;
        const y = ghostY + by + 1;
        if (y >= ROWS || (y >= 0 && this.board[y][x])) {
          canMove = false;
          break;
        }
      }
      if (!canMove) break;
      ghostY++;
    }
    
    return ghostY;
  }

  getDropSpeed() {
    // Speed increases with level: starts at 1000ms, decreases by ~80ms per level
    return Math.max(100, 1000 - (this.level - 1) * 80);
  }

  gameOver() {
    this.running = false;
    this.overlayTitle.textContent = 'Game Over';
    this.overlayMsg.textContent = `Score: ${this.score} — Press Space to restart`;
    this.overlay.classList.remove('hidden');
  }

  updateUI() {
    this.scoreEl.textContent = this.score.toLocaleString();
    this.levelEl.textContent = this.level;
    this.linesEl.textContent = this.lines;
  }

  drawCell(ctx, x, y, color, size, alpha = 1) {
    const padding = 1;
    ctx.globalAlpha = alpha;
    
    // Main fill
    ctx.fillStyle = color;
    ctx.fillRect(x * size + padding, y * size + padding, size - padding * 2, size - padding * 2);
    
    // Highlight (top-left)
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x * size + padding, y * size + padding, size - padding * 2, 3);
    ctx.fillRect(x * size + padding, y * size + padding, 3, size - padding * 2);
    
    // Shadow (bottom-right)
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x * size + padding, y * size + size - padding - 3, size - padding * 2, 3);
    ctx.fillRect(x * size + size - padding - 3, y * size + padding, 3, size - padding * 2);
    
    ctx.globalAlpha = 1;
  }

  drawBoard() {
    const ctx = this.boardCtx;
    ctx.clearRect(0, 0, this.boardCanvas.width, this.boardCanvas.height);
    
    // Grid lines (subtle)
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, ROWS * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(COLS * CELL, y * CELL);
      ctx.stroke();
    }

    // Locked cells
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (this.board[row][col]) {
          this.drawCell(ctx, col, row, this.board[row][col], CELL);
        }
      }
    }

    // Ghost piece
    if (this.currentPiece) {
      const ghostY = this.getGhostY();
      const shape = SHAPES[this.currentPiece.name][this.currentPiece.rotation];
      
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = COLORS[this.currentPiece.name];
      for (const [bx, by] of shape) {
        const x = this.currentPiece.x + bx;
        const y = ghostY + by;
        if (y >= 0) {
          ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
        }
      }
      ctx.globalAlpha = 1;

      // Current piece
      for (const [bx, by] of shape) {
        const x = this.currentPiece.x + bx;
        const y = this.currentPiece.y + by;
        if (y >= 0) {
          this.drawCell(ctx, x, y, COLORS[this.currentPiece.name], CELL);
        }
      }
    }

    // Draw next piece preview
    this.drawNext();
  }

  drawNext() {
    const ctx = this.nextCtx;
    ctx.clearRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);
    
    if (!this.nextPiece) return;
    
    const shape = SHAPES[this.nextPiece][0];
    const color = COLORS[this.nextPiece];
    
    // Center the piece in the preview canvas
    const minX = Math.min(...shape.map(([x]) => x));
    const maxX = Math.max(...shape.map(([x]) => x));
    const minY = Math.min(...shape.map(([,y]) => y));
    const maxY = Math.max(...shape.map(([,y]) => y));
    const width = (maxX - minX + 1) * NEXT_CELL;
    const height = (maxY - minY + 1) * NEXT_CELL;
    
    const offsetX = (this.nextCanvas.width - width) / 2 / NEXT_CELL - minX;
    const offsetY = (this.nextCanvas.height - height) / 2 / NEXT_CELL - minY;

    for (const [bx, by] of shape) {
      this.drawCell(ctx, bx + offsetX, by + offsetY, color, NEXT_CELL);
    }
  }

  loop(time) {
    if (!this.running) return;
    
    const delta = time - this.lastTime;
    this.lastTime = time;
    
    if (!this.paused) {
      this.dropCounter += delta;
      
      if (this.dropCounter >= this.getDropSpeed()) {
        if (!this.movePiece(0, 1)) {
          this.lockPiece();
        }
        this.dropCounter = 0;
      }
    }

    this.drawBoard();
    requestAnimationFrame(t => this.loop(t));
  }

  bindInput() {
    document.addEventListener('keydown', (e) => {
      if (!this.running && e.code === 'Space') {
        // Restart on game over
        this.reset();
        return;
      }

      switch(e.code) {
        case 'ArrowLeft':
          e.preventDefault();
          this.movePiece(-1, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          this.movePiece(1, 0);
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (this.movePiece(0, 1)) {
            this.score += 1; // soft drop bonus
            this.updateUI();
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          this.rotate();
          break;
        case 'Space':
          e.preventDefault();
          this.hardDrop();
          break;
        case 'KeyP':
          if (this.running) {
            this.paused = !this.paused;
            if (this.paused) {
              this.overlayTitle.textContent = 'Paused';
              this.overlayMsg.textContent = 'Press P to resume';
              this.overlay.classList.remove('hidden');
            } else {
              this.overlay.classList.add('hidden');
            }
          }
          break;
      }
    });
  }
}

// Initialize game when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new Tetris();
});
