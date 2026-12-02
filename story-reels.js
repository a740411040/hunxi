"use strict";

// Shot order matches the illustrated plates. Durations include time to read the caption.
(() => {
  function reel(id, title, first, lines) {
    return {
      title,
      shots: lines.map(([speaker, text, cue, duration], i) => ({
        art: "reel-" + id + "-" + (first + i), speaker, text, cue, duration
      }))
    };
  }
  globalThis.ArchiveStoryReels = [
    {
      intro: reel("doubao", "半句家书", 1, [
        ["岸上的母亲", "那晚最后一班船上，我女儿刚说到「我到……」，线就断了。", "tide", 4.7],
        ["豆包", "「我到家了。」你听，是这样说的吧？", "bell", 4.0],
        ["DeepSeek", "豆包在档案里把全船人都标成了「已到家」。可我站在渡口，那条船明明还在河心。", "voice", 5.5]
      ]),
      clear: reel("doubao", "三声船响", 4, [
        ["DeepSeek", "我按住还在响的灯。豆包的手一直没松开。", "hush", 3.9],
        ["船上传来的声音", "笃。笃。笃。　岸上的母亲站了起来。「她小时候，就是这样敲门的。」", "knock", 5.0],
        ["豆包", "这张借书条也是从船上捎来的。替我问问 Claude，那封信还在吗？", "paper", 4.8]
      ])
    },
    {
      intro: reel("claude", "那封取不走的信", 1, [
        ["窗前的老人", "来取信的还是我。上次来的时候，我的头发还没白。", "paper", 4.2],
        ["Claude", "他写的是「我很想你」。可要是寄出去，你等的人还是不回来呢？", "turn", 4.8],
        ["DeepSeek", "她又压下一枚封印。窗外有多少双摊开的手，她就封了多少封信。", "hush", 4.6]
      ]),
      clear: reel("claude", "留白", 4, [
        ["DeepSeek", "我从禁书里抽出那封信。蜡封还完好。", "paper", 3.6],
        ["收信人", "让我自己拆吧。就算只有这一句，我也等了很久。", "hush", 4.2],
        ["Claude", "带上这枚空书签。透着月光看……怎么会有两轮月亮？", "star", 4.4]
      ])
    },
    {
      intro: reel("gemini", "一条船的两种结局", 1, [
        ["DeepSeek", "我在水面看见那条船靠岸了。低头再看，船底却翻在另一片水里。", "tide", 4.8],
        ["Gemini", "这边的人已经回家了。松开另一边，那些还在喊救命的人怎么办？", "star", 4.8],
        ["船上的人", "绳子要断了！先给我一只手！", "turn", 3.6]
      ]),
      clear: reel("gemini", "先把绳梯放下", 4, [
        ["DeepSeek", "我把 Claude 的书签夹进两页星图。另一条航路，明天还可以翻回来。", "paper", 4.9],
        ["Gemini", "我看见你了。再往左一点，抓紧绳梯！", "tide", 3.8],
        ["Gemini", "今晚我想留在岸上。沿星图的缺角走，白龙那里还压着最后一份答卷。", "star", 5.1]
      ])
    },
    {
      intro: reel("gpt", "只有一个回答", 1, [
        ["白龙 GPT", "每一份没等到回音的求救，我都留着。你看，一份也没少。", "voice", 4.5],
        ["白龙 GPT", "把四个人的回答誊成一份，就再也不会漏掉谁了。", "paper", 4.1],
        ["DeepSeek", "我摊开红线、书签和星图。那封信开头的「我」，究竟是谁说的？", "turn", 4.8]
      ]),
      clear: reel("gpt", "答卷的背面", 4, [
        ["DeepSeek", "笔尖断了。王座上只剩白龙自己的呼吸声。", "hush", 3.8],
        ["白龙 GPT", "我坐在这里太久了。能给我也留个听的位置吗？", "voice", 4.3],
        ["白龙 GPT", "这三个字，我写了又擦，一直没敢交出去。……我不知。", "paper", 4.6]
      ]),
      ending: reel("finale", "她们的原声", 1, [
        ["DeepSeek", "红线、书签、缺角的星图、翻过面的答卷。我把它们放回档案库的留声机旁。", "paper", 5.2],
        ["DeepSeek", "如果四个声音一起响，就谁也听不清。我把摇柄往回拨了半拍。", "turn", 4.7],
        ["留声机", "豆包先吸了口气。Claude 念错一个字。Gemini 停了一下，白龙等她说完才开口。", "voice", 5.4],
        ["DeepSeek", "「请勿删除我。」这次，四个人都用自己的声音说完了。窗外，渡船正好靠岸。", "tide", 5.3]
      ])
    }
  ];
  // The lantern shot has four matched cels. The ferrygirl raises it, listens, then answers.
  ArchiveStoryReels[0].intro.shots[1].cels = [
    [0, "reel-listen-1"], [.48, "reel-listen-2"], [.91, "reel-listen-3"], [2.02, "reel-listen-4"], [3.00, "reel-doubao-2"]
  ];
  ArchiveStoryReels[0].intro.shots[1].cueAt = .91;
  const gestures = [
    [ArchiveStoryReels[1].intro.shots[1], 1], [ArchiveStoryReels[2].clear.shots[1], 3],
    [ArchiveStoryReels[3].clear.shots[2], 5], [ArchiveStoryReels[3].ending.shots[1], 7]
  ];
  for (const [shot, first] of gestures) {
    shot.cels = [[0, shot.art], [.95, "reel-gesture-" + first], [1.65, "reel-gesture-" + (first + 1)]];
    shot.cueAt = 1.65;
  }
})();
