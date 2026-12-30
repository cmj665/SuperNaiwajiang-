import Phaser from 'phaser';

// 默认测试串只含西文字符，会导致中文字形上沿超出 Text 画布而被裁掉。
const CJK_TEST_STRING = '国测中文字|MÉqgy';

export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string | string[],
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    testString: CJK_TEST_STRING,
    ...style,
  });
}
