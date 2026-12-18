import { KS_CARDS } from './ksCards';
import { PAZZI_CARDS } from './pazziCards';
import { SPECIAL_CARDS } from './specialCards';
import type { CardColor, CardDefinition, Period } from './types';

// 《輝煌的羅倫佐》原版基礎版完整 96 張發展卡（官方卡號 #1～#96，4 色 × 3 時期 × 每時期 8 張）
// 經多方原版卡表交叉校對（含 #6 修道院收成 6、#58 建築師折 1 木 1 石、#80/#88/#96 雙付款選項）
export const ALL_CARDS: CardDefinition[] = [
  {
    "id": "t1_1",
    "officialNumber": 1,
    "name": "商貿前哨",
    "color": "territory",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 1
        }
      }
    ],
    "description": "收成 1：+1 金錢",
    "activationValue": 1
  },
  {
    "id": "t1_2",
    "officialNumber": 2,
    "name": "林地",
    "color": "territory",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1
        }
      }
    ],
    "description": "立即：+1 木頭 ｜ 收成 2：+1 木頭",
    "activationValue": 2
  },
  {
    "id": "t1_3",
    "officialNumber": 3,
    "name": "村鎮",
    "color": "territory",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 1,
          "coin": 1
        }
      }
    ],
    "description": "收成 3：+1 僕人、+1 金錢",
    "activationValue": 3
  },
  {
    "id": "t1_4",
    "officialNumber": 4,
    "name": "砂礫採石場",
    "color": "territory",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 2
        }
      }
    ],
    "description": "立即：+2 石頭 ｜ 收成 4：+2 石頭",
    "activationValue": 4
  },
  {
    "id": "t1_5",
    "officialNumber": 5,
    "name": "森林",
    "color": "territory",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 3
        }
      }
    ],
    "description": "立即：+1 木頭 ｜ 收成 5：+3 木頭",
    "activationValue": 5
  },
  {
    "id": "t1_6",
    "officialNumber": 6,
    "name": "修道院",
    "color": "territory",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 1,
          "military": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 1,
          "faith": 1
        }
      }
    ],
    "description": "立即：+1 僕人、+2 點軍事點數 ｜ 收成 6：+1 石頭、+1 點信仰點數",
    "activationValue": 6
  },
  {
    "id": "t1_7",
    "officialNumber": 7,
    "name": "要塞",
    "color": "territory",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 1,
          "military": 2
        }
      }
    ],
    "description": "收成 5：+1 石頭、+2 點軍事點數",
    "activationValue": 5
  },
  {
    "id": "t1_8",
    "officialNumber": 8,
    "name": "城邦",
    "color": "territory",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "description": "立即：+3 金錢 ｜ 收成 6：+1 個議會特權",
    "activationValue": 6
  },
  {
    "id": "t2_1",
    "officialNumber": 9,
    "name": "金礦",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 2
        }
      }
    ],
    "description": "立即：+1 金錢 ｜ 收成 1：+2 金錢",
    "activationValue": 1
  },
  {
    "id": "t2_2",
    "officialNumber": 10,
    "name": "山村",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 2,
          "military": 1
        }
      }
    ],
    "description": "立即：+1 僕人 ｜ 收成 3：+2 木頭、+1 點軍事點數",
    "activationValue": 3
  },
  {
    "id": "t2_3",
    "officialNumber": 11,
    "name": "礦業村鎮",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 1,
          "servant": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 2,
          "servant": 1
        }
      }
    ],
    "description": "立即：+1 石頭、+2 僕人 ｜ 收成 4：+2 石頭、+1 僕人",
    "activationValue": 4
  },
  {
    "id": "t2_4",
    "officialNumber": 12,
    "name": "採石場",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 3
        }
      }
    ],
    "description": "立即：+1 木頭 ｜ 收成 3：+3 石頭",
    "activationValue": 3
  },
  {
    "id": "t2_5",
    "officialNumber": 13,
    "name": "莊園",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1,
          "servant": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 2,
          "coin": 1
        }
      }
    ],
    "description": "立即：+1 木頭、+2 僕人 ｜ 收成 4：+2 木頭、+1 金錢",
    "activationValue": 4
  },
  {
    "id": "t2_6",
    "officialNumber": 14,
    "name": "隱修院",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "description": "立即：+1 點信仰點數 ｜ 收成 2：+1 點信仰點數",
    "activationValue": 2
  },
  {
    "id": "t2_7",
    "officialNumber": 15,
    "name": "領主宅邸",
    "color": "territory",
    "period": 2,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 2,
          "military": 2
        }
      }
    ],
    "description": "收成 5：+2 僕人、+2 點軍事點數",
    "activationValue": 5
  },
  {
    "id": "t2_8",
    "officialNumber": 16,
    "name": "公國",
    "color": "territory",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 4
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 2,
          "stone": 1,
          "coin": 1
        }
      }
    ],
    "description": "立即：+4 金錢 ｜ 收成 6：+2 木頭、+1 石頭、+1 金錢",
    "activationValue": 6
  },
  {
    "id": "t3_1",
    "officialNumber": 17,
    "name": "貿易城鎮",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 1,
          "coin": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 3
        }
      }
    ],
    "description": "立即：+1 僕人、+1 金錢 ｜ 收成 1：+3 金錢",
    "activationValue": 1
  },
  {
    "id": "t3_2",
    "officialNumber": 18,
    "name": "大莊園",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1,
          "vp": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 2,
          "vp": 2
        }
      }
    ],
    "description": "立即：+1 木頭、+1 點勝利點數 ｜ 收成 3：+2 木頭、+2 點勝利點數",
    "activationValue": 3
  },
  {
    "id": "t3_3",
    "officialNumber": 19,
    "name": "殖民地",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 1,
          "vp": 4
        }
      }
    ],
    "description": "立即：+2 點軍事點數 ｜ 收成 5：+1 木頭、+4 點勝利點數",
    "activationValue": 5
  },
  {
    "id": "t3_4",
    "officialNumber": 20,
    "name": "大理石礦場",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 2,
          "vp": 1
        }
      }
    ],
    "description": "立即：+3 點勝利點數 ｜ 收成 2：+2 石頭、+1 點勝利點數",
    "activationValue": 2
  },
  {
    "id": "t3_5",
    "officialNumber": 21,
    "name": "行省",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 1
        }
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "stone": 1,
          "vp": 4
        }
      }
    ],
    "description": "立即：+1 石頭、+1 個議會特權 ｜ 收成 6：+1 石頭、+4 點勝利點數",
    "activationValue": 6
  },
  {
    "id": "t3_6",
    "officialNumber": 22,
    "name": "聖殿",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 1,
          "faith": 1
        }
      }
    ],
    "description": "立即：+1 點信仰點數 ｜ 收成 1：+1 金錢、+1 點信仰點數",
    "activationValue": 1
  },
  {
    "id": "t3_7",
    "officialNumber": 23,
    "name": "城堡",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 2,
          "vp": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 1,
          "military": 3
        }
      }
    ],
    "description": "立即：+2 金錢、+2 點勝利點數 ｜ 收成 4：+1 僕人、+3 點軍事點數",
    "activationValue": 4
  },
  {
    "id": "t3_8",
    "officialNumber": 24,
    "name": "要塞城邦",
    "color": "territory",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 1,
          "military": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 2,
          "military": 1
        }
      }
    ],
    "description": "立即：+1 僕人、+2 點軍事點數 ｜ 收成 2：+2 僕人、+1 點軍事點數",
    "activationValue": 2
  },
  {
    "id": "b1_1",
    "officialNumber": 25,
    "name": "鑄幣廠",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 5
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "building",
        "gain": {
          "coin": 1
        }
      }
    ],
    "description": "花費：1 木頭、3 石頭 ｜ 立即：+5 點勝利點數 ｜ 生產 5：每張建築卡獲得 +1 金錢",
    "cost": {
      "wood": 1,
      "stone": 3
    },
    "activationValue": 5
  },
  {
    "id": "b1_2",
    "officialNumber": 26,
    "name": "稅務局",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 5
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "territory",
        "gain": {
          "coin": 1
        }
      }
    ],
    "description": "花費：3 木頭、1 石頭 ｜ 立即：+5 點勝利點數 ｜ 生產 5：每張領地卡獲得 +1 金錢",
    "cost": {
      "wood": 3,
      "stone": 1
    },
    "activationValue": 5
  },
  {
    "id": "b1_3",
    "officialNumber": 27,
    "name": "凱旋門",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 6
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "venture",
        "gain": {
          "vp": 1
        }
      }
    ],
    "description": "花費：2 石頭、2 金錢 ｜ 立即：+6 點勝利點數 ｜ 生產 6：每張投資卡獲得 +1 點勝利點數",
    "cost": {
      "stone": 2,
      "coin": 2
    },
    "activationValue": 6
  },
  {
    "id": "b1_4",
    "officialNumber": 28,
    "name": "劇院",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 6
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "character",
        "gain": {
          "vp": 1
        }
      }
    ],
    "description": "花費：2 木頭、2 金錢 ｜ 立即：+6 點勝利點數 ｜ 生產 6：每張角色卡獲得 +1 點勝利點數",
    "cost": {
      "wood": 2,
      "coin": 2
    },
    "activationValue": 6
  },
  {
    "id": "b1_5",
    "officialNumber": 29,
    "name": "木匠工坊",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "wood": 1
            },
            "gain": {
              "coin": 3
            },
            "label": "1 木頭 → 3 金錢"
          },
          {
            "cost": {
              "wood": 2
            },
            "gain": {
              "coin": 5
            },
            "label": "2 木頭 → 5 金錢"
          }
        ]
      }
    ],
    "description": "花費：2 木頭、1 金錢 ｜ 立即：+3 點勝利點數 ｜ 生產 4：1 木頭 → 3 金錢 或 2 木頭 → 5 金錢",
    "cost": {
      "wood": 2,
      "coin": 1
    },
    "activationValue": 4
  },
  {
    "id": "b1_6",
    "officialNumber": 30,
    "name": "石匠工坊",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 2
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "stone": 1
            },
            "gain": {
              "coin": 3
            },
            "label": "1 石頭 → 3 金錢"
          },
          {
            "cost": {
              "stone": 2
            },
            "gain": {
              "coin": 5
            },
            "label": "2 石頭 → 5 金錢"
          }
        ]
      }
    ],
    "description": "花費：2 石頭、1 金錢 ｜ 立即：+2 點勝利點數 ｜ 生產 3：1 石頭 → 3 金錢 或 2 石頭 → 5 金錢",
    "cost": {
      "stone": 2,
      "coin": 1
    },
    "activationValue": 3
  },
  {
    "id": "b1_7",
    "officialNumber": 31,
    "name": "小禮拜堂",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "coin": 1
            },
            "gain": {
              "faith": 1
            },
            "label": "1 金錢 → 1 點信仰點數"
          }
        ]
      }
    ],
    "description": "花費：2 木頭 ｜ 立即：+1 點信仰點數 ｜ 生產 2：1 金錢 → 1 點信仰點數",
    "cost": {
      "wood": 2
    },
    "activationValue": 2
  },
  {
    "id": "b1_8",
    "officialNumber": 32,
    "name": "公館",
    "color": "building",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "coin": 1
            },
            "gain": {},
            "privilegeCount": 1,
            "label": "1 金錢 → 1 個議會特權"
          }
        ]
      }
    ],
    "description": "花費：2 石頭 ｜ 立即：+1 點勝利點數 ｜ 生產 1：1 金錢 → 1 個議會特權",
    "cost": {
      "stone": 2
    },
    "activationValue": 1
  },
  {
    "id": "b2_1",
    "officialNumber": 33,
    "name": "市集廣場",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "coin": 3
            },
            "gain": {
              "wood": 2,
              "stone": 2
            },
            "label": "3 金錢 → 2 木頭、2 石頭"
          }
        ]
      }
    ],
    "description": "花費：2 木頭、1 石頭 ｜ 立即：+3 點勝利點數 ｜ 生產 3：3 金錢 → 2 木頭、2 石頭",
    "cost": {
      "wood": 2,
      "stone": 1
    },
    "activationValue": 3
  },
  {
    "id": "b2_2",
    "officialNumber": 34,
    "name": "金庫",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 4
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "coin": 1
            },
            "gain": {
              "vp": 3
            },
            "label": "1 金錢 → 3 點勝利點數"
          },
          {
            "cost": {
              "coin": 2
            },
            "gain": {
              "vp": 5
            },
            "label": "2 金錢 → 5 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：3 木頭 ｜ 立即：+4 點勝利點數 ｜ 生產 3：1 金錢 → 3 點勝利點數 或 2 金錢 → 5 點勝利點數",
    "cost": {
      "wood": 3
    },
    "activationValue": 3
  },
  {
    "id": "b2_3",
    "officialNumber": 35,
    "name": "畫家公會",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 5
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "wood": 1
            },
            "gain": {
              "vp": 3
            },
            "label": "1 木頭 → 3 點勝利點數"
          },
          {
            "cost": {
              "wood": 3
            },
            "gain": {
              "vp": 7
            },
            "label": "3 木頭 → 7 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：4 木頭 ｜ 立即：+5 點勝利點數 ｜ 生產 4：1 木頭 → 3 點勝利點數 或 3 木頭 → 7 點勝利點數",
    "cost": {
      "wood": 4
    },
    "activationValue": 4
  },
  {
    "id": "b2_4",
    "officialNumber": 36,
    "name": "雕塑家公會",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 6
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "stone": 1
            },
            "gain": {
              "vp": 3
            },
            "label": "1 石頭 → 3 點勝利點數"
          },
          {
            "cost": {
              "stone": 3
            },
            "gain": {
              "vp": 7
            },
            "label": "3 石頭 → 7 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：4 石頭 ｜ 立即：+6 點勝利點數 ｜ 生產 5：1 石頭 → 3 點勝利點數 或 3 石頭 → 7 點勝利點數",
    "cost": {
      "stone": 4
    },
    "activationValue": 5
  },
  {
    "id": "b2_5",
    "officialNumber": 37,
    "name": "建築師公會",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 4
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "wood": 1,
              "stone": 1,
              "servant": 1
            },
            "gain": {
              "vp": 6
            },
            "label": "1 木頭、1 石頭、1 僕人 → 6 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：1 木頭、2 石頭 ｜ 立即：+4 點勝利點數 ｜ 生產 4：1 木頭、1 石頭、1 僕人 → 6 點勝利點數",
    "cost": {
      "wood": 1,
      "stone": 2
    },
    "activationValue": 4
  },
  {
    "id": "b2_6",
    "officialNumber": 38,
    "name": "洗禮堂",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 2,
          "faith": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "faith": 1
            },
            "gain": {
              "coin": 2,
              "vp": 2
            },
            "label": "1 點信仰點數 → 2 金錢、2 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：3 石頭 ｜ 立即：+1 點信仰點數、+2 點勝利點數 ｜ 生產 2：1 點信仰點數 → 2 金錢、2 點勝利點數",
    "cost": {
      "stone": 3
    },
    "activationValue": 2
  },
  {
    "id": "b2_7",
    "officialNumber": 39,
    "name": "兵營",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "servant": 1
            },
            "gain": {
              "military": 3
            },
            "label": "1 僕人 → 3 點軍事點數"
          }
        ]
      }
    ],
    "description": "花費：1 木頭、1 石頭 ｜ 立即：+3 點勝利點數 ｜ 生產 1：1 僕人 → 3 點軍事點數",
    "cost": {
      "wood": 1,
      "stone": 1
    },
    "activationValue": 1
  },
  {
    "id": "b2_8",
    "officialNumber": 40,
    "name": "堅固堡壘",
    "color": "building",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 8
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 2,
          "military": 2
        }
      }
    ],
    "description": "花費：2 木頭、2 石頭、2 金錢 ｜ 立即：+8 點勝利點數 ｜ 生產 6：+2 點軍事點數、+2 點勝利點數",
    "cost": {
      "wood": 2,
      "stone": 2,
      "coin": 2
    },
    "activationValue": 6
  },
  {
    "id": "b3_1",
    "officialNumber": 41,
    "name": "銀行",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 7
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 5
        }
      }
    ],
    "description": "花費：1 木頭、3 石頭、3 金錢 ｜ 立即：+7 點勝利點數 ｜ 生產 2：+5 金錢",
    "cost": {
      "wood": 1,
      "stone": 3,
      "coin": 3
    },
    "activationValue": 2
  },
  {
    "id": "b3_2",
    "officialNumber": 42,
    "name": "商展集市",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 8
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "coin": 4
            },
            "gain": {
              "wood": 3,
              "stone": 3
            },
            "label": "4 金錢 → 3 木頭、3 石頭"
          }
        ]
      }
    ],
    "description": "花費：3 木頭、4 金錢 ｜ 立即：+8 點勝利點數 ｜ 生產 4：4 金錢 → 3 木頭、3 石頭",
    "cost": {
      "wood": 3,
      "coin": 4
    },
    "activationValue": 4
  },
  {
    "id": "b3_3",
    "officialNumber": 43,
    "name": "文藝花園",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 10
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 3
        }
      }
    ],
    "description": "花費：4 木頭、2 石頭、2 僕人 ｜ 立即：+10 點勝利點數 ｜ 生產 1：+3 點勝利點數",
    "cost": {
      "wood": 4,
      "stone": 2,
      "servant": 2
    },
    "activationValue": 1
  },
  {
    "id": "b3_4",
    "officialNumber": 44,
    "name": "小堡壘",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 9
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 2
        }
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "description": "花費：2 木頭、4 石頭、2 金錢 ｜ 立即：+9 點勝利點數 ｜ 生產 5：+2 點勝利點數、+1 個議會特權",
    "cost": {
      "wood": 2,
      "stone": 4,
      "coin": 2
    },
    "activationValue": 5
  },
  {
    "id": "b3_5",
    "officialNumber": 45,
    "name": "宮殿",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 9
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "coin": 1
            },
            "gain": {
              "servant": 2,
              "vp": 4
            },
            "label": "1 金錢 → 2 僕人、4 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：3 木頭、1 石頭、3 金錢 ｜ 立即：+9 點勝利點數 ｜ 生產 6：1 金錢 → 2 僕人、4 點勝利點數",
    "cost": {
      "wood": 3,
      "stone": 1,
      "coin": 3
    },
    "activationValue": 6
  },
  {
    "id": "b3_6",
    "officialNumber": 46,
    "name": "聖殿大教堂",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 5,
          "faith": 1
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "wood": 1
            },
            "gain": {
              "faith": 2
            },
            "label": "1 木頭 → 2 點信仰點數"
          },
          {
            "cost": {
              "stone": 1
            },
            "gain": {
              "faith": 2
            },
            "label": "1 石頭 → 2 點信仰點數"
          }
        ]
      }
    ],
    "description": "花費：1 木頭、4 石頭 ｜ 立即：+1 點信仰點數、+5 點勝利點數 ｜ 生產 1：1 木頭 → 2 點信仰點數 或 1 石頭 → 2 點信仰點數",
    "cost": {
      "wood": 1,
      "stone": 4
    },
    "activationValue": 1
  },
  {
    "id": "b3_7",
    "officialNumber": 47,
    "name": "軍事學院",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 7
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "convert",
        "options": [
          {
            "cost": {
              "servant": 1
            },
            "gain": {
              "vp": 1,
              "military": 3
            },
            "label": "1 僕人 → 3 點軍事點數、1 點勝利點數"
          }
        ]
      }
    ],
    "description": "花費：2 木頭、2 石頭、1 僕人 ｜ 立即：+7 點勝利點數 ｜ 生產 3：1 僕人 → 3 點軍事點數、1 點勝利點數",
    "cost": {
      "wood": 2,
      "stone": 2,
      "servant": 1
    },
    "activationValue": 3
  },
  {
    "id": "b3_8",
    "officialNumber": 48,
    "name": "大教堂",
    "color": "building",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 7,
          "faith": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "vp": 1
        }
      }
    ],
    "description": "花費：4 木頭、4 石頭 ｜ 立即：+3 點信仰點數、+7 點勝利點數 ｜ 生產 2：+1 點勝利點數",
    "cost": {
      "wood": 4,
      "stone": 4
    },
    "activationValue": 2
  },
  {
    "id": "c1_1",
    "officialNumber": 49,
    "name": "傭兵隊長",
    "color": "character",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 3
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "territory",
        "delta": 2
      }
    ],
    "description": "花費：2 金錢 ｜ 立即：+3 點軍事點數 ｜ 永久：拿取領地卡點數 +2",
    "cost": {
      "coin": 2
    }
  },
  {
    "id": "c1_2",
    "officialNumber": 50,
    "name": "建築工匠",
    "color": "character",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "building",
        "delta": 2,
        "discount": {
          "choice": {
            "amount": 1,
            "options": [
              "wood",
              "stone"
            ]
          }
        }
      }
    ],
    "description": "花費：4 金錢 ｜ 永久：拿取建築卡點數 +2並折抵 1 木頭或 1 石頭",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c1_3",
    "officialNumber": 51,
    "name": "貴婦",
    "color": "character",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "character",
        "delta": 2,
        "discount": {
          "fixed": {
            "coin": 1
          }
        }
      }
    ],
    "description": "花費：4 金錢 ｜ 永久：拿取角色卡點數 +2並折抵 1 金錢",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c1_4",
    "officialNumber": 52,
    "name": "騎士",
    "color": "character",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "venture",
        "delta": 2
      }
    ],
    "description": "花費：2 金錢 ｜ 立即：+1 個議會特權 ｜ 永久：拿取投資卡點數 +2",
    "cost": {
      "coin": 2
    }
  },
  {
    "id": "c1_5",
    "officialNumber": 53,
    "name": "農夫",
    "color": "character",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "harvest",
        "delta": 2
      }
    ],
    "description": "花費：3 金錢 ｜ 永久：收成行動點數 +2",
    "cost": {
      "coin": 3
    }
  },
  {
    "id": "c1_6",
    "officialNumber": 54,
    "name": "工藝師",
    "color": "character",
    "period": 1,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "production",
        "delta": 2
      }
    ],
    "description": "花費：3 金錢 ｜ 永久：生產行動點數 +2",
    "cost": {
      "coin": 3
    }
  },
  {
    "id": "c1_7",
    "officialNumber": 55,
    "name": "傳教士",
    "color": "character",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 4
        }
      }
    ],
    "permanentEffects": [
      {
        "kind": "no_tower_floor_bonus"
      }
    ],
    "description": "花費：2 金錢 ｜ 立即：+4 點信仰點數 ｜ 永久：無法領取高塔 3、4 樓圖板格獎勵",
    "cost": {
      "coin": 2
    }
  },
  {
    "id": "c1_8",
    "officialNumber": 56,
    "name": "修道院院長",
    "color": "character",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [],
        "baseValue": 4
      },
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 金錢 ｜ 立即：免費執行點數 4 任一高塔行動、+1 點信仰點數",
    "cost": {
      "coin": 3
    }
  },
  {
    "id": "c2_1",
    "officialNumber": 57,
    "name": "軍團長",
    "color": "character",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [
          "territory"
        ],
        "baseValue": 6
      },
      {
        "kind": "gain_resources",
        "resources": {
          "military": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 金錢 ｜ 立即：免費執行點數 6 領地高塔行動、+2 點軍事點數",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c2_2",
    "officialNumber": 58,
    "name": "建築師",
    "color": "character",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [
          "building"
        ],
        "baseValue": 6,
        "discount": {
          "fixed": {
            "wood": 1,
            "stone": 1
          }
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 金錢 ｜ 立即：免費執行點數 6 建築高塔行動（折抵 1 木頭、1 石頭）",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c2_3",
    "officialNumber": 59,
    "name": "贊助人",
    "color": "character",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [
          "character"
        ],
        "baseValue": 6,
        "discount": {
          "fixed": {
            "coin": 2
          }
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 金錢 ｜ 立即：免費執行點數 6 角色高塔行動（折抵 2 金錢）",
    "cost": {
      "coin": 3
    }
  },
  {
    "id": "c2_4",
    "officialNumber": 60,
    "name": "英雄",
    "color": "character",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [
          "venture"
        ],
        "baseValue": 6
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 金錢 ｜ 立即：免費執行點數 6 投資高塔行動、+1 個議會特權",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c2_5",
    "officialNumber": 61,
    "name": "莊園總管",
    "color": "character",
    "period": 2,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "harvest",
        "delta": 3
      }
    ],
    "description": "花費：4 金錢 ｜ 永久：收成行動點數 +3",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c2_6",
    "officialNumber": 62,
    "name": "學者",
    "color": "character",
    "period": 2,
    "immediateEffects": [],
    "permanentEffects": [
      {
        "kind": "permanent_action_modifier",
        "scope": "production",
        "delta": 3
      }
    ],
    "description": "花費：4 金錢 ｜ 永久：生產行動點數 +3",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c2_7",
    "officialNumber": 63,
    "name": "教廷使節",
    "color": "character",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 3
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：5 金錢 ｜ 立即：+3 點信仰點數",
    "cost": {
      "coin": 5
    }
  },
  {
    "id": "c2_8",
    "officialNumber": 64,
    "name": "王室使節",
    "color": "character",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "council_privilege",
        "count": 3,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：5 金錢 ｜ 立即：+3 個不同種類議會特權",
    "cost": {
      "coin": 5
    }
  },
  {
    "id": "c3_1",
    "officialNumber": 65,
    "name": "貴族",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "territory",
        "gain": {
          "vp": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 金錢 ｜ 立即：每張領地卡獲得 +2 點勝利點數",
    "cost": {
      "coin": 6
    }
  },
  {
    "id": "c3_2",
    "officialNumber": 66,
    "name": "總督",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "building",
        "gain": {
          "vp": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 金錢 ｜ 立即：每張建築卡獲得 +2 點勝利點數",
    "cost": {
      "coin": 6
    }
  },
  {
    "id": "c3_3",
    "officialNumber": 67,
    "name": "宮廷貴婦",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "character",
        "gain": {
          "vp": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：7 金錢 ｜ 立即：每張角色卡獲得 +2 點勝利點數",
    "cost": {
      "coin": 7
    }
  },
  {
    "id": "c3_4",
    "officialNumber": 68,
    "name": "傳令官",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_per_card",
        "targetColor": "venture",
        "gain": {
          "vp": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 金錢 ｜ 立即：每張投資卡獲得 +2 點勝利點數",
    "cost": {
      "coin": 6
    }
  },
  {
    "id": "c3_5",
    "officialNumber": 69,
    "name": "紅衣主教",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "bonus_harvest",
        "baseValue": 4
      },
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 金錢 ｜ 立即：免費執行點數 4 收成行動、+2 點信仰點數",
    "cost": {
      "coin": 4
    }
  },
  {
    "id": "c3_6",
    "officialNumber": 70,
    "name": "主教",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "bonus_production",
        "baseValue": 4
      },
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：5 金錢 ｜ 立即：免費執行點數 4 生產行動、+1 點信仰點數",
    "cost": {
      "coin": 5
    }
  },
  {
    "id": "c3_7",
    "officialNumber": 71,
    "name": "大將軍",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_per_resource",
        "sourceResource": "military",
        "step": 2,
        "gain": {
          "vp": 1
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：5 金錢 ｜ 立即：每 2 點軍事點數獲得 +1 點勝利點數",
    "cost": {
      "coin": 5
    }
  },
  {
    "id": "c3_8",
    "officialNumber": 72,
    "name": "特使",
    "color": "character",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [],
        "baseValue": 7
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 金錢 ｜ 立即：免費執行點數 7 任一高塔行動、+1 個議會特權",
    "cost": {
      "coin": 6
    }
  },
  {
    "id": "v1_1",
    "officialNumber": 73,
    "name": "招募新兵",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 5
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 金錢 ｜ 立即：+5 點軍事點數 ｜ 遊戲結束時：+4 點勝利點數",
    "cost": {
      "coin": 4
    },
    "endGameVp": 4
  },
  {
    "id": "v1_2",
    "officialNumber": 74,
    "name": "修繕教堂",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：1 木頭、1 石頭、1 金錢 ｜ 立即：+1 點信仰點數 ｜ 遊戲結束時：+5 點勝利點數",
    "cost": {
      "wood": 1,
      "stone": 1,
      "coin": 1
    },
    "endGameVp": 5
  },
  {
    "id": "v1_3",
    "officialNumber": 75,
    "name": "修築城牆",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 2
        }
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 石頭 ｜ 立即：+2 點軍事點數、+1 個議會特權 ｜ 遊戲結束時：+3 點勝利點數",
    "cost": {
      "stone": 3
    },
    "endGameVp": 3
  },
  {
    "id": "v1_4",
    "officialNumber": 76,
    "name": "豎立雕像",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "council_privilege",
        "count": 2,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：2 木頭、2 石頭 ｜ 立即：+2 個不同種類議會特權 ｜ 遊戲結束時：+4 點勝利點數",
    "cost": {
      "wood": 2,
      "stone": 2
    },
    "endGameVp": 4
  },
  {
    "id": "v1_5",
    "officialNumber": 77,
    "name": "軍事遠征",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 3
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：需達 3 點軍事點數並消耗 2 點軍事點數 ｜ 立即：+3 金錢 ｜ 遊戲結束時：+5 點勝利點數",
    "militaryCost": 2,
    "militaryRequirement": 3,
    "endGameVp": 5
  },
  {
    "id": "v1_6",
    "officialNumber": 78,
    "name": "收容流民",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 4
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 木頭 ｜ 立即：+4 僕人 ｜ 遊戲結束時：+4 點勝利點數",
    "cost": {
      "wood": 3
    },
    "endGameVp": 4
  },
  {
    "id": "v1_7",
    "officialNumber": 79,
    "name": "討伐異端",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：需達 5 點軍事點數並消耗 3 點軍事點數 ｜ 立即：+2 點信仰點數 ｜ 遊戲結束時：+5 點勝利點數",
    "militaryCost": 3,
    "militaryRequirement": 5,
    "endGameVp": 5
  },
  {
    "id": "v1_8",
    "officialNumber": 80,
    "name": "支持主教",
    "color": "venture",
    "period": 1,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 3
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：1 木頭、1 石頭、2 金錢 或 需達 4 點軍事點數並消耗 2 點軍事點數 ｜ 立即：+3 點信仰點數 ｜ 遊戲結束時：+1 點勝利點數",
    "cost": {
      "wood": 1,
      "stone": 1,
      "coin": 2
    },
    "militaryRequirement": 4,
    "militaryCost": 2,
    "endGameVp": 1
  },
  {
    "id": "v2_1",
    "officialNumber": 81,
    "name": "招募士兵",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 6
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 金錢 ｜ 立即：+6 點軍事點數 ｜ 遊戲結束時：+5 點勝利點數",
    "cost": {
      "coin": 6
    },
    "endGameVp": 5
  },
  {
    "id": "v2_2",
    "officialNumber": 82,
    "name": "修繕修道院",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：2 木頭、2 石頭、2 金錢 ｜ 立即：+2 點信仰點數 ｜ 遊戲結束時：+6 點勝利點數",
    "cost": {
      "wood": 2,
      "stone": 2,
      "coin": 2
    },
    "endGameVp": 6
  },
  {
    "id": "v2_3",
    "officialNumber": 83,
    "name": "修築稜堡",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 3
        }
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 石頭 ｜ 立即：+3 點軍事點數、+1 個議會特權 ｜ 遊戲結束時：+2 點勝利點數",
    "cost": {
      "stone": 4
    },
    "endGameVp": 2
  },
  {
    "id": "v2_4",
    "officialNumber": 84,
    "name": "效忠國王",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 5
        }
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：需達 6 點軍事點數並消耗 3 點軍事點數 ｜ 立即：+5 金錢、+1 個議會特權 ｜ 遊戲結束時：+3 點勝利點數",
    "militaryCost": 3,
    "militaryRequirement": 6,
    "endGameVp": 3
  },
  {
    "id": "v2_5",
    "officialNumber": 85,
    "name": "開鑿運河",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "bonus_harvest",
        "baseValue": 4
      }
    ],
    "permanentEffects": [],
    "description": "花費：2 僕人、3 金錢 ｜ 立即：免費執行點數 4 收成行動 ｜ 遊戲結束時：+5 點勝利點數",
    "cost": {
      "servant": 2,
      "coin": 3
    },
    "endGameVp": 5
  },
  {
    "id": "v2_6",
    "officialNumber": 86,
    "name": "款待外賓",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "servant": 5
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：4 木頭 ｜ 立即：+5 僕人 ｜ 遊戲結束時：+4 點勝利點數",
    "cost": {
      "wood": 4
    },
    "endGameVp": 4
  },
  {
    "id": "v2_7",
    "officialNumber": 87,
    "name": "十字軍東征",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "coin": 5,
          "faith": 1
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：需達 8 點軍事點數並消耗 4 點軍事點數 ｜ 立即：+5 金錢、+1 點信仰點數 ｜ 遊戲結束時：+5 點勝利點數",
    "militaryCost": 4,
    "militaryRequirement": 8,
    "endGameVp": 5
  },
  {
    "id": "v2_8",
    "officialNumber": 88,
    "name": "支持紅衣主教",
    "color": "venture",
    "period": 2,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 3
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：2 木頭、2 石頭、3 金錢 或 需達 7 點軍事點數並消耗 4 點軍事點數 ｜ 立即：+3 點信仰點數 ｜ 遊戲結束時：+4 點勝利點數",
    "cost": {
      "wood": 2,
      "stone": 2,
      "coin": 3
    },
    "militaryRequirement": 7,
    "militaryCost": 4,
    "endGameVp": 4
  },
  {
    "id": "v3_1",
    "officialNumber": 89,
    "name": "僱傭傭兵團",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 7
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：8 金錢 ｜ 立即：+7 點軍事點數 ｜ 遊戲結束時：+6 點勝利點數",
    "cost": {
      "coin": 8
    },
    "endGameVp": 6
  },
  {
    "id": "v3_2",
    "officialNumber": 90,
    "name": "修繕大教堂",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "bonus_tower_action",
        "allowedColors": [],
        "baseValue": 7
      },
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 1
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 木頭、3 石頭、3 金錢 ｜ 立即：免費執行點數 7 任一高塔行動、+1 點信仰點數 ｜ 遊戲結束時：+5 點勝利點數",
    "cost": {
      "wood": 3,
      "stone": 3,
      "coin": 3
    },
    "endGameVp": 5
  },
  {
    "id": "v3_3",
    "officialNumber": 91,
    "name": "修築高塔",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "military": 4
        }
      },
      {
        "kind": "council_privilege",
        "count": 1,
        "mustBeDifferent": true
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 石頭 ｜ 立即：+4 點軍事點數、+1 個議會特權 ｜ 遊戲結束時：+4 點勝利點數",
    "cost": {
      "stone": 6
    },
    "endGameVp": 4
  },
  {
    "id": "v3_4",
    "officialNumber": 92,
    "name": "委託聖藝",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 3
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：6 木頭 ｜ 立即：+3 點信仰點數 ｜ 遊戲結束時：+3 點勝利點數",
    "cost": {
      "wood": 6
    },
    "endGameVp": 3
  },
  {
    "id": "v3_5",
    "officialNumber": 93,
    "name": "軍事征服",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "wood": 3,
          "stone": 3,
          "coin": 3
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：需達 12 點軍事點數並消耗 6 點軍事點數 ｜ 立即：+3 木頭、+3 石頭、+3 金錢 ｜ 遊戲結束時：+7 點勝利點數",
    "militaryCost": 6,
    "militaryRequirement": 12,
    "endGameVp": 7
  },
  {
    "id": "v3_6",
    "officialNumber": 94,
    "name": "整修道路",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "bonus_production",
        "baseValue": 3
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 僕人、4 金錢 ｜ 立即：免費執行點數 3 生產行動 ｜ 遊戲結束時：+5 點勝利點數",
    "cost": {
      "servant": 3,
      "coin": 4
    },
    "endGameVp": 5
  },
  {
    "id": "v3_7",
    "officialNumber": 95,
    "name": "聖戰",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 4
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：需達 15 點軍事點數並消耗 8 點軍事點數 ｜ 立即：+4 點信仰點數 ｜ 遊戲結束時：+8 點勝利點數",
    "militaryCost": 8,
    "militaryRequirement": 15,
    "endGameVp": 8
  },
  {
    "id": "v3_8",
    "officialNumber": 96,
    "name": "支持教宗",
    "color": "venture",
    "period": 3,
    "immediateEffects": [
      {
        "kind": "gain_resources",
        "resources": {
          "faith": 2
        }
      }
    ],
    "permanentEffects": [],
    "description": "花費：3 木頭、3 石頭、4 金錢 或 需達 10 點軍事點數並消耗 5 點軍事點數 ｜ 立即：+2 點信仰點數 ｜ 遊戲結束時：+10 點勝利點數",
    "cost": {
      "wood": 3,
      "stone": 3,
      "coin": 4
    },
    "militaryRequirement": 10,
    "militaryCost": 5,
    "endGameVp": 10
  }
];

export const ALL_CARDS_WITH_SPECIAL: CardDefinition[] = [
  ...ALL_CARDS,
  ...SPECIAL_CARDS,
];

export const ALL_CARDS_WITH_EXPANSIONS: CardDefinition[] = [
  ...ALL_CARDS,
  ...SPECIAL_CARDS,
  ...PAZZI_CARDS,
  ...KS_CARDS,
];

export const CARD_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
  ALL_CARDS_WITH_EXPANSIONS.map((card) => [card.id, card])
);

export function getCardById(cardId: string): CardDefinition | undefined {
  return CARD_BY_ID[cardId];
}

export function getCardsByColor(color: CardColor): CardDefinition[] {
  return ALL_CARDS.filter((card) => card.color === color);
}

export function getCardsByColorAndPeriod(
  color: CardColor,
  period: Period
): CardDefinition[] {
  return ALL_CARDS.filter((card) => card.color === color && card.period === period);
}
