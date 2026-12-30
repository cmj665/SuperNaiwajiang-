import Phaser from 'phaser';
import { gameConfig } from './game/config';
import { installMobileShell } from './game/ui/TouchControls';
import './game/ui/mobile.css';

export const game = new Phaser.Game(gameConfig);
installMobileShell(game);
