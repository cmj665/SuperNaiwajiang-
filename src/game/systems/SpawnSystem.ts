import Phaser from 'phaser';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Boss } from '../entities/Boss';
import { GAME_WIDTH, GAME_HEIGHT } from '../constants/GameConstants';
import { ROAD_TOP, STREET_WIDTH } from '../scenes/Street';
import { addText } from '../ui/text';

const prisonWaves = [
  ['prisoner', 'prisoner'],
  ['guard'],
  ['prisoner', 'prisoner', 'guard'],
  ['guard', 'prisoner', 'guard'],
  ['prisoner', 'guard', 'prisoner', 'guard'],
] as const;
export const WAVE_COUNT = prisonWaves.length;
export const levels = [
  { title: '第一关', name: '监狱犯人', boss: 'prisoner', tint: 0, waves: prisonWaves, mob: '敌人' },
  { title: '第二关', name: '牛来', boss: 'bull', tint: 0x44166e, mob: '草地牛',
    waves: [
      ['cow', 'cow'], ['cow', 'gunner'],
      ['cow', 'gunner', 'cow'], ['gunner', 'cow', 'gunner'],
      ['cow', 'gunner', 'cow', 'gunner'],
    ] },
  { title: '第三关', name: '肥嘟嘟', boss: 'feidu', tint: 0x006785, mob: '露比',
    waves: [
      ['ruby', 'caster'], ['ruby', 'ruby', 'caster'],
      ['caster', 'ruby', 'caster'], ['ruby', 'caster', 'ruby', 'ruby'],
      ['ruby', 'caster', 'ruby', 'caster'],
    ] },
] as const;

export class SpawnSystem {
  private enemies: Enemy[] = [];
  private wave = 0;
  private levelIndex = 0;
  private arenaTint?: Phaser.GameObjects.Rectangle;

  public get mobName(): string { return levels[this.levelIndex].mob; }
  public get levelTitle(): string { return levels[this.levelIndex].title; }
  public get nextLevelTitle(): string | undefined { return levels[this.levelIndex + 1]?.title; }
  private area = 0;
  private delay = 0;
  private gate: Phaser.GameObjects.Container;
  private supplies: { kind: 'health' | 'energy'; box: Phaser.GameObjects.Container }[] = [];
  private readonly hint: Phaser.GameObjects.Text;
  public boss?: Boss;
  public traveling = false;

  public constructor(private readonly scene: Phaser.Scene, private readonly player: Player, startLevel = 0) {
    const wall = scene.add.rectangle(0, 0, 12, 390, 0xff755d, 0.75);
    const sign = addText(scene, -20, -135, '封锁', {
      fontSize: '19px', color: '#fff', backgroundColor: '#a2363b',
    }).setOrigin(1, 0.5);
    this.gate = scene.add.container(0, 525, [wall, sign]).setDepth(5);
    this.hint = addText(scene, 0, 0, '', {
      fontSize: '18px', color: '#ffffff', backgroundColor: '#162338', padding: { x: 10, y: 6 },
    }).setOrigin(0.5).setDepth(860).setVisible(false);
    this.levelIndex = startLevel;
    this.startLevel();
  }

  private enterArea(): void {
    for (const supply of this.supplies) supply.box.destroy();
    this.supplies = [];
    this.hint.setVisible(false);
    this.traveling = false;
    const left = this.area * GAME_WIDTH;
    this.scene.physics.world.setBounds(left, ROAD_TOP, GAME_WIDTH, GAME_HEIGHT - ROAD_TOP);
    this.gate.setPosition(left + GAME_WIDTH - 8, 525).setVisible(this.area < 2);
    if (this.area === 1) {
      this.addSupply('health', left + 450);
      this.addSupply('energy', left + 670);
    }
    this.spawnNextWave();
  }

  private addSupply(kind: 'health' | 'energy', x: number): void {
    const health = kind === 'health';
    const color = health ? 0xc63e4b : 0x2179d0;
    const handle = this.scene.add.rectangle(0, -23, 24, 12).setStrokeStyle(4, 0xf7faff);
    const body = this.scene.add.rectangle(0, 0, 58, 42, color).setStrokeStyle(3, 0xf7faff);
    const mark = addText(this.scene, 0, 0, health ? '+' : '能', {
      fontSize: health ? '36px' : '23px', fontStyle: 'bold', color: '#ffffff',
    }).setOrigin(0.5);
    const box = this.scene.add.container(x, 570, [handle, body, mark]).setDepth(4);
    this.supplies.push({ kind, box });
  }

  private updateSupplies(pressed: boolean): void {
    this.hint.setVisible(false);
    if (this.player.isJumping()) return;
    const supply = this.supplies.find(({ box }) =>
      Math.hypot(this.player.x - box.x, this.player.y - box.y) <= 90);
    if (!supply) return;
    const { kind, box } = supply;
    const health = kind === 'health';
    const name = health ? '生命' : '能量';
    const full = health ? this.player.getHealth() >= this.player.getMaxHealth()
      : this.player.getSkillEnergy() >= this.player.getMaxSkillEnergy();
    if (full || !pressed) {
      this.hint.setPosition(box.x, box.y - 108).setVisible(true)
        .setText(full ? name + '已满' : 'E 拾取 · ' + name + (health ? ' +4' : ' +50'));
      return;
    }
    const amount = this.player.restore(kind);
    box.destroy();
    this.supplies.splice(this.supplies.indexOf(supply), 1);
    this.scene.events.emit('pickup', name + ' +' + Math.ceil(amount));
  }

  public update(delta: number, pickupPressed = false): void {
    this.updateSupplies(pickupPressed);
    if (this.traveling) {
      if (this.player.x >= (this.area + 1) * GAME_WIDTH + 250) {
        this.area++;
        this.enterArea();
      }
      return;
    }
    if (this.boss) {
      if (this.boss.health > 0) this.boss.update(delta, this.player);
      return;
    }
    this.enemies = this.enemies.filter(enemy => enemy.active);
    for (const enemy of this.enemies) enemy.update(delta, this.player.x, this.player.y);
    if (this.enemies.length) return;
    if (this.wave === 2 || this.wave === 4) {
      this.traveling = true;
      this.gate.setVisible(false);
      this.scene.physics.world.setBounds(
        this.area * GAME_WIDTH, ROAD_TOP, GAME_WIDTH * 2, GAME_HEIGHT - ROAD_TOP,
      );
      return;
    }
    this.delay += delta;
    if (this.delay < 1050) return;
    this.delay = 0;
    if (this.wave === WAVE_COUNT) this.boss = new Boss(this.scene, levels[this.levelIndex].boss);
    else this.spawnNextWave();
  }

  public getEnemies(): Enemy[] { return this.enemies.filter(enemy => enemy.getHealth() > 0); }
  public getWave(): number { return this.wave; }
  public isCleared(): boolean { return this.boss?.health === 0; }

  public advanceLevel(): void {
    if (!this.boss || this.boss.health > 0 || !this.nextLevelTitle) return;
    this.boss.destroy();
    this.levelIndex++;
    this.scene.registry.set('levelIndex', this.levelIndex);
    this.boss = undefined;
    if (this.levelIndex === 1) this.player.resetHealthAndCooldowns();
    this.player.body!.reset(255, 505);
    this.scene.cameras.main.setScroll(0, 0);
    this.startLevel();
  }

  private startLevel(): void {
    this.wave = this.area = this.delay = 0;
    this.arenaTint?.destroy();
    const tint = levels[this.levelIndex].tint;
    if (tint) {
      this.arenaTint = this.scene.add.rectangle(STREET_WIDTH / 2, 410, STREET_WIDTH, 620, tint, 0.28).setDepth(-1);
    }
    this.enterArea();
    if (this.levelIndex === 2) {
      this.addSupply('health', 420);
      this.addSupply('energy', 640);
    }
  }

  private spawnNextWave(): void {
    const group = levels[this.levelIndex].waves[this.wave++];
    const left = this.area * GAME_WIDTH;
    group.forEach((variant, index) => {
      const x = left + (this.player.x - left > 700 ? 180 : 940) + (index % 2) * 145;
      const enemy = new Enemy(this.scene, x, 445 + Math.floor(index / 2) * 165, variant, index * 220);
      this.enemies.push(enemy);
    });
  }
}
