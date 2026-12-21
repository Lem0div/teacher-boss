// 선생님(보스) 데이터. 특징을 알려주면 여기만 수정하면 됨. (현재 임시 3명)
// pattern type: ring(원형 전방위) / aim(플레이어 조준) / fan(아래로 부채꼴) / rain(위에서 비) / spiral(회오리)
// dmg: 탄 1발 피해 (기본 1). 조준탄은 피해 2.
module.exports = [
  {
    id: 'korean',
    name: '국어 선생님',
    subject: '국어',
    color: '#e57373',
    hp: 200,
    speed: 1,
    desc: '(임시) 말이 많아서 탄막이 촘촘함',
    patterns: [
      { type: 'ring', n: 22, speed: 160, r: 6, cooldown: 1.58 },
      { type: 'aim', count: 5, speed: 270, spread: 0.15, r: 6, dmg: 2, cooldown: 1.23 },
      { type: 'spiral', count: 60, speed: 175, r: 5, cooldown: 3.17 },
    ],
  },
  {
    id: 'math',
    name: '수학 선생님',
    subject: '수학',
    color: '#64b5f6',
    hp: 240,
    speed: 0.8,
    desc: '(임시) 정확하게 조준해서 쏨',
    patterns: [
      { type: 'aim', count: 3, speed: 330, spread: 0.1, r: 6, dmg: 2, cooldown: 0.79 },
      { type: 'fan', n: 11, speed: 210, spread: 0.28, r: 6, cooldown: 1.58 },
      { type: 'ring', n: 28, speed: 140, r: 5, cooldown: 2.29 },
    ],
  },
  {
    id: 'pe',
    name: '체육 선생님',
    subject: '체육',
    color: '#81c784',
    hp: 180,
    speed: 1.6,
    desc: '(임시) 엄청 빠르게 돌아다니며 비처럼 쏟아부음',
    patterns: [
      { type: 'rain', n: 18, speed: 250, r: 7, cooldown: 0.97 },
      { type: 'fan', n: 9, speed: 270, spread: 0.24, r: 6, cooldown: 1.23 },
      { type: 'aim', count: 7, speed: 290, spread: 0.2, r: 6, dmg: 2, cooldown: 1.58 },
    ],
  },
];
