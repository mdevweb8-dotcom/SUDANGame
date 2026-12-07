import { InputSnapshot } from '../../types/engine';
import { DrivingInput } from '../vehicle/VehicleController';

const ARABIC_KEY_TO_CODE: Record<string, string> = {
  ص: 'KeyW',
  س: 'KeyS',
  ش: 'KeyA',
  ي: 'KeyD',
  ث: 'KeyE',
  ب: 'KeyF',
  ؤ: 'KeyC',
  ر: 'KeyV',
  ا: 'KeyH',
  ل: 'KeyG',
};

function resolveCodeFromEvent(e: KeyboardEvent): string {
  if (e.code) return e.code;
  const k = e.key?.toLowerCase();
  if (k === 'w') return 'KeyW';
  if (k === 's') return 'KeyS';
  if (k === 'a') return 'KeyA';
  if (k === 'd') return 'KeyD';
  if (k === 'e') return 'KeyE';
  if (k === 'f') return 'KeyF';
  if (k === 'c') return 'KeyC';
  if (k === 'v') return 'KeyV';
  if (k === 'h') return 'KeyH';
  if (k === 'g') return 'KeyG';
  if (k === ' ') return 'Space';
  return ARABIC_KEY_TO_CODE[e.key] ?? '';
}

export class InputManager {
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private sprintToggled = false;
  private crouchToggled = false;
  private jumpQueued = false;
  private interactQueued = false;
  private cameraToggleQueued = false;
  private headlightsQueued = false;
  private hornQueued = false;
  private sprintListeners = new Set<(sprint: boolean) => void>();
  private crouchListeners = new Set<(crouch: boolean) => void>();

  private touchDriving = {
    throttle: 0,
    brake: 0,
    reverse: false,
    steerLeft: false,
    steerRight: false,
  };

  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private onPauseCallback: (() => void) | null = null;
  private onWheelCallback: ((deltaY: number) => void) | null = null;
  private canvasEl: HTMLElement | null = null;

  public attach(
    canvas: HTMLElement,
    onPause: () => void,
    onWheel: (deltaY: number) => void
  ): void {
    this.canvasEl = canvas;
    this.canvasEl.tabIndex = 0;
    this.canvasEl.style.outline = 'none';
    this.onPauseCallback = onPause;
    this.onWheelCallback = onWheel;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
    canvas.focus({ preventScroll: true });
  }

  public focusCanvas(): void {
    if (this.canvasEl && document.activeElement !== this.canvasEl) {
      this.canvasEl.focus({ preventScroll: true });
    }
  }

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.isMouseDragging = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.setSprintToggled(false);
    this.resetTouchDriving();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = resolveCodeFromEvent(e);
    if (code) {
      this.keys.add(code);
    }

    // Also resolve Arabic letter keys even when e.code differs on IME layouts
    const arCode = ARABIC_KEY_TO_CODE[e.key];
    if (arCode) {
      this.keys.add(arCode);
    }

    const effective = arCode || code;

    if (effective === 'Space') {
      e.preventDefault();
      this.jumpQueued = true;
    } else if (effective === 'KeyC') {
      this.toggleCrouch();
    } else if (effective === 'KeyE' || effective === 'KeyF') {
      this.interactQueued = true;
    } else if (effective === 'KeyV') {
      this.cameraToggleQueued = true;
    } else if (effective === 'KeyH') {
      this.headlightsQueued = true;
    } else if (effective === 'KeyG') {
      this.hornQueued = true;
    } else if (effective === 'Escape') {
      this.onPauseCallback?.();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = resolveCodeFromEvent(e);
    if (code) this.keys.delete(code);
    const arCode = ARABIC_KEY_TO_CODE[e.key];
    if (arCode) this.keys.delete(arCode);
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      this.setSprintToggled(false);
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.focusCanvas();
    this.isMouseDragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.isMouseDragging) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.lookDeltaX += dx;
    this.lookDeltaY += dy;
  };

  private handleMouseUp = (): void => {
    this.isMouseDragging = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    this.onWheelCallback?.(e.deltaY);
  };

  public setVirtualJoystick(x: number, y: number): void {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
  }

  public setTouchDrivingInput(partial: Partial<typeof this.touchDriving>): void {
    this.touchDriving = { ...this.touchDriving, ...partial };
  }

  public resetTouchDriving(): void {
    this.touchDriving = {
      throttle: 0,
      brake: 0,
      reverse: false,
      steerLeft: false,
      steerRight: false,
    };
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    this.lookDeltaX += dx;
    this.lookDeltaY += dy;
  }

  public onSprintChange(cb: (sprint: boolean) => void): () => void {
    this.sprintListeners.add(cb);
    return () => this.sprintListeners.delete(cb);
  }

  public onCrouchChange(cb: (crouch: boolean) => void): () => void {
    this.crouchListeners.add(cb);
    return () => this.crouchListeners.delete(cb);
  }

  public isSprintToggled(): boolean {
    return this.sprintToggled;
  }

  public setSprintToggled(sprint: boolean): void {
    if (this.sprintToggled === sprint) return;
    this.sprintToggled = sprint;
    if (sprint && this.crouchToggled) {
      this.crouchToggled = false;
      this.crouchListeners.forEach((cb) => cb(false));
    }
    this.sprintListeners.forEach((cb) => cb(this.sprintToggled));
  }

  public toggleSprint(): boolean {
    this.setSprintToggled(!this.sprintToggled);
    return this.sprintToggled;
  }

  public triggerJump(): void {
    this.jumpQueued = true;
  }

  public toggleCrouch(): void {
    this.crouchToggled = !this.crouchToggled;
    if (this.crouchToggled && this.sprintToggled) {
      this.setSprintToggled(false);
    }
    this.crouchListeners.forEach((cb) => cb(this.crouchToggled));
  }

  public resetCrouch(): void {
    if (!this.crouchToggled) return;
    this.crouchToggled = false;
    this.crouchListeners.forEach((cb) => cb(false));
  }

  public triggerInteract(): void {
    this.interactQueued = true;
  }

  public triggerCameraToggle(): void {
    this.cameraToggleQueued = true;
  }

  public triggerHeadlights(): void {
    this.headlightsQueued = true;
  }

  public triggerHorn(): void {
    this.hornQueued = true;
  }

  public consumeSnapshot(): InputSnapshot {
    let kbX = 0;
    let kbY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbY -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;

    const joyMag = Math.hypot(this.virtualMoveX, this.virtualMoveY);
    let joyX = 0;
    let joyY = 0;
    if (joyMag > 0.04) {
      const scaled = Math.min(1, (joyMag - 0.04) / 0.88);
      joyX = (this.virtualMoveX / joyMag) * scaled;
      joyY = (this.virtualMoveY / joyMag) * scaled;
    }

    const moveX = joyMag > 0.04 ? joyX : kbX;
    const moveY = joyMag > 0.04 ? joyY : kbY;

    const len = Math.hypot(moveX, moveY);
    const normX = len > 1 ? moveX / len : moveX;
    const normY = len > 1 ? moveY / len : moveY;

    const snap: InputSnapshot = {
      moveX: normX,
      moveY: normY,
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      sprint:
        this.sprintToggled ||
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight'),
      jumpPressed: this.jumpQueued,
      crouchToggled: this.crouchToggled,
      interactPressed: this.interactQueued,
      cameraTogglePressed: this.cameraToggleQueued,
    };

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.cameraToggleQueued = false;

    return snap;
  }

  public consumeDrivingExtras(): { headlightsPressed: boolean; hornPressed: boolean } {
    const res = {
      headlightsPressed: this.headlightsQueued,
      hornPressed: this.hornQueued,
    };
    this.headlightsQueued = false;
    this.hornQueued = false;
    return res;
  }

  public getDrivingInput(): DrivingInput {
    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbReverse = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const kbHandbrake = this.keys.has('Space');
    let kbSteer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbSteer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbSteer -= 1;

    let touchSteer = 0;
    if (this.touchDriving.steerLeft) touchSteer += 1;
    if (this.touchDriving.steerRight) touchSteer -= 1;

    return {
      throttle: Math.max(kbThrottle, this.touchDriving.throttle),
      brake: this.touchDriving.brake,
      reverse: kbReverse || this.touchDriving.reverse,
      steer: touchSteer !== 0 ? touchSteer : kbSteer,
      handbrake: kbHandbrake,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('mousedown', this.handleMouseDown);
      this.canvasEl.removeEventListener('wheel', this.handleWheel);
    }
    this.canvasEl = null;
  }
}
