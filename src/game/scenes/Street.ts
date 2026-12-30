import Phaser from 'phaser';
import { GAME_WIDTH } from '../constants/GameConstants';
import { addText } from '../ui/text';

export const STREET_WIDTH = GAME_WIDTH * 3;
export const ROAD_TOP = 330;

export function drawStreet(scene: Phaser.Scene): void {
  const art = scene.add.graphics().setDepth(-10);
  const rect = (x: number, y: number, w: number, h: number, color: number) =>
    art.fillStyle(color).fillRect(x, y, w, h);
  rect(0, 0, STREET_WIDTH, 720, 0x35445a);
  rect(0, 100, STREET_WIDTH, 230, 0xf18c70);
  for (let x = 0; x < STREET_WIDTH; x += 160) {
    rect(x, 125 + (x % 7) * 12, 155, 190, 0x4f4867);
    for (let i = 0; i < 5; i++) rect(x + 12 + i * 27, 208, 13, 22, 0xffc865);
  }
  const colors = [0xd4554c, 0x22a79d, 0x7953a1];
  const shops = ['夜市', '修车铺', '汽水店', '小吃街', '电玩厅', '便利店', '拳馆', '仓库', '训练场'];
  for (let i = 0; i < shops.length; i++) {
    const x = i * 430;
    const color = colors[i % 3];
    rect(x, 180, 420, 150, 0x25324a);
    rect(x + 16, 196, 388, 130, 0x16243a);
    for (let pane = 0; pane < 5; pane++) {
      rect(x + 25 + pane * 76, 248, 68, 72, 0x427187);
      rect(x + 25 + pane * 76, 248, 68, 9, 0x83bbc1);
    }
    rect(x + 55, 153, 310, 58, 0x131d33);
    rect(x + 60, 158, 300, 48, color);
    addText(scene, x + 210, 182, shops[i], {
      color: '#fff6d4', fontSize: '30px', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(-5);
    for (let stripe = 0; stripe < 12; stripe++) {
      rect(x + 12 + stripe * 33, 216, 33, 28, stripe % 2 ? 0xffefcb : color);
    }
  }
  rect(0, 330, STREET_WIDTH, 40, 0x8790a0);
  rect(0, 370, STREET_WIDTH, 8, 0x192438);
  for (let x = 0; x < STREET_WIDTH; x += 100) {
    rect(x, 330, 3, 40, 0x586578);
    rect(x, 388, 86, 4, 0xf7bd62);
    rect(x + 25, 682, 65, 8, 0xbec4c7);
  }
  for (let x = 0; x < STREET_WIDTH; x += 640) {
    rect(x + 50, 470, 130, 5, 0x3d4e66);
    rect(x + 320, 600, 75, 5, 0x2a394f);
    rect(x + 540, 531, 48, 4, 0x3d4e66);
  }
}
