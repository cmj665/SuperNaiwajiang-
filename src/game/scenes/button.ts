import Phaser from 'phaser'
import { addText } from '../ui/text'

export function button(
  scene: Phaser.Scene, x: number, y: number, label: string, action: () => void, width = 210,
): Phaser.GameObjects.Container {
  const compact = width < 150
  const height = compact ? 44 : 58
  const background = scene.add.rectangle(0, 0, width, height, 0xffd357)
  const text = addText(scene, 0, 0, label, {
    color: '#172635', fontSize: compact ? '20px' : '24px', fontStyle: 'bold',
  }).setOrigin(0.5)
  const control = scene.add.container(x, y, [background, text])
    .setDepth(60)
    .setScrollFactor(0)
    .setSize(width, height)
    .setInteractive({ useHandCursor: true })
  control.on('pointerover', () => background.setFillStyle(0xffe89c))
  control.on('pointerout', () => background.setFillStyle(0xffd357))
  control.on('pointerdown', action)
  return control
}
