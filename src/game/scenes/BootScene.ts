import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  public constructor() { super('BootScene'); }
  public preload(): void {
    for (const sheet of ['jump', 'vertical', 'side', 'fight', 'slide', 'special', 'expressions']) {
      const url = new URL(`../../assets/player-v2/${sheet}.png`, import.meta.url);
      this.load.spritesheet(sheet, url.href, { frameWidth: 512, frameHeight: 512 });
    }
    const bossFrames = { frameWidth: 512, frameHeight: 512 };
    this.load.spritesheet('bull', new URL('../../assets/enemies/bull.png', import.meta.url).href, bossFrames);
    this.load.spritesheet('feidu', new URL('../../assets/enemies/feidu.png', import.meta.url).href, bossFrames);
    this.load.spritesheet('cow', new URL('../../assets/enemies/cow.png', import.meta.url).href, bossFrames);
    this.load.spritesheet('gunner', new URL('../../assets/enemies/gunner.png', import.meta.url).href, bossFrames);
    this.load.spritesheet('ruby', new URL('../../assets/enemies/ruby.png', import.meta.url).href, bossFrames);
    const assets = {
      prisonerIdle: new URL('../../assets/enemies/prisoner/prisoner-idle.png', import.meta.url).toString(),
      prisonerWalk1: new URL('../../assets/enemies/prisoner/prisoner-walk-1.png', import.meta.url).toString(),
      prisonerWalk2: new URL('../../assets/enemies/prisoner/prisoner-walk-2.png', import.meta.url).toString(),
      prisonerAttack1: new URL('../../assets/enemies/prisoner/prisoner-attack-1.png', import.meta.url).toString(),
      prisonerAttack2: new URL('../../assets/enemies/prisoner/prisoner-attack-2.png', import.meta.url).toString(),
      prisonerHurt: new URL('../../assets/enemies/prisoner/prisoner-hurt.png', import.meta.url).toString(),
      prisonerDeath: new URL('../../assets/enemies/prisoner/prisoner-death.png', import.meta.url).toString(),
      guardIdle: new URL('../../assets/enemies/guard/guard-idle.png', import.meta.url).toString(),
      guardWalk1: new URL('../../assets/enemies/guard/guard-walk-1.png', import.meta.url).toString(),
      guardWalk2: new URL('../../assets/enemies/guard/guard-walk-2.png', import.meta.url).toString(),
      guardAttack1: new URL('../../assets/enemies/guard/guard-attack-1.png', import.meta.url).toString(),
      guardAttack2: new URL('../../assets/enemies/guard/guard-attack-2.png', import.meta.url).toString(),
      guardHurt: new URL('../../assets/enemies/guard/guard-hurt.png', import.meta.url).toString(),
      guardDeath: new URL('../../assets/enemies/guard/guard-death.png', import.meta.url).toString(),
    };
    this.load.image('enemy-prisoner-idle', assets.prisonerIdle);
    this.load.image('enemy-prisoner-walk-1', assets.prisonerWalk1);
    this.load.image('enemy-prisoner-walk-2', assets.prisonerWalk2);
    this.load.image('enemy-prisoner-attack-1', assets.prisonerAttack1);
    this.load.image('enemy-prisoner-attack-2', assets.prisonerAttack2);
    this.load.image('enemy-prisoner-hurt', assets.prisonerHurt);
    this.load.image('enemy-prisoner-death', assets.prisonerDeath);
    this.load.image('enemy-guard-idle', assets.guardIdle);
    this.load.image('enemy-guard-walk-1', assets.guardWalk1);
    this.load.image('enemy-guard-walk-2', assets.guardWalk2);
    this.load.image('enemy-guard-attack-1', assets.guardAttack1);
    this.load.image('enemy-guard-attack-2', assets.guardAttack2);
    this.load.image('enemy-guard-hurt', assets.guardHurt);
    this.load.image('enemy-guard-death', assets.guardDeath);
  }
  public create(): void {
    // These poses extend across the regular cell boundary.
    this.textures.get('expressions').add('fallen', 0, 26, 512, 512, 512);
    this.textures.get('expressions').add('hurt', 0, 532, 512, 512, 512);
    this.textures.get('slide').add('extended', 0, 1012, 0, 512, 512);
    this.scene.start('MenuScene');
  }
}
