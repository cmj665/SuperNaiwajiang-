import Phaser from 'phaser';
import { Player } from './Player';
import { GAME_WIDTH } from '../constants/GameConstants';
import { STREET_WIDTH } from '../scenes/Street';
import { addText } from '../ui/text';

const left = STREET_WIDTH - GAME_WIDTH;
const recoveryMs = { prisoner: 550, bull: 450, feidu: 260 };
const moves = {
  prisoner: ['charge', 'slam'],
  bull: ['charge', 'slam', 'roar'],
  feidu: ['taunt', 'waves', 'gun'],
} as const;
type Kind = keyof typeof moves;
type Move = typeof moves[Kind][number];
type Shot = { image: Phaser.GameObjects.Graphics; vx: number; vy: number; wave: boolean };

export class Boss {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly warning: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private phase: Move | 'rest' | 'rush' | 'chase' | 'bash' | 'followUp' = 'rest';
  private remaining = 1050;
  private turn = 0;
  private targetX = 0;
  private targetY = 0;
  private direction: -1 | 1 = -1;
  private hit = false;
  private shots: Shot[] = [];
  public readonly maxHealth: number;
  public health: number;
  public readonly name: string;

  public constructor(private readonly scene: Phaser.Scene, public readonly kind: Kind = 'prisoner') {
    this.name = { prisoner: '监狱犯人', bull: '牛来', feidu: '肥嘟嘟' }[kind];
    this.maxHealth = kind === 'prisoner' ? 18 : 24;
    this.health = this.maxHealth;
    if (kind === 'feidu') this.remaining = 350;
    this.sprite = scene.add.image(STREET_WIDTH - 245, 505,
      kind === 'prisoner' ? 'enemy-prisoner-idle' : kind, 0);
    this.pose(0, 'idle');
    this.warning = scene.add.graphics().setDepth(2);
    this.label = addText(scene, this.x, 360, this.name, {
      fontSize: '20px', color: '#fff4b2', backgroundColor: '#242337', padding: { x: 8, y: 4 },
    }).setOrigin(0.5).setDepth(850);
  }

  public getHealth(): number { return this.health; }
  public get x(): number { return this.sprite.x; }
  public get y(): number { return this.sprite.y; }

  private pose(frame: number, prisoner = 'idle'): void {
    if (this.kind === 'prisoner') {
      this.sprite.setTexture('enemy-prisoner-' + prisoner).setDisplaySize(166, 224);
    } else {
      this.sprite.setFrame(frame).setDisplaySize(230, 230);
    }
  }

  public stun(): void {
    if (!this.health) return;
    if (this.phase === 'slam' && this.kind === 'bull') this.sprite.y = this.targetY;
    this.warning.clear();
    this.scene.events.emit('stopVoice');
    this.recover();
    this.remaining = 900;
    this.label.setText('定身！');
  }

  public takeDamage(amount: number): void {
    if (!this.health) return;
    this.health = Math.max(0, this.health - amount);
    if (!this.health) {
      this.clearEffects();
      this.label.setVisible(false);
      this.pose(5, 'death');
      if (this.kind === 'prisoner') this.sprite.setDisplaySize(190, 112);
      this.scene.events.emit('defeated');
    }
  }

  private clearEffects(): void {
    this.warning.clear();
    for (const shot of this.shots) shot.image.destroy();
    this.shots = [];
    this.scene.events.emit('stopVoice');
  }

  public destroy(): void {
    this.clearEffects();
    this.sprite.destroy();
    this.label.destroy();
    this.warning.destroy();
  }

  public update(delta: number, player: Player): void {
    if (!this.health) return;
    this.moveShots(delta, player);
    this.sprite.setDepth(this.y);
    this.label.setPosition(Phaser.Math.Clamp(this.x, left + 165, STREET_WIDTH - 165),
      Math.max(190, this.y - this.sprite.displayHeight / 2 - 22));
    this.remaining -= delta;
    if (this.phase === 'followUp') {
      if (this.remaining <= 0) this.prepare(player);
      return;
    }
    if (this.phase === 'chase' || this.phase === 'bash') {
      this.closeCombat(delta, player);
      return;
    }
    if (this.phase === 'rest') {
      if (this.kind === 'feidu' && this.remaining <= 0) {
        this.phase = 'chase';
        this.remaining = 850;
        this.pose(0);
        this.label.setText('');
        return;
      }
      if (this.kind === 'bull' && this.sprite.displayWidth > 230) {
        const size = 230 + 155 * Phaser.Math.Clamp(1 - (recoveryMs.bull - this.remaining) / 250, 0, 1);
        this.sprite.setDisplaySize(size, size);
      }
      if (this.remaining <= 0) this.prepare(player);
      return;
    }
    if (this.phase === 'rush') {
      const distance = Math.abs(this.targetX - this.x);
      const speed = this.kind === 'bull' ? 1.65 : 0.85;
      const step = Math.min(distance, delta * speed);
      const before = this.x;
      this.sprite.x += this.direction * step;
      const crossing = player.x >= Math.min(before, this.x) - 85 && player.x <= Math.max(before, this.x) + 85;
      if (!this.hit && crossing && Math.abs(player.y - this.y) <= 68) {
        this.hit = true;
        player.takeDamage(2, this.direction);
      }
      if (step >= distance) this.recover();
      return;
    }
    if (this.phase === 'slam' && this.kind === 'bull') {
      const size = 230 + 155 * Phaser.Math.Clamp(1 - this.remaining / 1000, 0, 1);
      this.sprite.setDisplaySize(size, size);
      this.sprite.y = this.targetY - 150 * Math.sin(Math.PI * Math.max(0, this.remaining) / 1250);
    }
    if (this.remaining > 0) return;
    this.warning.clear();
    if (this.phase === 'charge') {
      this.phase = 'rush';
      this.pose(1, 'attack-2');
      this.label.setText('冲撞');
      return;
    }
    if (this.phase === 'waves' || this.phase === 'gun') {
      this.fire(this.phase === 'waves', player);
    } else {
      const slam = this.phase === 'slam';
      const roar = this.phase === 'roar';
      const [rx, ry] = this.radius();
      if (Math.hypot((player.x - this.targetX) / rx, (player.y - this.targetY) / ry) <= 1) {
        const damage = this.phase === 'taunt' ? 4 : roar ? 5 : slam && this.kind === 'bull' ? 3 : 2;
        player.takeDamage(damage, player.x < this.targetX ? -1 : 1);
      }
      this.scene.cameras.main.shake(150, roar ? 0.009 : 0.005);
      if (slam && this.kind === 'bull') {
        this.sprite.setFrame(3);
        this.sprite.y = this.targetY;
      }
    }
    const landed = this.phase === 'slam' && this.kind === 'bull';
    this.recover();
    if (landed) this.sprite.setDisplaySize(385, 385);
  }

  private closeCombat(delta: number, player: Player): void {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    if (this.phase === 'bash') {
      // Lock the direction at wind-up so the player can sidestep the hit.
      const step = Math.min(delta, Math.max(0, 130 - this.remaining));
      this.sprite.x = Phaser.Math.Clamp(this.x + this.direction * step * 0.54, left + 75, STREET_WIDTH - 75);
      if (this.remaining > 0) return;
      this.warning.clear();
      const forward = (player.x - this.x) * this.direction;
      if (forward >= -85 && forward <= 135 && Math.abs(dy) <= 68) {
        player.takeDamage(2, this.direction);
      }
      this.phase = 'followUp';
      this.remaining = 330;
      this.label.setText('');
      return;
    }

    this.direction = dx < 0 ? -1 : 1;
    this.sprite.setFlipX(this.direction > 0);
    if (Math.abs(dx) < 157 && Math.abs(dy) < 59) {
      this.phase = 'bash';
      this.remaining = 310;
      this.label.setText('肩撞！');
      const start = this.direction < 0 ? this.x - 205 : this.x - 15;
      this.warning.fillStyle(0xffad39, 0.38).fillRect(start, this.y - 68, 220, 136);
      return;
    }
    if (this.remaining <= 0) {
      this.prepare(player);
      return;
    }
    const distance = Math.hypot(dx, dy);
    const step = Math.min(distance, delta * 0.34);
    this.sprite.x = Phaser.Math.Clamp(this.x + dx / distance * step, left + 75, STREET_WIDTH - 75);
    this.sprite.y = Phaser.Math.Clamp(this.y + dy / distance * step, 390, 650);
  }

  private radius(): [number, number] {
    if (this.phase === 'roar') return [510, 275];
    if (this.phase === 'taunt') return [355, 200];
    return this.kind === 'bull' ? [230, 145] : [170, 110];
  }

  private prepare(player: Player): void {
    const pattern = moves[this.kind];
    this.phase = pattern[this.turn++ % pattern.length];
    if (this.phase === 'taunt' && Math.hypot((player.x - this.x) / 355, (player.y - this.y) / 200) > 1) {
      this.phase = 'waves';
      this.turn++;
    }
    this.direction = player.x < this.x ? -1 : 1;
    this.sprite.setFlipX(this.kind === 'prisoner' ? this.direction < 0 : this.direction > 0);
    this.hit = false;
    this.warning.fillStyle(0xff453a, 0.32).lineStyle(3, 0xff7960);
    if (this.phase === 'charge') {
      this.sprite.y = Phaser.Math.Clamp(player.y, 420, 625);
      this.targetX = this.direction < 0 ? left + 80 : STREET_WIDTH - 80;
      const start = Math.min(this.x, this.targetX) - 85;
      const width = Math.abs(this.targetX - this.x) + 170;
      this.warning.fillRect(start, this.y - 68, width, 136).strokeRect(start, this.y - 68, width, 136);
      this.pose(1, 'attack-1');
      this.label.setText(this.kind === 'bull' ? '狂牛突袭 · 快闪！' : '冲撞 · 上下闪避');
      this.remaining = this.kind === 'bull' ? 570 : 950;
      return;
    }
    if (this.phase === 'waves' || this.phase === 'gun') {
      const waves = this.phase === 'waves';
      this.pose(waves ? 2 : 3);
      this.label.setText(waves ? '双重 V 波！' : '八方弹幕！');
      this.remaining = waves ? 540 : 640;
      return;
    }
    if (this.phase === 'slam') {
      this.targetX = player.x;
      this.targetY = player.y;
      if (this.kind === 'bull') {
        this.sprite.x = this.targetX;
        this.sprite.y = this.targetY;
      }
      this.pose(2, 'attack-1');
      this.remaining = 1250;
      this.label.setText(this.kind === 'bull' ? '泰山压顶 · 离开红圈' : '砸地 · 离开红圈');
    } else {
      this.targetX = this.x;
      this.targetY = this.y;
      const roar = this.phase === 'roar';
      this.pose(roar ? 4 : 1);
      this.remaining = roar ? 1450 : 1130;
      const line = roar ? '妈妈！' : '你的胆子真是肥嘟嘟的！';
      this.label.setText(line);
      this.scene.events.emit('bossVoice', line, roar);
    }
    const [rx, ry] = this.radius();
    this.warning.fillEllipse(this.targetX, this.targetY, rx * 2, ry * 2)
      .strokeEllipse(this.targetX, this.targetY, rx * 2, ry * 2);
  }

  private fire(wave: boolean, player: Player): void {
    const aim = Math.atan2(player.y - this.y, player.x - this.x);
    const count = wave ? 2 : 16;
    for (let i = 0; i < count; i++) {
      const angle = wave ? aim : aim + i * Math.PI * 2 / count;
      const speed = wave ? 0.78 : 0.53;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const image = this.scene.add.graphics().setDepth(805);
      if (wave) {
        image.lineStyle(22, 0x38aaff).lineBetween(-48, -84, 0, 0).lineBetween(0, 0, -48, 84);
        image.lineStyle(9, 0xeaffff).lineBetween(-48, -84, 0, 0).lineBetween(0, 0, -48, 84);
        image.setRotation(angle);
      } else {
        image.fillStyle(0xff692d).fillCircle(0, 0, 11).fillStyle(0xffed86).fillCircle(0, 0, 6);
      }
      const offset = wave ? (i ? 55 : -55) : 0;
      image.setPosition(this.x - Math.sin(angle) * offset, this.y + Math.cos(angle) * offset);
      this.shots.push({ image, vx, vy, wave });
    }
  }

  private moveShots(delta: number, player: Player): void {
    this.shots = this.shots.filter(({ image, vx, vy, wave }) => {
      image.x += vx * delta;
      image.y += vy * delta;
      const dx = player.x - image.x;
      const dy = player.y - image.y;
      const along = dx * Math.cos(image.rotation) + dy * Math.sin(image.rotation);
      const across = dy * Math.cos(image.rotation) - dx * Math.sin(image.rotation);
      const hit = wave ? Math.abs(across) < 105 && Math.abs(along + Math.abs(across) * 48 / 84) < 40
        : Math.hypot(dx, dy) < 37;
      if (hit) player.takeDamage(wave ? 3 : 2, vx < 0 ? -1 : 1);
      if (!hit && image.x > left - 120 && image.x < STREET_WIDTH + 120 && image.y > 210 && image.y < 840) return true;
      image.destroy();
      return false;
    });
  }

  private recover(): void {
    this.phase = 'rest';
    this.remaining = recoveryMs[this.kind];
    this.label.setText('硬直 · 反击！');
    this.pose(0, 'idle');
  }
}
