globalThis.ArchiveMoves = [
  [
    [
      {
        name: "提灯扫",
        hint: "灯亮后向后撤出横扫范围。",
        windup: 0.9,
        rest: 1.05,
        hits: [
          { at: 0, kind: "sweep", width: 170, damage: 12 }
        ]
      },
      {
        name: "点名",
        hint: "光圈锁定后立刻横向走开。",
        windup: 0.85,
        rest: 1,
        hits: [
          { at: 0, kind: "mark", width: 110, damage: 11 }
        ]
      }
    ],
    [
      {
        name: "触须回声",
        hint: "避开光圈，再离开原位的回声。",
        windup: 0.95,
        rest: 1.1,
        hits: [
          { at: 0, kind: "mark", width: 105, damage: 12 },
          { at: 0.5, kind: "mark", width: 105, damage: 12 }
        ]
      },
      {
        name: "深潮行波",
        hint: "迎着第一道浪翻滚，提灯者身后更安全。",
        windup: 1,
        rest: 1.15,
        hits: [
          { at: 0, kind: "wave", width: 42, speed: 280, damage: 13 },
          { at: 0.5, kind: "wave", width: 42, speed: 280, damage: 13 }
        ]
      }
    ]
  ],
  [
    [
      {
        name: "书刃",
        hint: "书刃亮起时迅速退到远处。",
        windup: 0.9,
        rest: 1,
        hits: [
          { at: 0, kind: "sweep", width: 180, damage: 14 }
        ]
      },
      {
        name: "落页",
        hint: "落页锁地后走出纸张阴影。",
        windup: 0.8,
        rest: 0.95,
        hits: [
          { at: 0, kind: "mark", width: 120, damage: 12 }
        ]
      }
    ],
    [
      {
        name: "禁行条款",
        hint: "场地变暗时进入可见安全区。",
        windup: 1.1,
        rest: 1.25,
        hits: [
          { at: 0, kind: "gap", width: 170, offset: 90, damage: 14 }
        ]
      },
      {
        name: "延迟链扫",
        hint: "保持移动，依次避开三次链扫。",
        windup: 0.95,
        rest: 1.2,
        hits: [
          { at: 0, kind: "sweep", width: 150, damage: 11 },
          { at: 0.45, kind: "sweep", width: 150, damage: 11 },
          { at: 0.9, kind: "sweep", width: 150, damage: 11 }
        ]
      }
    ]
  ],
  [
    [
      {
        name: "跃迁突进",
        hint: "离开地面金线，或迎着扑击翻滚。",
        windup: 0.85,
        rest: 1,
        hits: [
          { at: 0, kind: "lunge", width: 190, damage: 15 }
        ]
      },
      {
        name: "点星",
        hint: "脚下聚星后立即离开光圈。",
        windup: 0.8,
        rest: 0.9,
        hits: [
          { at: 0, kind: "mark", width: 90, damage: 12 }
        ]
      }
    ],
    [
      {
        name: "双生落星",
        hint: "观察对称双区，走向两区之外。",
        windup: 1,
        rest: 1.15,
        hits: [
          { at: 0, kind: "mark", width: 100, damage: 14 },
          { at: 0, kind: "mirror", width: 100, damage: 14 }
        ]
      },
      {
        name: "双行波",
        hint: "第一道星潮掠过后，留意较慢的第二道。",
        windup: 0.9,
        rest: 1.1,
        hits: [
          { at: 0, kind: "wave", width: 38, speed: 300, damage: 13 },
          { at: 0.45, kind: "wave", width: 46, speed: 260, damage: 13 }
        ]
      }
    ]
  ],
  [
    [
      {
        name: "龙息行波",
        hint: "迎着龙息翻滚，转到白龙身后。",
        windup: 1,
        rest: 1.1,
        hits: [
          { at: 0, kind: "wave", width: 48, speed: 320, damage: 16 }
        ]
      },
      {
        name: "前斩",
        hint: "龙头后仰时迅速退出前方。",
        windup: 0.9,
        rest: 1,
        hits: [
          { at: 0, kind: "sweep", width: 185, damage: 17 }
        ]
      }
    ],
    [
      {
        name: "唯一答案",
        hint: "无视暗区，及时进入唯一亮区。",
        windup: 1.15,
        rest: 1.3,
        hits: [
          { at: 0, kind: "gap", width: 160, offset: 120, damage: 17 }
        ]
      },
      {
        name: "复诵回声",
        hint: "每次锁定后换边，勿停在原地。",
        windup: 0.95,
        rest: 1.25,
        hits: [
          { at: 0, kind: "mark", width: 95, damage: 12 },
          { at: 0.48, kind: "mark", width: 95, damage: 12 },
          { at: 0.96, kind: "mark", width: 95, damage: 12 }
        ]
      }
    ]
  ]
];
