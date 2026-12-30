import Phaser from 'phaser';
import { skills, skillSlots, SkillSlot } from '../systems/SkillSystem';
import { InputManager } from '../input/InputManager';
import { PLAYER_SPEED } from '../constants/GameConstants';
import { Direction } from '../states/Direction';
import { PlayerState } from '../states/PlayerState';


const SKILL_DURATION = 500;
const MAX_HEALTH = 10;
const MAX_SKILL_ENERGY = 100;
const ENERGY_PER_DAMAGE = 5;
const HURT_DURATION = 320;
const SPRINT_SPEED = 480;
const KICK_DURATION = 300;
const PUNCH_DURATION = 300;
const PUNCH_RUN_DURATION = 520;
const SLIDE_DURATION = 520;
const SLIDE_SPEED = 430;
const HEALTH_PER_DAMAGE = 0.1;

export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly inputManager: InputManager;
  private playerState: PlayerState = PlayerState.IDLE;
  private facing: Direction = Direction.RIGHT;
  private actionRemainingMs = 0;
  private attackStarted = false;
  private health = MAX_HEALTH;
  private skillEnergy = MAX_SKILL_ENERGY;
  private hurtRemainingMs = 0;
  private immunityMs = 0;
  private sprinting = false;
  private specialAction: 'KICK' | 'PUNCH' | 'SLIDE' | 'PUNCH_RUN' | null = null;
  private activeSkillSlot: SkillSlot | null = null;
  private readonly cooldowns = { 1: 0, 2: 0, 3: 0, 4: 0 };
  private vertical = 0;
  private animationTimerMs = 0;
  private jumpMs = 0;
  private runningJump = false;
  private strikeDamage = 1;
  private jumpHeight = 0;
  private readonly jumpSprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;

  public constructor(scene: Phaser.Scene, x: number, y: number, inputManager: InputManager) {
    super(scene, x, y, 'vertical', 0);
    this.inputManager = inputManager;
    this.jumpSprite = scene.add.image(x, y, 'jump', 0)
      .setVisible(false);
    this.jumpSprite.setScale(166 / this.jumpSprite.height);
    this.shadow = scene.add.ellipse(x, y, 92, 19, 0x08121c, 0.45).setVisible(false);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.applyTextureSize();
    this.clearTint();
    this.setCollideWorldBounds(true);
    this.setOrigin(0.5, 0.5);
  }

  public update(delta: number, time: number): void {
    if (!this.active) return;
    const direction = this.inputManager.getMovementVector();
    const running = this.inputManager.isRunning(time, direction);
    const jump = this.inputManager.jumpPressed();
    for (const slot of skillSlots) {
      this.cooldowns[slot] = Math.max(0, this.cooldowns[slot] - delta);
    }
    this.animationTimerMs += delta;
    this.immunityMs = Math.max(0, this.immunityMs - delta);
    if (this.playerState === PlayerState.DEAD) { this.setVelocity(0, 0); this.updateAnimation(); return; }
    if (this.playerState === PlayerState.HURT) {
      this.setVelocity(this.body?.velocity.x ?? 0, this.body?.velocity.y ?? 0);
      this.hurtRemainingMs -= delta;
      if (this.hurtRemainingMs <= 0) {
        this.playerState = PlayerState.IDLE;
        this.setVelocity(0, 0);
        this.clearTint();
      }
      this.updateAnimation();
      return;
    }
    if (this.playerState === PlayerState.ATTACKING || this.playerState === PlayerState.SKILL) {
      if (this.isMovingAttack()) {
        this.setVelocity(this.facing === Direction.LEFT ? -SLIDE_SPEED : SLIDE_SPEED, 0);
      } else {
        this.setVelocity(0, 0);
      }
      this.actionRemainingMs -= delta;
      if (this.actionRemainingMs <= 0) this.finishAction();
      this.updateAnimation();
      if (this.isJumping()) this.updateJump(delta);
      return;
    }

    this.vertical = direction.x === 0 ? direction.y : 0;
    this.sprinting = running && direction.x !== 0;
    if (direction.x !== 0) this.facing = direction.x < 0 ? Direction.LEFT : Direction.RIGHT;
    const kick = this.inputManager.isAttackJustDown();
    const slot = this.inputManager.pressedSkill();
    if (this.jumpMs || jump) {
      if (!this.jumpMs) this.runningJump = this.sprinting;
      if (kick || slot === 1) {
        this.attack(kick ? 'SLIDE' : 'PUNCH_RUN', this.runningJump || this.sprinting ? 3 : 2);
        this.updateJump(delta);
        return;
      }
      this.playerState = direction.lengthSq() ? PlayerState.MOVING : PlayerState.IDLE;
      const speed = running ? SPRINT_SPEED : PLAYER_SPEED;
      this.setVelocity(direction.x * speed, direction.y * speed);
      this.updateJump(delta);
      return;
    }
    if (kick) {
      this.attack(this.sprinting ? 'SLIDE' : 'KICK', this.sprinting ? 3 : 1);
      return;
    }
    if (slot === 1 && this.sprinting) { this.attack('PUNCH_RUN', 3); return; }
    if (slot && this.useSkill(slot)) return;

    const speed = running ? SPRINT_SPEED : PLAYER_SPEED;
    this.setVelocity(direction.x * speed, direction.y * speed);
    this.playerState = direction.lengthSq() > 0 ? PlayerState.MOVING : PlayerState.IDLE;
    this.updateAnimation();
  }

  public isJumping(): boolean { return this.jumpMs > 0; }

  private updateJump(delta: number): void {
    this.jumpMs += delta;
    if (this.jumpMs >= 780) {
      this.endJump();
      this.updateAnimation();
      return;
    }
    // Keep the physics body on the street and render height separately.
    const progress = Math.max(0, Math.min(1, (this.jumpMs - 80) / 600));
    this.jumpHeight = 4 * 145 * progress * (1 - progress);
    this.setVisible(false);
    this.shadow.setVisible(true).setPosition(this.x, this.y + 70)
      .setScale(1 - this.jumpHeight / 340);
    this.jumpSprite.setVisible(true).setPosition(this.x, this.y - this.jumpHeight)
      .setFlipX(this.facing === Direction.LEFT).setDepth(this.y + 150);
    if (this.isAttacking()) {
      this.jumpSprite.setTexture(this.texture.key, this.frame.name);
      this.jumpSprite.setScale(166 / this.jumpSprite.height);
    } else {
      const frame = [80, 160, 300, 470, 680, 780].findIndex(end => this.jumpMs < end);
      this.jumpSprite.setTexture('jump', frame);
    }
  }

  private endJump(): void {
    this.jumpMs = 0;
    this.runningJump = false;
    this.jumpHeight = 0;
    this.jumpSprite.setVisible(false);
    this.shadow.setVisible(false);
    this.setVisible(true);
  }

  public attack(mode: 'KICK' | 'PUNCH' | 'SLIDE' | 'PUNCH_RUN' = 'KICK', damage = 1): void {
    if (this.playerState === PlayerState.DEAD || this.playerState === PlayerState.ATTACKING || this.playerState === PlayerState.SKILL) return;
    this.playerState = PlayerState.ATTACKING;
    this.strikeDamage = damage;
    this.sprinting = false;
    this.specialAction = mode;
    this.attackStarted = true;
    this.actionRemainingMs = this.specialAction === 'SLIDE'
      ? SLIDE_DURATION
      : this.specialAction === 'PUNCH_RUN'
        ? PUNCH_RUN_DURATION
        : mode === 'PUNCH'
          ? PUNCH_DURATION
          : KICK_DURATION;
    this.setVelocity(0, 0);
    this.updateAnimation();
  }

  public useSkill(slot: SkillSlot): boolean {
    if (this.playerState === PlayerState.DEAD || this.playerState === PlayerState.HURT || this.isAttacking()) return false;
    const skill = skills[slot];
    if (this.cooldowns[slot] > 0 || this.skillEnergy < skill.cost) return false;
    this.cooldowns[slot] = skill.cooldown;
    this.skillEnergy -= skill.cost;
    this.sprinting = false;
    this.playerState = PlayerState.SKILL;
    this.activeSkillSlot = slot;
    this.attackStarted = true;
    this.actionRemainingMs = SKILL_DURATION;
    this.setVelocity(0, 0);
    this.updateAnimation();
    return true;
  }

  public cooldown(slot: SkillSlot): number { return this.cooldowns[slot]; }
  public isUsing(slot: SkillSlot): boolean {
    return this.playerState === PlayerState.SKILL && this.activeSkillSlot === slot;
  }

  public takeDamage(amount: number, knockbackDirection: -1 | 1): void {
    if (!this.active) return;
    if (this.playerState === PlayerState.DEAD || this.playerState === PlayerState.HURT) return;
    if (this.immunityMs > 0 || this.jumpHeight >= 65) return;
    if (this.isJumping()) this.endJump();
    this.immunityMs = 920;
    this.health = Math.max(0, Math.round((this.health - amount) * 10) / 10);
    this.scene.events.emit('hurt');
    if (this.health === 0) {
      this.playerState = PlayerState.DEAD;
      this.setVelocity(0, 0);
      this.setTint(0x777777);
      this.setAlpha(0.65);
      this.updateAnimation();
      return;
    }
    this.sprinting = false;
    this.playerState = PlayerState.HURT;
    this.hurtRemainingMs = HURT_DURATION;
    this.setTint(0xff6666);
    this.setVelocity(knockbackDirection * 190, 0);
    this.updateAnimation();
  }

  private finishAction(): void {
    const direction = this.inputManager.getMovementVector();
    this.playerState = direction.lengthSq() > 0 ? PlayerState.MOVING : PlayerState.IDLE;
    this.activeSkillSlot = null;
    this.specialAction = null;
    this.actionRemainingMs = 0;
    this.updateAnimation();
  }

  private updateAnimation(): void {
    const left = this.facing === Direction.LEFT;
    const pose = (sheet: string, frame: string | number, flip = left) => {
      if (this.texture.key !== sheet || this.frame.name !== String(frame)) {
        this.setTexture(sheet, frame);
      }
      this.setFlipX(flip);
    };
    const remaining = this.actionRemainingMs;
    switch (this.playerState) {
      case PlayerState.MOVING: {
        const step = Math.floor(this.animationTimerMs / (this.sprinting ? 90 : 135)) % 4;
        if (this.vertical) {
          const cycle = this.sprinting ? [2, 1, 2, 1] : [1, 0, 1, 0];
          pose('vertical', (this.vertical < 0 ? 3 : 0) + cycle[step], step >= 2);
        } else {
          pose('side', (this.sprinting ? [3, 4, 3, 5] : [0, 1, 2, 1])[step]);
        }
        break;
      }
      case PlayerState.ATTACKING:
        if (this.isSliding()) pose('slide', remaining > 425 ? 0 : remaining > 330 ? 1 : 'extended');
        else if (this.isRushPunch()) pose('fight', remaining > 440 ? 0 : 2);
        else if (this.specialAction === 'KICK') pose('fight', remaining > 235 ? 3 : remaining > 70 ? 4 : 5);
        else pose('fight', 1);
        break;
      case PlayerState.SKILL:
        if (this.isUsing(1)) pose('fight', remaining > 430 || remaining < 120 ? 0 : 1);
        else if (this.isUsing(2)) pose('special', 5);
        else if (this.isUsing(3)) pose('special', 3);
        else pose('expressions', 5);
        break;
      case PlayerState.HURT:
        pose('expressions', 'hurt', !left);
        break;
      case PlayerState.DEAD:
        pose('special', 1);
        break;
      default:
        pose('vertical', 0, false);
    }
  }

  private applyTextureSize(): void {
    this.setDisplaySize(166, 166);
    this.setSize(200, 300);
    this.setOffset(156, 188);
  }

  public getState(): PlayerState { return this.playerState; }
  public getFacing(): Direction { return this.facing; }
  public isAreaAttack(): boolean {
    return this.isUsing(2);
  }
  public isAttacking(): boolean {
    return this.playerState === PlayerState.ATTACKING || this.playerState === PlayerState.SKILL;
  }
  public recoverFromDamage(damage: number): void {
    if (damage <= 0) return;
    const recovered = this.health + damage * HEALTH_PER_DAMAGE;
    this.health = Math.min(MAX_HEALTH, Math.round(recovered * 10) / 10);
    this.skillEnergy = Math.min(MAX_SKILL_ENERGY, this.skillEnergy + damage * ENERGY_PER_DAMAGE);
  }

  public resetHealthAndCooldowns(): void {
    this.health = MAX_HEALTH;
    for (const slot of skillSlots) this.cooldowns[slot] = 0;
  }

  public restore(kind: 'health' | 'energy'): number {
    if (kind === 'health') {
      const amount = Math.min(4, Math.round((MAX_HEALTH - this.health) * 10) / 10);
      this.health += amount;
      return amount;
    }
    const amount = Math.min(50, MAX_SKILL_ENERGY - this.skillEnergy);
    this.skillEnergy += amount;
    return amount;
  }
  public getStrikeDamage(): number {
    if (this.isMovingAttack()) return this.strikeDamage;
    if (this.runningJump || this.sprinting) return 3;
    return this.isJumping() ? 2 : 1;
  }

  public isRushPunch(): boolean {
    return this.playerState === PlayerState.ATTACKING && this.specialAction === 'PUNCH_RUN';
  }
  public isSliding(): boolean { return this.playerState === PlayerState.ATTACKING && this.specialAction === 'SLIDE'; }
  public isMovingAttack(): boolean {
    return this.playerState === PlayerState.ATTACKING
      && (this.specialAction === 'SLIDE' || this.specialAction === 'PUNCH_RUN');
  }
  public getHealth(): number { return this.health; }
  public getMaxHealth(): number { return MAX_HEALTH; }
  public getSkillEnergy(): number { return this.skillEnergy; }
  public getMaxSkillEnergy(): number { return MAX_SKILL_ENERGY; }
  /** GameScene/CombatSystem 用它消费一次攻击开始事件。 */
  public consumeAttackStarted(): boolean {
    const started = this.attackStarted;
    this.attackStarted = false;
    return started;
  }
}
