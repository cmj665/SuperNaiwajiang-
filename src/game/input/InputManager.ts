import Phaser from 'phaser';
import { skills, skillSlots, SkillSlot } from '../systems/SkillSystem';

export type TouchAction = 'jump' | 'pickup' | 'attack' | SkillSlot;

export class InputManager {
  private readonly keys: Record<string, Phaser.Input.Keyboard.Key>;
  private heldDirection = '';
  private holdStart = 0;
  private readonly sprintHoldDelayMs = 220;
  private readonly touchDirection = new Phaser.Math.Vector2();
  private usingTouch = false;
  private touchSprinting = false;
  private readonly touchQueued = { jump: false, pickup: false, attack: false };
  private touchSkill?: SkillSlot;

  public constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    if (!keyboard) throw new Error('Keyboard input is unavailable.');
    this.keys = keyboard.addKeys('W,S,A,D,UP,DOWN,LEFT,RIGHT,J,K,L,U,I,SPACE,E') as Record<string, Phaser.Input.Keyboard.Key>;
  }

  public reset(): void {
    for (const key of Object.values(this.keys)) key.reset();
    this.heldDirection = '';
    this.resetTouch();
  }

  public setTouchDirection(x: number, y: number): void {
    this.touchDirection.set(x, y);
    if (this.touchDirection.lengthSq() > 1) this.touchDirection.normalize();
  }

  public triggerTouchAction(action: TouchAction): void {
    if (typeof action === 'number') this.touchSkill = action;
    else this.touchQueued[action] = true;
  }

  public resetTouch(): void {
    this.touchDirection.reset();
    this.touchSprinting = false;
    this.touchQueued.jump = this.touchQueued.pickup = this.touchQueued.attack = false;
    this.touchSkill = undefined;
  }

  public isRunning(time: number, direction: Phaser.Math.Vector2): boolean {
    // 触控方向按八方向归并，避免摇杆轻微抖动不断重置长按计时。
    const held = this.usingTouch
      ? 'touch' + Math.round(Math.atan2(this.touchDirection.y, this.touchDirection.x) / (Math.PI / 4))
      : direction.x ? 'x' + direction.x : 'y' + direction.y;
    if (held !== this.heldDirection) {
      this.heldDirection = held;
      this.holdStart = time;
    }
    const pushedEnough = !this.usingTouch || this.touchDirection.lengthSq() >= 0.7 * 0.7;
    const running = direction.lengthSq() > 0 && pushedEnough && time - this.holdStart >= this.sprintHoldDelayMs;
    this.touchSprinting = this.usingTouch && running;
    return running;
  }

  public isTouchSprinting(): boolean {
    return this.touchSprinting;
  }

  public getMovementVector(): Phaser.Math.Vector2 {
    const x = (this.keys.D.isDown || this.keys.RIGHT.isDown ? 1 : 0) - (this.keys.A.isDown || this.keys.LEFT.isDown ? 1 : 0);
    const y = (this.keys.S.isDown || this.keys.DOWN.isDown ? 1 : 0) - (this.keys.W.isDown || this.keys.UP.isDown ? 1 : 0);
    // normalize 保证斜向移动速度与单方向一致。
    if (x || y) {
      this.usingTouch = false;
      return new Phaser.Math.Vector2(x, y).normalize();
    }
    this.usingTouch = this.touchDirection.lengthSq() > 0;
    return this.touchDirection.clone().normalize();
  }

  public jumpPressed(): boolean {
    const touch = this.touchQueued.jump;
    this.touchQueued.jump = false;
    return Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || touch;
  }

  public pickupPressed(): boolean {
    const touch = this.touchQueued.pickup;
    this.touchQueued.pickup = false;
    return Phaser.Input.Keyboard.JustDown(this.keys.E) || touch;
  }

  public isAttackJustDown(): boolean {
    const touch = this.touchQueued.attack;
    this.touchQueued.attack = false;
    return Phaser.Input.Keyboard.JustDown(this.keys.J) || touch;
  }

  public pressedSkill(): SkillSlot | undefined {
    const keyboard = skillSlots.find(slot => Phaser.Input.Keyboard.JustDown(this.keys[skills[slot].key]));
    const touch = this.touchSkill;
    this.touchSkill = undefined;
    return keyboard ?? touch;
  }
}
