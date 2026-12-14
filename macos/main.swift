let rows = ScriptMatch.rows(for: "今天开始录制。\r\n\r\n这是一段用于跳读的稿件！\n最后我们检查实时提词。")
precondition(rows == ["今天开始录制。", "这是一段用于跳读的稿件！", "最后我们检查实时提词。"])
let matcher = ScriptMatch(rows)
precondition(matcher.position(for: "今天", after: 0) == 2)
precondition(matcher.position(for: "今天", after: 2) == nil)
precondition(matcher.position(for: "今天开始录制", after: 2) == matcher.start(of: 1))
precondition(matcher.line(at: matcher.start(of: 1)) == 1)
precondition(matcher.position(for: "最后我们检查", after: 2) == matcher.start(of: 2) + 6)
precondition(matcher.position(for: "无关对话", after: 2) == nil)
precondition(matcher.position(for: "最后我们检查实时提词", after: matcher.start(of: 2)) == matcher.characters.count)
let english = ScriptMatch(["Hello there!", "Welcome back."])
precondition(english.position(for: "HELLO, there", after: 0) == english.start(of: 1))
precondition(english.position(for: "welcome back", after: english.start(of: 1)) == english.characters.count)
precondition(ScriptMatch([]).position(for: "今天", after: 0) == nil)
print("通过：普通话、英语、停顿、跳句、标点与空稿件")

import AppKit
let example = "想一想，今天说点什么好呢？停一停，再接着读。网上发布了3个App，朗读的时候跟着箭头走，别急着念完。\n第二段开始。Hello, World! 🌿 Hello again. Here is a verylongwordforwrapping, and a big number 123456789.\r\n最后一行。"
for width in [360.0, 480, 680, 800, 960, 1200] {
    for size in [18.0, 30, 34, 48, 60, 72] {
        let layout = ReadingLayout(width: width, size: size)
        let r = layout.rows(example)
        let m = ScriptMatch(r)
        precondition(m.characters == ScriptMatch.normalize(example))
        for (idx, row) in r.enumerated() {
            let width = (row as NSString).size(withAttributes: [.font: layout.font]).width
            precondition(width <= layout.available + 2, "width \(width) > \(layout.available), \(row)")
            precondition(m.line(at: m.start(of: idx)) == idx)
        }
    }
}
print("通过：36 组窗口宽度与字号，逐行进度、重排和逐字完整性")
