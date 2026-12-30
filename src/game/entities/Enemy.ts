import Phaser from 'phaser';

export enum EnemyState {
  IDLE = 'IDLE',
  MOVING = 'MOVING',
  ATTACKING = 'ATTACKING',
  HURT = 'HURT',
  DEAD = 'DEAD',
}

const MAX_HEALTH = 6;
const HURT_DURATION = 220;
const MOVE_SPEED = 75;
const STOP_DISTANCE = 98;
const ATTACK_DURATION = 300;
const ATTACK_COOLDOWN = 900;
type Variant = 'prisoner' | 'guard' | 'cow' | 'gunner' | 'ruby' | 'caster';
export type Shot = { wave: boolean; angle: number };

export class Enemy extends Phaser.Physics.Arcade.Sprite {
  private readonly variant: Variant;
  private readonly sheet?: string;
  private shot?: Shot;
  public getShot(): Shot | undefined { return this.shot; }
  private health = MAX_HEALTH;
  private guardBrokenMs = 0;
  private stunnedMs = 0;
  private attackDuration: number;
  private enemyState: EnemyState = EnemyState.IDLE;
  private hurtRemainingMs = 0;
  private attackRemainingMs = 0;
  private attackCooldownMs = 0;
  private attackStarted = false;
  private facing: -1 | 1 = -1;
  private animationTimerMs = 0;
  private walkFrame = 0;
  private readonly healthBar: Phaser.GameObjects.Graphics;
  public constructor(scene: Phaser.Scene, x: number, y: number, variant: Variant = 'prisoner', stagger = 0) {
    const idleKey = `enemy-${variant}-idle`;
    const sheet = variant === 'guard' || variant === 'prisoner' ? undefined
      : variant === 'caster' ? 'ruby' : variant;
    const texture = sheet ?? idleKey;
    super(scene, x, y, texture);
    this.variant = variant;
    this.sheet = sheet;
    if (variant === 'gunner' || variant === 'caster') this.attackCooldownMs = 850 + stagger;
    this.attackDuration = variant === 'guard' ? 540 : ATTACK_DURATION;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setOrigin(0.5, 0.5);
    if (sheet) {
      this.setDisplaySize(168, 168);
      this.setBodySize(300, 440, true);
    } else this.setDisplaySize(110, 155);
    this.setCollideWorldBounds(true);
    this.healthBar = scene.add.graphics().setDepth(800);
    this.setDepth(y);
    this.updateHealthBar();
  }

  public update(delta: number, targetX: number, targetY: number): void {
    if (!this.active) return;
    this.guardBrokenMs = Math.max(0, this.guardBrokenMs - delta);
    this.setDepth(this.y);
    this.updateHealthBar();
    this.animationTimerMs += delta;
    if (this.enemyState === EnemyState.DEAD) return;
    if (this.stunnedMs > 0) {
      this.stunnedMs = Math.max(0, this.stunnedMs - delta);
      if (!this.stunnedMs) this.clearTint();
      return;
    }
    this.attackCooldownMs = Math.max(0, this.attackCooldownMs - delta);
    if (this.enemyState === EnemyState.ATTACKING) {
      this.setVelocity(0, 0);
      const previous = this.attackRemainingMs;
      this.attackRemainingMs -= delta;
      if (previous > this.attackDuration / 2 && this.attackRemainingMs <= this.attackDuration / 2) {
        this.attackStarted = true;
      }
      if (this.attackRemainingMs <= 0) {
        this.enemyState = EnemyState.IDLE;
        this.attackCooldownMs = this.shot ? 1350 : ATTACK_COOLDOWN;
      }
      this.updateAnimation();
      return;
    }
    if (this.enemyState === EnemyState.HURT) {
      this.hurtRemainingMs -= delta;
      if (this.hurtRemainingMs <= 0) {
        this.enemyState = EnemyState.IDLE;
        this.setVelocity(0, 0);
        this.clearTint();
      }
      this.updateAnimation();
      return;
    }

    const toTarget = new Phaser.Math.Vector2(targetX - this.x, targetY - this.y);
    if (toTarget.x !== 0 && (!this.isBlocking() || Math.abs(toTarget.x) > 160)) {
      this.facing = toTarget.x < 0 ? -1 : 1;
    }
    if (this.isBlocking()) this.setTint(0x79ceff);
    else this.clearTint();
    const close = Math.abs(toTarget.x) <= 135 && Math.abs(toTarget.y) <= 52;
    const ranged = this.variant === 'gunner' || (this.variant === 'caster' && !close);
    const canFire = ranged && toTarget.length() <= 610 && Math.abs(toTarget.y) <= 175;
    if ((close || canFire) && this.attackCooldownMs <= 0) {
      this.shot = canFire ? { wave: this.variant === 'caster', angle: toTarget.angle() } : undefined;
      this.attackDuration = canFire ? 780 : this.variant === 'guard' ? 540 : ATTACK_DURATION;
      this.clearTint();
      this.enemyState = EnemyState.ATTACKING;
      this.attackRemainingMs = this.attackDuration;
      this.setVelocity(0, 0);
      this.updateAnimation();
      return;
    }
    if (canFire || (toTarget.length() <= STOP_DISTANCE && Math.abs(toTarget.y) <= 52)) {
      this.enemyState = EnemyState.IDLE;
      this.setVelocity(0, 0);
      this.updateAnimation();
      return;
    }
    toTarget.normalize();
    this.enemyState = EnemyState.MOVING;
    const speed = this.variant === 'guard' ? 60 : MOVE_SPEED + 20;
    this.setVelocity(toTarget.x * speed, toTarget.y * speed);
    this.updateAnimation();
  }

  private isBlocking(): boolean {
    return this.variant === 'guard' && this.guardBrokenMs <= 0 && !this.stunnedMs
      && this.enemyState !== EnemyState.HURT && this.enemyState !== EnemyState.ATTACKING;
  }

  public blocks(playerX: number, breaksGuard: boolean): boolean {
    if (!this.isBlocking() || (playerX - this.x) * this.facing < 0) return false;
    if (breaksGuard) {
      this.guardBrokenMs = 1600;
      return false;
    }
    return true;
  }

  public stun(): void {
    this.stunnedMs = 1800;
    this.attackStarted = false;
    this.enemyState = EnemyState.IDLE;
    this.setVelocity(0, 0);
    this.setTint(0xc6a2ff);
    this.updateAnimation();
  }

  public takeDamage(amount: number, knockbackDirection: -1 | 1, launched = false): void {
    if (!this.active || this.enemyState === EnemyState.DEAD) return;
    this.health = Math.max(0, this.health - amount);
    this.attackStarted = false;
    this.updateHealthBar();
    if (this.health === 0) {
      this.enemyState = EnemyState.DEAD;
      this.healthBar.clear();
      this.scene.events.emit('defeated');
      this.disableBody();
      this.setVelocity(0, 0);
      if (this.sheet) {
        this.clearTint().setFrame(5);
      } else if (this.scene.textures.exists('enemy-prisoner-death')) {
        this.setTexture(`enemy-${this.variant}-death`);
        this.setDisplaySize(150, 90);
      }
      this.scene.time.delayedCall(600, () => this.destroy());
      return;
    }
    this.enemyState = EnemyState.HURT;
    this.hurtRemainingMs = HURT_DURATION;
    if (this.stunnedMs) return;
    this.setTint(0xff7777);
    // 敌人沿玩家的攻击朝向后退：向右攻击就向右击退，向左攻击则向左击退。
    this.setVelocity(knockbackDirection * (launched ? 340 : 210), launched ? -90 : 0);
    this.updateAnimation();
  }

  public onHit(): void {
    this.setTint(0xff7777);
    this.scene.time.delayedCall(120, () => this.clearTint());
  }

  public getHealth(): number { return this.health; }
  public getMaxHealth(): number { return MAX_HEALTH; }
  public getState(): EnemyState { return this.enemyState; }
  public getFacing(): -1 | 1 { return this.facing; }

  public consumeAttackStarted(): boolean {
    const started = this.attackStarted;
    this.attackStarted = false;
    return started;
  }

  private updateAnimation(): void {
    if (this.sheet) {
      let frame = 0;
      if (this.enemyState === EnemyState.MOVING) frame = 1 + Math.floor(this.animationTimerMs / 150) % 2;
      if (this.enemyState === EnemyState.ATTACKING) {
        const releasing = this.attackRemainingMs <= this.attackDuration / 2;
        frame = this.sheet === 'ruby' && !this.shot ? (releasing ? 3 : 1) : (releasing ? 4 : 3);
        if (this.shot && !releasing) this.setTint(this.shot.wave ? 0xffabee : 0xffcd72);
        else this.clearTint();
      }
      this.setFrame(frame).setFlipX(this.facing > 0);
      return;
    }
    const prefix = `enemy-${this.variant}-`;
    let key = `${prefix}idle`;
    if (this.enemyState === EnemyState.MOVING) {
      if (this.animationTimerMs >= 150) { this.animationTimerMs = 0; this.walkFrame = this.walkFrame === 0 ? 1 : 0; }
      key = `${prefix}walk-${this.walkFrame + 1}`;
    } else if (this.enemyState === EnemyState.ATTACKING) {
      key = this.attackRemainingMs > this.attackDuration / 2 ? `${prefix}attack-1` : `${prefix}attack-2`;
    } else if (this.enemyState === EnemyState.HURT) key = `${prefix}hurt`;
    else if (this.enemyState === EnemyState.DEAD) key = `${prefix}death`;
    if (this.scene.textures.exists(key) && this.texture.key !== key) {
      this.setTexture(key);
      // 攻击图包含伸展四肢，保持人物高度一致，仅让姿势自然横向展开。
      this.setDisplaySize(155 * this.frame.width / this.frame.height, 155);
    }
    this.setFlipX(this.facing < 0);
  }

  private updateHealthBar(): void {
    if (!this.healthBar || !this.active) return;
    const width = 72;
    const ratio = this.health / MAX_HEALTH;
    this.healthBar.clear();
    if (this.enemyState === EnemyState.DEAD) return;
    if (this.stunnedMs) {
      this.healthBar.fillStyle(0xbc84ff).fillRect(this.x - 36, this.y - 102, 72 * this.stunnedMs / 1800, 4);
    }
    if (this.isBlocking()) {
      this.healthBar.fillStyle(0x70dfff).fillRect(this.x - 36, this.y - 102, 72, 4);
    }
    this.healthBar.fillStyle(0x1b1b1b, 0.9).fillRect(this.x - width / 2, this.y - 94, width, 7);
    this.healthBar.fillStyle(ratio > 0.5 ? 0x55d66a : ratio > 0.25 ? 0xf2c94c : 0xeb5757, 1)
      .fillRect(this.x - width / 2 + 1, this.y - 93, (width - 2) * ratio, 5);
  }

  public override destroy(fromScene?: boolean): void {
    if (this.healthBar.scene) this.healthBar.destroy();
    super.destroy(fromScene);
  }
}
