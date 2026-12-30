export const skills = {
  1: { key: 'K', name: '拳击', cost: 0, cooldown: 0 },
  2: { key: 'L', name: '范围攻击', cost: 35, cooldown: 0 },
  3: { key: 'U', name: '金刚推掌', cost: 20, cooldown: 2500 },
  4: { key: 'I', name: '笑到定身', cost: 30, cooldown: 6000 },
} as const;

export type SkillSlot = keyof typeof skills;
export const skillSlots: SkillSlot[] = [1, 2, 3, 4];
