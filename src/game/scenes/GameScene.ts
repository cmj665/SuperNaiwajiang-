import Phaser from 'phaser';
import { Player } from '../entities/Player';
import { InputManager } from '../input/InputManager';
import { GAME_WIDTH, GAME_HEIGHT } from '../constants/GameConstants';
import { CombatSystem } from '../systems/CombatSystem';
import { button } from './button';
import { SpawnSystem, WAVE_COUNT } from '../systems/SpawnSystem';
import { drawStreet, STREET_WIDTH } from './Street';
import { skills, skillSlots, SkillSlot } from '../systems/SkillSystem';
import { PlayerState } from '../states/PlayerState';
import { addText } from '../ui/text';
import { TouchControls, isTouchLayout } from '../ui/TouchControls';

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private inputManager!: InputManager;
  private waveText!: Phaser.GameObjects.Text;
  private hudGraphics!: Phaser.GameObjects.Graphics;
  private hudValueText!: Phaser.GameObjects.Text;
  private spawnSystem!: SpawnSystem;
  private combatSystem!: CombatSystem;
  private overlay?: Phaser.GameObjects.Container;
  private playButtons: Phaser.GameObjects.Container[] = [];
  private mode: 'playing' | 'paused' | 'stopping' | 'won' | 'lost' = 'playing';
  private elapsed = 0;
  private fallingMs = 0;
  private defeated = 0;
  private kickIcon!: Phaser.GameObjects.Image;
  private kickLabel!: Phaser.GameObjects.Text;
  private skillLabels = new Map<SkillSlot, Phaser.GameObjects.Text>();
  private bossBar!: Phaser.GameObjects.Graphics;
  private bossTitle!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private touchControls?: TouchControls;
  private orientationPaused = false;
  private actionCardObjects: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image | Phaser.GameObjects.Text)[] = [];

  public constructor() { super('GameScene'); }

  public create(): void {
    this.mode = 'playing';
    this.elapsed = 0;
    this.fallingMs = 0;
    this.overlay = undefined;
    this.orientationPaused = false;
    this.actionCardObjects = [];
    this.time.paused = false;
    this.physics.world.resume();
    this.defeated = 0;
    drawStreet(this);
    this.bossBar = this.add.graphics().setDepth(920).setScrollFactor(0);
    this.bossTitle = addText(this, 640, 115, '街区首领', {
      fontSize: '20px', color: '#fff', backgroundColor: '#192132',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(921).setVisible(false);
    this.prompt = addText(this, 1080, 185, '向右前进 →', {
      fontSize: '32px', color: '#ffdc62', backgroundColor: '#152233', padding: { x: 16, y: 8 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(920).setVisible(false);
    for (const cue of ['swing', 'impact', 'hurt', 'pickup', 'victory']) {
      if (!this.cache.audio.exists(cue)) continue;
      const play = () => this.sound.play(cue);
      this.events.on(cue, play);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(cue, play));
    }
    this.events.on('bossVoice', this.speak, this);
    this.events.on('stopVoice', this.stopVoice, this);
    this.events.on('defeated', this.countDefeat, this);
    this.events.on('hurt', this.onHurt, this);
    this.events.on('pickup', this.onPickup, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopVoice();
      this.events.off('bossVoice', this.speak, this);
      this.events.off('stopVoice', this.stopVoice, this);
      this.events.off('defeated', this.countDefeat, this);
      this.events.off('hurt', this.onHurt, this);
      this.events.off('pickup', this.onPickup, this);
    });
    this.add.rectangle(640, 50, GAME_WIDTH, 100, 0x18212b).setDepth(900).setScrollFactor(0);
    this.waveText = addText(this, 24, 18, '', { fontSize: '24px', color: '#ffe66d' }).setDepth(910).setScrollFactor(0);
    addText(this, 24, 58, isTouchLayout()
      ? '左摇杆移动 · 跳 = 跳跃 · 取 = 拾取 · 右侧按钮出招'
      : 'WASD / 方向键移动 · 空格跳跃 · E 拾取 · J 踢击', {
      fontSize: '17px', color: '#dceafa',
    }).setDepth(910).setScrollFactor(0);
    this.playButtons = [
      button(this, 610, 50, '暂停 Esc', () => this.show('paused'), 120).setDepth(915),
      button(this, 748, 50, '停止', () => this.show('stopping'), 110).setDepth(915),
    ];
    this.input.keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (this.mode === 'playing') this.show('paused');
      else if (this.mode === 'paused') this.resume();
      else if (this.mode === 'stopping') this.show('paused');
    });
    const pauseOnBlur = () => {
      if (this.mode === 'playing') this.show('paused');
    };
    this.game.events.on(Phaser.Core.Events.BLUR, pauseOnBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, pauseOnBlur);
    });
    addText(this, 884, 20, '生命', { fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setDepth(910).setScrollFactor(0);
    addText(this, 884, 62, '能量', { fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setDepth(910).setScrollFactor(0);
    this.hudGraphics = this.add.graphics().setDepth(910).setScrollFactor(0);
    this.hudValueText = addText(this, 1218, 61, '', { fontSize: '15px', color: '#d9efff' })
      .setOrigin(1, 0)
      .setDepth(911).setScrollFactor(0);
    this.inputManager = new InputManager(this);
    const levelIndex = this.registry.get('levelIndex') ?? 0;
    this.player = new Player(this, 255, 505, this.inputManager);
    this.combatSystem = new CombatSystem(this);
    this.spawnSystem = new SpawnSystem(this, this.player, levelIndex);
    const icons = {
      1: ['fight', 1], 2: ['special', 5], 3: ['special', 3], 4: ['expressions', 5],
    } as const;
    this.kickLabel = this.addActionCard(208, 'J  踢击 / 滑铲', 'fight', 4);
    this.skillLabels.clear();
    for (const slot of skillSlots) {
      const skill = skills[slot];
      const [texture, frame] = icons[slot];
      const title = slot === 1 ? 'K  拳击 / 冲拳' : skill.key + '  ' + skill.name;
      const label = this.addActionCard(208 + slot * 216, title, texture, frame);
      this.skillLabels.set(slot, label);
    }
    this.updateHud();
    this.cameras.main.setBounds(0, 0, STREET_WIDTH, GAME_HEIGHT);
    this.cameras.main.setScroll(0, 0);
    this.cameras.main.setPosition(0, 0);
    this.touchControls = new TouchControls(this.inputManager, landscape => this.onOrientationChange(landscape));
    if (this.touchControls.enabled) {
      for (const object of this.actionCardObjects) object.setVisible(false);
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.touchControls?.destroy();
      this.touchControls = undefined;
    });
    this.touchControls.checkOrientation();
  }

  private addActionCard(x: number, title: string, texture: string, frame?: number | string): Phaser.GameObjects.Text {
    const background = this.add.rectangle(x, 670, 204, 68, 0x142034, 0.95)
      .setStrokeStyle(2, 0x607995).setScrollFactor(0).setDepth(910);
    const icon = this.add.image(x - 70, 670, texture, frame).setScrollFactor(0).setDepth(911);
    if (x === 208) this.kickIcon = icon;
    icon.setScale(48 / Math.max(icon.width, icon.height));
    const titleText = addText(this, x - 38, 644, title, {
      color: '#ffe17d', fontSize: '18px', fontStyle: 'bold',
    }).setScrollFactor(0).setDepth(911);
    const statusText = addText(this, x - 38, 672, '', { fontSize: '16px' }).setScrollFactor(0).setDepth(911);
    this.actionCardObjects.push(background, icon, titleText, statusText);
    return statusText;
  }

  private voice?: SpeechSynthesisUtterance;
  private bellow?: OscillatorNode;

  private stopVoice(): void {
    this.bellow?.stop();
    this.bellow = undefined;
    if (this.voice) window.speechSynthesis.cancel();
    this.voice = undefined;
  }

  private speak(line: string, roar: boolean): void {
    this.stopVoice();
    if (roar && 'context' in this.sound && this.sound.context) {
      const audio = this.sound.context as AudioContext;
      const start = audio.currentTime;
      const source = audio.createOscillator();
      const gain = audio.createGain();
      const filter = audio.createBiquadFilter();
      source.type = 'sawtooth';
      filter.frequency.value = 430;
      filter.Q.value = 3;
      source.frequency.setValueAtTime(92, start);
      source.frequency.linearRampToValueAtTime(138, start + 0.32);
      source.frequency.linearRampToValueAtTime(79, start + 1.35);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.18);
      gain.gain.linearRampToValueAtTime(0, start + 1.4);
      source.connect(filter).connect(gain).connect(audio.destination);
      source.start();
      source.stop(start + 1.4);
      this.bellow = source;
      source.onended = () => {
        if (this.bellow === source) this.bellow = undefined;
      };
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const voice = new SpeechSynthesisUtterance(roar ? '妈——妈！' : line);
    voice.lang = 'zh-CN';
    voice.rate = roar ? 0.62 : 1.16;
    voice.pitch = roar ? 0.48 : 1.45;
    voice.onend = voice.onerror = () => {
      if (this.voice === voice) this.voice = undefined;
    };
    this.voice = voice;
    window.speechSynthesis.speak(voice);
  }

  private countDefeat(): void {
    this.defeated++;
  }

  private onHurt(): void {
    this.cameras.main.shake(115, 0.004);
  }

  private onPickup(message: string): void {
    const text = addText(this, this.player.x, this.player.y - 100, message, {
      color: '#75ff9d', fontSize: '24px', backgroundColor: '#192132',
    }).setOrigin(0.5).setDepth(850);
    this.time.delayedCall(850, () => text.destroy());
  }

  public update(time: number, delta: number): void {
    if (this.mode !== 'playing') return;
    if (this.fallingMs > 0) {
      this.fallingMs -= delta;
      if (this.fallingMs <= 0) this.show('lost');
      else if (this.fallingMs <= 380) this.player.setTexture('expressions', 'fallen');
      else if (this.fallingMs <= 600) this.player.setTexture('special', 2);
      return;
    }
    if (this.combatSystem.freezeMs > 0) {
      this.combatSystem.freezeMs -= delta;
      if (this.combatSystem.freezeMs <= 0) {
        this.physics.world.resume();
        this.time.paused = false;
      }
      return;
    }
    this.elapsed += delta;
    this.player.update(delta, time);
    this.player.setDepth(this.player.y);
    this.spawnSystem.update(delta, this.inputManager.pickupPressed());
    this.combatSystem.update(delta, this.player, this.spawnSystem);
    const bounds = this.physics.world.bounds;
    const desiredX = this.spawnSystem.traveling ? this.player.x - 480 : bounds.left;
    const camera = this.cameras.main;
    const target = Phaser.Math.Clamp(desiredX, bounds.left, bounds.right - GAME_WIDTH);
    camera.scrollX += (target - camera.scrollX) * Math.min(1, delta / 85);
    this.updateHud();
    this.touchControls?.update(delta, this.player);
    if (this.player.getState() === PlayerState.DEAD) {
      this.fallingMs = 760;
      this.physics.world.pause();
      this.time.paused = true;
    }
    else if (this.spawnSystem.isCleared()) this.show('won');
    else if (this.combatSystem.freezeMs > 0) {
      this.physics.world.pause();
      this.time.paused = true;
    }
  }

  private onOrientationChange(landscape: boolean): void {
    if (!landscape && this.mode === 'playing') {
      this.orientationPaused = true;
      this.show('paused');
    } else if (landscape && this.orientationPaused) {
      this.orientationPaused = false;
      if (this.mode === 'paused') this.resume();
    }
  }

  private resume(): void {
    this.overlay?.destroy();
    this.overlay = undefined;
    for (const control of this.playButtons) control.setVisible(true);
    this.inputManager.reset();
    this.mode = 'playing';
    this.touchControls?.setPlaying(true);
    if (this.fallingMs > 0) return;
    this.combatSystem.freezeMs = 0;
    this.time.paused = false;
    this.physics.world.resume();
  }

  private show(mode: Exclude<GameScene['mode'], 'playing'>): void {
    this.mode = mode;
    this.touchControls?.setPlaying(false);
    this.stopVoice();
    if (mode === 'won') this.events.emit('victory');
    this.cameras.main.shakeEffect.reset();
    this.physics.world.pause();
    this.time.paused = true;
    this.overlay?.destroy();
    for (const control of this.playButtons) control.setVisible(false);
    const shade = this.add.rectangle(640, 360, GAME_WIDTH, GAME_HEIGHT, 0x05080c, 0.82);
    const nextLevel = this.spawnSystem.nextLevelTitle;
    const victoryTitle = nextLevel ? this.spawnSystem.levelTitle + '通过' : '通关成功';
    const title = { paused: '游戏暂停', stopping: '停止本局？', won: victoryTitle, lost: '游戏结束' }[mode];
    const won = mode === 'won';
    const heading = addText(this, 640, won ? 105 : 252, title, {
      fontSize: '54px', color: '#ffdb67', fontStyle: 'bold',
    }).setOrigin(0.5);
    const detail = mode === 'stopping'
      ? '本局进度将清空，返回主菜单'
      : `用时 ${Math.floor(this.elapsed / 1000)} 秒    ·    击败 ${this.defeated} 人    ·    生命 ${this.player.getHealth()} / ${this.player.getMaxHealth()}`;
    const summary = addText(this, 640, won ? 490 : 340, detail, {
      fontSize: '23px', color: '#ffffff',
    }).setOrigin(0.5);
    this.overlay = this.add.container(0, 0, [shade, heading, summary]).setDepth(1000).setScrollFactor(0);
    if (won) this.celebrate();
    // Keep clickable controls in screen space, outside the scrolling container hierarchy.
    const overlay = this.overlay;
    const addAction = (x: number, label: string, action: () => void) => {
      const control = button(this, x, won ? 574 : 440, label, action).setDepth(1001);
      overlay.once(Phaser.GameObjects.Events.DESTROY, () => control.destroy());
    };
    const menu = () => this.scene.start('MenuScene');
    if (mode === 'paused') {
      addAction(520, '继续游戏', () => this.resume());
      addAction(760, '停止本局', () => this.show('stopping'));
    } else if (mode === 'stopping') {
      addAction(520, '取消', () => this.show('paused'));
      addAction(760, '确认停止', menu);
    } else if (won && nextLevel) {
      addAction(400, '进入' + nextLevel, () => {
        this.spawnSystem.advanceLevel();
        this.resume();
        this.updateHud();
      });
      addAction(640, '重玩本关', () => this.scene.restart());
      addAction(880, '返回主菜单', menu);
    } else {
      addAction(520, '再来一局', () => this.scene.restart());
      addAction(760, '返回主菜单', menu);
    }
    this.overlay.setScrollFactor(0, 0, true);
  }

  private celebrate(): void {
    const hero = this.add.sprite(640, 305, 'expressions', 0).setDisplaySize(260, 260);
    this.overlay?.add(hero);
    hero.anims.create({
      key: 'belly-laugh',
      frames: [0, 1, 0, 1, 0, 2, 'fallen'].map(frame => ({ key: 'expressions', frame })),
      frameRate: 4,
    });
    hero.play('belly-laugh');
  }

  private updateHud(): void {
    const remaining = this.spawnSystem.getEnemies().length;
    const boss = this.spawnSystem.boss;
    this.prompt.setVisible(this.spawnSystem.traveling);
    this.bossTitle.setVisible(!!boss);
    this.bossBar.clear();
    if (boss) {
      this.bossBar.fillStyle(0x172235).fillRect(385, 137, 510, 17);
      this.bossBar.fillStyle(0xff624c).fillRect(388, 140, 504 * boss.health / boss.maxHealth, 11);
    }
    if (boss) {
      const { levelTitle } = this.spawnSystem;
      this.bossTitle.setText(boss.name + '   ' + boss.health + ' / ' + boss.maxHealth);
      this.waveText.setText(levelTitle + (boss.health ? '  ·  ' + boss.name : '通过'));
    } else {
      const status = remaining ? `剩余${this.spawnSystem.mobName} ${remaining}` : '本波清空';
      this.waveText.setText(`${this.spawnSystem.levelTitle}  ·  ${this.spawnSystem.getWave()} / ${WAVE_COUNT} 波    ·    ${status}`);
    }
    const startX = 940;
    const healthY = 24;
    const segmentWidth = 24;
    const segmentHeight = 22;
    const segmentGap = 4;
    const skillY = 66;
    const skillWidth = 278;
    const skillHeight = 18;
    const health = this.player.getHealth();
    const maxHealth = this.player.getMaxHealth();
    const energy = this.player.getSkillEnergy();
    const maxEnergy = this.player.getMaxSkillEnergy();

    const power = this.player.getStrikeDamage();
    const damageText = power + ' 点伤害';
    const color = power === 3 ? '#ffac61' : '#cbf8ff';
    const sliding = power > 1;
    this.kickIcon.setTexture(sliding ? 'slide' : 'fight', sliding ? 'extended' : 4);
    this.kickLabel.setText((sliding ? '滑铲' : '踢击') + ' · ' + damageText).setColor(color);
    for (const [slot, label] of this.skillLabels) {
      if (slot === 1) {
        label.setText(damageText).setColor(color);
        continue;
      }
      const skill = skills[slot];
      const cooldown = this.player.cooldown(slot);
      const ready = energy >= skill.cost && !cooldown;
      const status = cooldown ? '冷却 ' + (cooldown / 1000).toFixed(1) + ' 秒'
        : ready ? (skill.cost ? skill.cost + ' 能量' : '可使用') : '能量不足';
      label.setText(status).setColor(ready ? '#cbf8ff' : '#ffaf96');
    }
    this.hudGraphics.clear();
    for (let index = 0; index < maxHealth; index += 1) {
      const x = startX + index * (segmentWidth + segmentGap);
      this.hudGraphics.fillStyle(0x151b22, 0.95).fillRect(x, healthY, segmentWidth, segmentHeight);
      const fill = Phaser.Math.Clamp(health - index, 0, 1);
      if (fill > 0) {
        this.hudGraphics.fillStyle(0xeb5757, 1).fillRect(x + 2, healthY + 2, (segmentWidth - 4) * fill, segmentHeight - 4);
      }
      this.hudGraphics.lineStyle(1, 0xffffff, 0.55).strokeRect(x, healthY, segmentWidth, segmentHeight);
    }

    this.hudGraphics.fillStyle(0x151b22, 0.95).fillRect(startX, skillY, skillWidth, skillHeight);
    this.hudGraphics.fillStyle(0x2f80ed, 1).fillRect(
      startX + 2,
      skillY + 2,
      (skillWidth - 4) * (energy / maxEnergy),
      skillHeight - 4,
    );
    this.hudGraphics.lineStyle(2, 0xffffff, 0.65).strokeRect(startX, skillY, skillWidth, skillHeight);
    this.hudValueText.setText(`${Math.floor(energy)}/${maxEnergy}`);
  }
}
