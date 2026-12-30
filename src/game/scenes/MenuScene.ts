import Phaser from 'phaser'
import { button } from './button'
import { levels, WAVE_COUNT } from '../systems/SpawnSystem'
import { addText } from '../ui/text'
import { isTouchLayout } from '../ui/TouchControls'

export class MenuScene extends Phaser.Scene {
  public constructor() { super('MenuScene') }

  public create(): void {
    this.add.image(640, 195, 'vertical', 0).setDisplaySize(205, 205)
    addText(this, 640, 47, '无敌奶蛙酱', {
      fontSize: '56px', color: '#ffe66d', fontStyle: 'bold',
    }).setOrigin(0.5)
    const stages = levels.map((level, index) => {
      const x = 320 + index * 320
      const card = this.add.rectangle(x, 367, 298, 100, 0x223446)
        .setInteractive({ useHandCursor: true })
      const first = index === 0
      const portrait = this.add.image(x - 94, 367, first ? 'enemy-prisoner-idle' : level.boss, 0)
      portrait.setScale(82 / portrait.height)
      const label = addText(this, x - 38, 333, level.title, { fontSize: '18px' })
      addText(this, x - 38, 366, level.name, { fontSize: '24px', fontStyle: 'bold' })
      card.on('pointerdown', () => selectLevel(index))
      return { card, label }
    })
    const selectLevel = (index: number) => {
      this.registry.set('levelIndex', index)
      stages.forEach(({ card, label }, i) => {
        const active = i === index
        card.setStrokeStyle(active ? 3 : 1, active ? 0xffd357 : 0x607995)
        label.setColor(active ? '#ffdc62' : '#dceafa')
      })
    }
    selectLevel(this.registry.get('levelIndex') ?? 0)
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const index = Number(event.key) - 1
      if (levels[index]) selectLevel(index)
    })
    const start = () => this.scene.start('GameScene')
    button(this, 640, 468, '开始游戏', start)
    this.input.keyboard?.once('keydown-ENTER', start)
    const instructions = isTouchLayout() ? [
      `点选关卡 · 每关清完 ${WAVE_COUNT} 波小兵后挑战首领 · 请横屏游玩`,
      '左侧摇杆移动 · 推满并按住疾跑 · 右侧踢 / 拳 / 范 / 掌 / 笑按钮出招',
      '跳 = 跳跃 · 取 = 拾取补给 · 技能按钮显示能量消耗和冷却时间',
      '攻击回血回能 · 右上角暂停 · 底部可尝试全屏横屏',
    ] : [
      `点击关卡或按 1 / 2 / 3 选关 · 每关清完 ${WAVE_COUNT} 波小兵后挑战首领`,
      'WASD / 方向键移动 · 长按方向键奔跑 · J 踢击 · K 拳击 · L 范围攻击（35 能量）',
      'U 金刚推掌 · 破防击退（20 能量）    I 笑到定身 · 定住周围敌人（30 能量）',
      '空格跳跃 · 靠近补给按 E 拾取 · 每造成 1 点伤害回 0.1 生命和 5 能量',
      '左右疾跑或跳跃中按 J 滑铲、K 冲拳 · Esc 暂停 / 继续',
    ]
    addText(this, 640, 604, instructions, { fontSize: '19px', color: '#dceafa', align: 'center', lineSpacing: 12 }).setOrigin(0.5)
  }
}
