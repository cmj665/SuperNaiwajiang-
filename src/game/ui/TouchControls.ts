import type Phaser from 'phaser';
import type { Player } from '../entities/Player';
import { InputManager, type TouchAction } from '../input/InputManager';
import { skills, type SkillSlot } from '../systems/SkillSystem';

type OrientationCallback = (landscape: boolean) => void;
type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

const orientationCallbacks = new Set<OrientationCallback>();
const orientationTimers = new Set<number>();
let actualLandscape = readViewportLandscape();
let effectiveLandscape = actualLandscape;
let manualLandscape = false;
let orientationStarted = false;
let mobileGame: Phaser.Game | undefined;

function installRotatedInput(game: Phaser.Game): void {
  const transformPointer = game.input.transformPointer.bind(game.input);
  game.input.transformPointer = (pointer, pageX, pageY, wasMove) => {
    if (!manualLandscape || actualLandscape) {
      transformPointer(pointer, pageX, pageY, wasMove);
      return;
    }
    const bounds = game.scale.canvasBounds;
    const x = (pageY - bounds.top) * game.scale.baseSize.width / bounds.height;
    const y = (bounds.right - pageX) * game.scale.baseSize.height / bounds.width;
    const position = pointer.position;
    const previous = pointer.prevPosition;
    previous.x = position.x;
    previous.y = position.y;
    const smoothing = pointer.smoothFactor;
    if (!wasMove || smoothing === 0) {
      position.x = x;
      position.y = y;
    } else {
      position.x = x * smoothing + previous.x * (1 - smoothing);
      position.y = y * smoothing + previous.y * (1 - smoothing);
    }
  };
}

export function isTouchLayout(): boolean {
  return navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;
}

function readViewportLandscape(): boolean {
  const viewport = window.visualViewport;
  const width = window.innerWidth || viewport?.width || document.documentElement.clientWidth;
  const height = window.innerHeight || viewport?.height || document.documentElement.clientHeight;
  return width > height;
}

function syncViewportOrientation(): void {
  actualLandscape = readViewportLandscape();
  if (actualLandscape) manualLandscape = false;
  const nextLandscape = actualLandscape || manualLandscape;
  const changed = nextLandscape !== effectiveLandscape;
  effectiveLandscape = nextLandscape;
  document.body.classList.toggle('viewport-landscape', effectiveLandscape);
  document.body.classList.toggle('viewport-portrait', !effectiveLandscape);
  document.body.classList.toggle('embedded-landscape', manualLandscape && !actualLandscape);
  if (mobileGame?.canvas) {
    mobileGame.scale.getParentBounds();
    mobileGame.scale.refresh();
  }
  if (changed) {
    for (const callback of orientationCallbacks) callback(effectiveLandscape);
  }
}

function scheduleViewportSync(): void {
  for (const timer of orientationTimers) window.clearTimeout(timer);
  orientationTimers.clear();
  syncViewportOrientation();
  for (const delay of [80, 250, 700]) {
    const timer = window.setTimeout(() => {
      orientationTimers.delete(timer);
      syncViewportOrientation();
    }, delay);
    orientationTimers.add(timer);
  }
}

const viewportEventListener = () => scheduleViewportSync();

function startViewportOrientation(): void {
  if (orientationStarted) return;
  orientationStarted = true;
  window.addEventListener('resize', viewportEventListener);
  window.addEventListener('orientationchange', viewportEventListener);
  document.addEventListener('fullscreenchange', viewportEventListener);
  window.visualViewport?.addEventListener('resize', viewportEventListener);
  screen.orientation?.addEventListener('change', viewportEventListener);
  scheduleViewportSync();
}

function subscribeViewportOrientation(callback: OrientationCallback): () => void {
  orientationCallbacks.add(callback);
  syncViewportOrientation();
  return () => orientationCallbacks.delete(callback);
}

async function requestLandscapeFullscreen(): Promise<void> {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch {
    // 浏览器拒绝全屏时，仍可继续使用视口方向检测或手动继续。
  }
  try {
    await (screen.orientation as LockableOrientation).lock?.('landscape');
  } catch {
    // iOS 等浏览器不支持方向锁定，不影响后续兜底操作。
  }
  scheduleViewportSync();
}

export function installMobileShell(game: Phaser.Game): void {
  mobileGame = game;
  installRotatedInput(game);
  if (!isTouchLayout()) return;
  document.body.classList.add('touch-game');
  startViewportOrientation();
  if (document.querySelector('.orientation-notice')) return;
  const notice = document.createElement('div');
  notice.className = 'orientation-notice';
  notice.innerHTML = '<div class="orientation-phone" aria-hidden="true"></div>'
    + '<div class="orientation-arrow" aria-hidden="true">↻</div>'
    + '<strong>请旋转手机</strong><span>横屏后即可开始游戏</span>'
    + '<div class="orientation-actions">'
    + '<button type="button" class="orientation-fullscreen">尝试系统全屏</button>'
    + '<button type="button" class="orientation-continue">页面内横屏（手机向左转）</button>'
    + '</div><small class="orientation-hint">应用内锁竖屏时，选页面内横屏</small>';
  notice.querySelector<HTMLButtonElement>('.orientation-fullscreen')!
    .addEventListener('click', () => void requestLandscapeFullscreen());
  notice.querySelector<HTMLButtonElement>('.orientation-continue')!
    .addEventListener('click', () => {
      manualLandscape = true;
      syncViewportOrientation();
    });
  document.body.append(notice);
}

export class TouchControls {
  public readonly enabled = isTouchLayout();
  private root?: HTMLDivElement;
  private playLayer?: HTMLDivElement;
  private joystick?: HTMLDivElement;
  private knob?: HTMLDivElement;
  private fullscreenButton?: HTMLButtonElement;
  private playing = true;
  private stickPointer?: number;
  private hudElapsed = 0;
  private unsubscribeOrientation?: () => void;
  private readonly skillButtons = new Map<SkillSlot, { button: HTMLButtonElement; state: HTMLSpanElement }>();
  private readonly fullscreenListener = () => this.updateFullscreenLabel();

  public constructor(
    private readonly input: InputManager,
    private readonly onOrientationChange: OrientationCallback,
  ) {
    if (!this.enabled) return;
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';
    this.root.addEventListener('contextmenu', event => event.preventDefault());
    this.playLayer = document.createElement('div');
    this.playLayer.className = 'touch-play-layer';
    this.root.append(this.playLayer);
    this.createJoystick();
    this.createActionButtons();
    this.createFullscreenButton();
    document.body.append(this.root);
    this.unsubscribeOrientation = subscribeViewportOrientation(this.onOrientationChange);
    document.addEventListener('fullscreenchange', this.fullscreenListener);
  }

  private createJoystick(): void {
    this.joystick = document.createElement('div');
    this.joystick.className = 'touch-stick';
    this.joystick.setAttribute('aria-label', '移动摇杆');
    this.knob = document.createElement('div');
    this.knob.className = 'touch-stick-knob';
    this.joystick.append(this.knob);
    this.playLayer!.append(this.joystick);

    this.joystick.addEventListener('pointerdown', event => {
      if (!this.playing || this.stickPointer !== undefined) return;
      event.preventDefault();
      this.stickPointer = event.pointerId;
      this.joystick!.setPointerCapture(event.pointerId);
      this.joystick!.classList.add('active');
      this.moveStick(event);
    });
    this.joystick.addEventListener('pointermove', event => {
      if (event.pointerId === this.stickPointer) this.moveStick(event);
    });
    const release = (event: PointerEvent) => {
      if (event.pointerId !== this.stickPointer) return;
      this.releaseStick();
    };
    this.joystick.addEventListener('pointerup', release);
    this.joystick.addEventListener('pointercancel', release);
    this.joystick.addEventListener('lostpointercapture', release);
  }

  private moveStick(event: PointerEvent): void {
    const rect = this.joystick!.getBoundingClientRect();
    const max = rect.width * 0.31;
    const screenDx = event.clientX - (rect.left + rect.width / 2);
    const screenDy = event.clientY - (rect.top + rect.height / 2);
    const embedded = manualLandscape && !actualLandscape;
    let dx = embedded ? screenDy : screenDx;
    let dy = embedded ? -screenDx : screenDy;
    const length = Math.hypot(dx, dy);
    if (length > max) {
      dx *= max / length;
      dy *= max / length;
    }
    this.knob!.style.transform = `translate(${dx}px, ${dy}px)`;
    if (length < max * 0.18) this.input.setTouchDirection(0, 0);
    else this.input.setTouchDirection(dx / max, dy / max);
  }

  private releaseStick(): void {
    this.stickPointer = undefined;
    this.joystick?.classList.remove('active', 'sprinting');
    this.joystick?.setAttribute('aria-label', '移动摇杆');
    if (this.knob) this.knob.style.transform = '';
    this.input.setTouchDirection(0, 0);
  }

  private createActionButtons(): void {
    const pad = document.createElement('div');
    pad.className = 'touch-action-pad';
    this.playLayer!.append(pad);
    const definitions: { action: TouchAction; label: string; hint: string; className: string; slot?: SkillSlot }[] = [
      { action: 'attack', label: '踢', hint: 'J', className: 'tc-attack' },
      { action: 1, label: '拳', hint: 'K', className: 'tc-punch', slot: 1 },
      { action: 2, label: '范', hint: 'L', className: 'tc-area', slot: 2 },
      { action: 3, label: '掌', hint: 'U', className: 'tc-palm', slot: 3 },
      { action: 4, label: '笑', hint: 'I', className: 'tc-laugh', slot: 4 },
      { action: 'jump', label: '跳', hint: '跳', className: 'tc-jump' },
      { action: 'pickup', label: '取', hint: 'E', className: 'tc-pickup' },
    ];
    for (const definition of definitions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `touch-button ${definition.className}`;
      button.setAttribute('aria-label', definition.label);
      const label = document.createElement('span');
      label.className = 'tc-label';
      label.textContent = definition.label;
      const state = document.createElement('span');
      state.className = 'tc-state';
      state.textContent = definition.hint;
      button.append(label, state);
      button.addEventListener('pointerdown', event => {
        event.preventDefault();
        if (!this.playing || button.disabled) return;
        button.classList.add('pressed');
        this.input.triggerTouchAction(definition.action);
      });
      const unpress = () => button.classList.remove('pressed');
      button.addEventListener('pointerup', unpress);
      button.addEventListener('pointercancel', unpress);
      button.addEventListener('pointerleave', unpress);
      pad.append(button);
      if (definition.slot && definition.slot !== 1) this.skillButtons.set(definition.slot, { button, state });
    }
  }

  private createFullscreenButton(): void {
    if (!document.documentElement.requestFullscreen) return;
    this.fullscreenButton = document.createElement('button');
    this.fullscreenButton.type = 'button';
    this.fullscreenButton.className = 'touch-fullscreen';
    this.fullscreenButton.addEventListener('click', () => void this.toggleFullscreen());
    this.root!.append(this.fullscreenButton);
    this.updateFullscreenLabel();
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (manualLandscape && !actualLandscape) {
        manualLandscape = false;
        syncViewportOrientation();
      } else if (document.fullscreenElement) await document.exitFullscreen();
      else await requestLandscapeFullscreen();
    } catch {
      // 部分浏览器不允许退出或锁定全屏；保留当前布局。
    } finally {
      scheduleViewportSync();
    }
  }

  private updateFullscreenLabel(): void {
    if (!this.fullscreenButton) return;
    this.fullscreenButton.textContent = manualLandscape && !actualLandscape
      ? '↻ 退出横屏'
      : document.fullscreenElement ? '退出全屏' : '⛶ 全屏';
  }

  public checkOrientation(): void {
    if (this.enabled) this.onOrientationChange(effectiveLandscape);
  }

  public setPlaying(playing: boolean): void {
    if (!this.enabled || !this.playLayer) return;
    this.playing = playing;
    this.playLayer.hidden = !playing;
    this.updateFullscreenLabel();
    if (!playing) {
      this.releaseStick();
      this.input.resetTouch();
    }
  }

  public update(delta: number, player: Player): void {
    if (!this.enabled || !this.playing) return;
    this.hudElapsed += delta;
    if (this.hudElapsed < 80) return;
    this.hudElapsed = 0;
    const sprinting = this.input.isTouchSprinting();
    this.joystick?.classList.toggle('sprinting', sprinting);
    this.joystick?.setAttribute('aria-label', sprinting ? '疾跑中' : '移动摇杆');
    for (const [slot, { button, state }] of this.skillButtons) {
      const skill = skills[slot];
      const cooldown = player.cooldown(slot);
      const ready = cooldown <= 0 && player.getSkillEnergy() >= skill.cost;
      const text = cooldown > 0 ? `${(cooldown / 1000).toFixed(1)}s`
        : player.getSkillEnergy() < skill.cost ? '能量不足' : `${skill.cost}能量`;
      if (state.textContent !== text) state.textContent = text;
      button.disabled = !ready;
      if (!ready) button.classList.remove('pressed');
    }
  }

  public destroy(): void {
    if (!this.enabled) return;
    this.releaseStick();
    this.input.resetTouch();
    this.unsubscribeOrientation?.();
    this.unsubscribeOrientation = undefined;
    document.removeEventListener('fullscreenchange', this.fullscreenListener);
    this.root?.remove();
    this.root = undefined;
  }
}
