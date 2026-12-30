import Phaser from 'phaser';
import { Direction } from '../states/Direction';
import { Player } from '../entities/Player';
import { Enemy, type Shot } from '../entities/Enemy';
import { Boss } from '../entities/Boss';
import { SpawnSystem } from './SpawnSystem';

export class CombatSystem {
  private shots: { sprite: Phaser.GameObjects.Graphics; vx: number; vy: number; life: number; radius: number }[] = [];
  private hitTargets = new Set<Enemy | Boss>();
  private windowMs = 0;
  public freezeMs = 0;

  public constructor(private readonly scene: Phaser.Scene) {}

  public update(delta: number, player: Player, stage: SpawnSystem): void {
    const enemies = stage.getEnemies();
    const palm = player.isUsing(3);
    const laugh = player.isUsing(4);
    const area = player.isAreaAttack() || laugh;
    const moving = player.isMovingAttack();
    const facing = player.getFacing() === Direction.LEFT ? -1 : 1;
    if (player.consumeAttackStarted()) {
      this.hitTargets.clear();
      this.windowMs = moving ? 520 : 170;
      this.scene.events.emit('swing');
      if (area || palm) {
        const color = laugh ? 0xbc84ff : 0xffce54;
        const x = player.x + (palm ? 125 * facing : 0);
        const pulse = this.scene.add.ellipse(x, player.y, palm ? 250 : laugh ? 540 : 420,
          palm ? 150 : laugh ? 320 : 240, color, 0.22).setStrokeStyle(4, color).setDepth(750);
        this.scene.time.delayedCall(170, () => pulse.destroy());
      }
    }
    if (player.isAttacking() && this.windowMs > 0) {
      const targets: (Enemy | Boss)[] = [...enemies];
      if (stage.boss?.health) targets.push(stage.boss);
      for (const target of targets) {
        if (this.hitTargets.has(target)) continue;
        const dx = target.x - player.x;
        const dy = Math.abs(target.y - player.y);
        const reach = target instanceof Boss ? 195 : 155;
        const inRange = area
          ? Math.hypot(dx / (laugh ? 270 : 210), dy / (laugh ? 160 : 120)) <= 1
          : palm ? dx * facing >= 0 && dx * facing <= 250 && dy <= 75
          : dx * facing >= -15 && dx * facing <= reach && dy <= 64;
        if (!inRange) continue;
        this.hitTargets.add(target);
        if (laugh) {
          target.stun();
          continue;
        }
        const blocked = target instanceof Enemy && target.blocks(player.x, palm || player.isRushPunch());
        this.impact(target.x, target.y, blocked, moving || area || palm);
        if (blocked) continue;
        const damage = moving ? player.getStrikeDamage() : area ? 3 : palm ? 2 : 1;
        const push = area ? (dx < 0 ? -1 : 1) : facing;
        const before = target.getHealth();
        target.takeDamage(damage, push, moving || palm);
        player.recoverFromDamage(before - target.getHealth());
      }
      this.windowMs -= delta;
    }
    for (const enemy of enemies) {
      if (!enemy.consumeAttackStarted()) continue;
      const shot = enemy.getShot();
      if (shot) {
        this.fire(enemy, shot, player);
        continue;
      }
      const dx = (player.x - enemy.x) * enemy.getFacing();
      if (dx >= -15 && dx <= 150 && Math.abs(player.y - enemy.y) <= 58) {
        player.takeDamage(1, enemy.getFacing());
      }
    }
    this.updateShots(delta, player, enemies.some(enemy => enemy.getHealth() > 0));
  }

  private fire(enemy: Enemy, { wave, angle }: Shot, player: Player): void {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const offset = Math.min(65, Math.hypot(player.x - enemy.x, player.y - enemy.y));
    const sprite = this.scene.add.graphics().setDepth(755)
      .setPosition(enemy.x + dx * offset, enemy.y + dy * offset).setRotation(angle);
    if (wave) {
      for (const [width, color, alpha] of [[28, 0xef18ff, 0.25], [13, 0xff4fd1, 1], [5, 0xfffaff, 1]]) {
        sprite.lineStyle(width, color, alpha).beginPath().arc(-26, 0, 30, -1.22, 1.22).strokePath();
      }
    } else {
      sprite.fillStyle(0xff7900, 0.45).fillEllipse(-6, 0, 42, 14)
        .fillStyle(0xffe554).fillRoundedRect(-14, -4, 24, 8, 4)
        .fillStyle(0xffffff).fillCircle(6, 0, 3);
    }
    const speed = wave ? 370 : 545;
    this.shots.push({ sprite, vx: dx * speed, vy: dy * speed, life: 2100, radius: wave ? 56 : 37 });
  }

  private updateShots(delta: number, player: Player, live: boolean): void {
    this.shots = this.shots.filter(shot => {
      const { sprite, vx, vy, radius } = shot;
      shot.life -= delta;
      if (live && shot.life > 0) {
        sprite.x += vx * delta / 1000;
        sprite.y += vy * delta / 1000;
        if (Math.hypot(sprite.x - player.x, sprite.y - player.y) > radius) return true;
        player.takeDamage(1, vx < 0 ? -1 : 1);
      }
      sprite.destroy();
      return false;
    });
  }

  private impact(x: number, y: number, blocked: boolean, heavy: boolean): void {
    const color = blocked ? 0x66deff : heavy ? 0xff913a : 0xfff099;
    const flash = this.scene.add.graphics().setDepth(850);
    flash.lineStyle(heavy ? 6 : 3, color);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const length = heavy ? 68 : 42;
      flash.lineBetween(x + dx * 15, y + dy * 15, x + dx * length, y + dy * length);
    }
    this.scene.time.delayedCall(130, () => flash.destroy());
    if (!blocked) {
      this.scene.events.emit('impact');
      this.freezeMs = heavy ? 75 : 35;
      this.scene.cameras.main.shake(100, heavy ? 0.004 : 0.0015);
    }
  }
}
