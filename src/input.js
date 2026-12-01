const keys = new Set();
const touchState = { left: false, right: false, jump: false };
const mouse = { x: 0, y: 0, down: false };
let activeDigPointer = null;
let rightQueued = false;
const BLOCKED = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

const typing = (e) => e.target instanceof HTMLInputElement;
// solo cuentan los toques/clicks sobre el canvas del juego (no sobre botones táctiles, tienda ni menú)
const onCanvas = (e) => e.target instanceof HTMLCanvasElement;

window.addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if (BLOCKED.includes(e.code)) e.preventDefault();
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

window.addEventListener('pointermove', (e) => {
  if (activeDigPointer !== null && e.pointerId !== activeDigPointer) return;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});

window.addEventListener('pointerdown', (e) => {
  if (!onCanvas(e)) return;
  if (e.button === 0) {
    activeDigPointer = e.pointerId;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.down = true;
  } else if (e.button === 2) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    rightQueued = true;
  }
});

function releasePointer(e) {
  if (e.pointerId === activeDigPointer || e.button === 0) {
    activeDigPointer = null;
    mouse.down = false;
  }
}

window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);
window.addEventListener('contextmenu', (e) => {
  if (onCanvas(e) || e.target.closest?.('#touch-controls')) e.preventDefault();
});

window.addEventListener('blur', () => {
  keys.clear();
  touchState.left = false;
  touchState.right = false;
  touchState.jump = false;
  activeDigPointer = null;
  mouse.down = false;
});

export const input = {
  get left()  { return keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left; },
  get right() { return keys.has('KeyD') || keys.has('ArrowRight') || touchState.right; },
  get jump()  { return keys.has('Space') || keys.has('KeyW') || keys.has('ArrowUp') || touchState.jump; },
  get mouseX() { return mouse.x; },
  get mouseY() { return mouse.y; },
  get mouseDown() { return mouse.down; },
  setTouch(control, pressed) {
    if (control in touchState) touchState[control] = Boolean(pressed);
  },
  triggerRight() {
    rightQueued = true;
  },
  clearTouch() {
    touchState.left = false;
    touchState.right = false;
    touchState.jump = false;
    activeDigPointer = null;
    mouse.down = false;
  },
  // true una sola vez por cada click derecho o botón bomba táctil
  consumeRight() { const r = rightQueued; rightQueued = false; return r; },
};