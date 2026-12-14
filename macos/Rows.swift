import AppKit
import CoreText

struct ReadingLayout: Equatable {
    let width: CGFloat
    let size: CGFloat
    var inset: CGFloat { min(65, width * 0.084) }
    var available: CGFloat { max(size * 2, width - 2 * inset - 5) }
    var font: NSFont { NSFont(name: "PingFangSC-Semibold", size: size) ?? NSFont.systemFont(ofSize: size, weight: .semibold) }

    func rows(_ script: String) -> [String] {
        var result: [String] = []
        let opening = CharacterSet(charactersIn: "“‘（《【「『")
        let closing = CharacterSet(charactersIn: "，。；：？！、,.!?:;”’）》】」』…%％")
        let stop = CharacterSet(charactersIn: "，。；：？！、!?;")
        for paragraph in script.split(whereSeparator: { $0.isNewline }) {
            let string = paragraph.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
            guard !string.isEmpty else { continue }
            let source = string as NSString
            let attributes = NSAttributedString(string: string, attributes: [.font: font])
            let setter = CTTypesetterCreateWithAttributedString(attributes)
            var start = 0
            while start < source.length {
                var length = CTTypesetterSuggestLineBreak(setter, start, available)
                if length < 1 { length = source.rangeOfComposedCharacterSequence(at: start).length }
                var end = start + length
                if end < source.length {
                    let range = NSRange(location: start, length: length)
                    let mark = source.rangeOfCharacter(from: stop, options: .backwards, range: range)
                    if mark.location != NSNotFound, NSMaxRange(mark) - start >= max(3, Int(Double(length) * 0.42)) {
                        end = NSMaxRange(mark)
                    }
                    while end > start + 2 && end < source.length {
                        let suffix = source.rangeOfComposedCharacterSequence(at: end)
                        let prev = source.rangeOfComposedCharacterSequence(at: end - 1)
                        if source.rangeOfCharacter(from: closing, options: [], range: suffix).location == NSNotFound &&
                           source.rangeOfCharacter(from: opening, options: [], range: prev).location == NSNotFound { break }
                        end = prev.location
                    }
                    if source.length - end == 1 && end - start > 3 {
                        let prev = source.rangeOfComposedCharacterSequence(at: end - 1)
                        if source.rangeOfCharacter(from: closing, options: [], range: prev).location == NSNotFound { end = prev.location }
                    }
                }
                let part = source.substring(with: NSRange(location: start, length: end - start)).trimmingCharacters(in: .whitespaces)
                if !ScriptMatch.normalize(part).isEmpty { result.append(part) }
                start = end
            }
        }
        return result
    }
}
