import Combine
import AppKit
import SwiftUI
import UniformTypeIdentifiers
import AVFoundation
import Speech

extension Color {
    static let night = Color(red: 11/255, green: 17/255, blue: 32/255)
    static let pad = Color(red: 24/255, green: 34/255, blue: 56/255)
    static let ink = Color(red: 246/255, green: 248/255, blue: 254/255)
    static let sub = Color(red: 161/255, green: 174/255, blue: 198/255)
    static let cue = Color(red: 158/255, green: 220/255, blue: 255/255)
    static let go = Color(red: 52/255, green: 94/255, blue: 222/255)
    static let past = Color(red: 108/255, green: 125/255, blue: 154/255)
    static let spoken = Color(red: 105/255, green: 153/255, blue: 191/255)
}

struct Arrow: Shape {
    func path(in rect: CGRect) -> Path {
        Path { p in
            for y in [4.0,10.0] {
                p.move(to: .init(x: 6, y: y))
                p.addLine(to: .init(x: 18, y: y+8))
                p.addLine(to: .init(x: 30, y: y))
            }
        }
    }
}

struct Readout: View {
    let rows: [String]
    let match: ScriptMatch
    let cursor: Int
    let layout: ReadingLayout
    let spacing: CGFloat
    let anchor: CGFloat
    let mirror: Bool
    let seek: (Int) -> Void
    @Environment(\.accessibilityReduceMotion) var reduceMotion
    private var current: Int { match.line(at: cursor) ?? 0 }

    func rendered(_ n: Int) -> Text {
        let text = rows[n]
        if n != current { return Text(verbatim: text).foregroundColor(n < current ? .past : .ink) }
        var left = cursor - match.start(of: n)
        var pivot = text.startIndex
        while pivot < text.endIndex && left > 0 {
            left -= ScriptMatch.normalize(String(text[pivot])).count
            pivot = text.index(after: pivot)
        }
        var label = AttributedString()
        var said = AttributedString(text[..<pivot])
        said.foregroundColor = .spoken
        label += said
        var unread = AttributedString(text[pivot...])
        unread.foregroundColor = .cue
        label += unread
        return Text(label)
    }

    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            let height = geo.size.height
            let step = round(layout.size * spacing / 100)
            let mid = max(step/2 + 3, min(height - 48 - step/2, round(height * anchor / 100)))
            let first = max(0, current - Int(mid/step) - 3)
            let last = min(rows.count, current + Int((height - mid)/step) + 4)
            ZStack {
                ZStack {
                    LinearGradient(colors: [Color(red: 0.145, green: 0.3, blue: 0.46).opacity(0.78), Color(red: 0.12, green: 0.23, blue: 0.35).opacity(0.64), Color.pad.opacity(0.18)], startPoint: .leading, endPoint: .trailing)
                        .frame(height: step).position(x: width/2, y: mid)
                    Image(systemName: "arrowtriangle.right.fill")
                        .font(.system(size: min(19,layout.size * 0.5),weight: .bold))
                        .foregroundStyle(LinearGradient(colors: [.white,.cue,.go], startPoint: .topLeading, endPoint: .bottomTrailing))
                        .position(x: layout.inset * 0.45, y: mid)
                    ZStack {
                        ForEach(first..<max(first,last), id: \.self) { n in
                            Button { seek(n) } label: {
                                rendered(n)
                                    .font(Font(layout.font)).lineLimit(1).minimumScaleFactor(0.86)
                                    .frame(width: max(1, width - 2 * layout.inset), height: step, alignment: .leading)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(n == current ? "当前行，\(rows[n])" : rows[n])
                            .position(x: width/2, y: mid + CGFloat(n - current) * step)
                            .transition(.identity)
                        }
                    }
                    .animation(reduceMotion ? nil : .easeOut(duration: 0.22), value: current)
                    .mask(
                        LinearGradient(stops: [
                            .init(color: .clear, location: 0),
                            .init(color: .white, location: max(0, (mid - step/2 - 2)/max(1,height))),
                            .init(color: .white, location: min(1,max(0.62,(mid + step/2)/max(1,height)))),
                            .init(color: .clear, location: min(1,max(0.9,(mid + step/2)/max(1,height))))
                        ], startPoint: .top, endPoint: .bottom)
                    )
                }
                .scaleEffect(x: mirror ? -1 : 1,y: 1)
                .simultaneousGesture(DragGesture(minimumDistance: 14).onEnded { drag in
                    let delta = Int((-drag.translation.height/step).rounded())
                    if delta != 0 { seek(min(rows.count-1,max(0,current+delta))) }
                })
                if current + 1 < rows.count {
                    Button { seek(current + 1) } label: {
                        Arrow().stroke(LinearGradient(colors: [Color(red: 0.50,green: 0.73,blue: 1.0).opacity(0.12),Color(red: 0.68,green: 0.92,blue: 1.0)], startPoint: .top, endPoint: .bottom), style: StrokeStyle(lineWidth: 2.9, lineCap: .round, lineJoin: .round))
                            .frame(width: 36,height: 22).shadow(color: .night, radius: 4)
                            .frame(width: 78, height: 42).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).help("下一行").accessibilityLabel("下一行")
                    .position(x: width/2, y: max(22, height-22))
                }
            }
            .clipped()
        }
    }
}

// Use the standard property wrapper on macOS 13 and Command Line Tools.
private typealias ViewState<Value> = SwiftUI.State<Value>

struct Studio: View {
    enum Mode: String, CaseIterable { case voice = "语音跟读", pace = "匀速滚动" }
    @AppStorage("script") private var script = """
    点右上角「编辑稿子」，
    粘贴你的口播稿。
    选好「语音跟读」，点「开始跟读」。
    你读到哪儿，蓝色就跟到哪儿。
    停下来想一想，稿子也会等你。
    点下面的箭头，直接读下一行。
    想按固定节奏读，
    也可以切换到「匀速滚动」。
    """
    @AppStorage("locale") private var locale = "zh-CN"
    @AppStorage("offline") private var offline = true
    @AppStorage("speed") private var speed = 165.0
    @AppStorage("fontSize") private var fontSize = 34.0
    @AppStorage("rowSpacing") private var spacing = 160.0
    @AppStorage("guideHeight") private var anchor = 24.0
    @StateObject private var speech = SpeechTracker()
    @StateObject private var camera = Camera()
    @ViewState private var mode: Mode?
    @ViewState private var chosen: Mode = .voice
    @ViewState private var rows: [String] = []
    @ViewState private var match = ScriptMatch([])
    @ViewState private var cursor = 0
    @ViewState private var progress = 0.0
    @ViewState private var width: CGFloat = 940
    @ViewState private var mirror = false
    @ViewState private var focus = false
    @ViewState private var editing = false
    @ViewState private var settings = false
    @ViewState private var importing = false
    @ViewState private var status = ""
    @ViewState private var clearedScript: String?
    @ViewState private var elapsed: Double = 0
    @ViewState private var previousTick = Date()
    @ViewState private var sliding = false
    @ViewState private var resumeAfterSlide: Mode?
    @FocusState private var typing: Bool
    private let timer = Timer.publish(every: 0.1, on: .main, in: .common).autoconnect()
    private var layout: ReadingLayout { ReadingLayout(width: width, size: fontSize) }
    private var fraction: Double { min(1,Double(cursor)/Double(max(match.characters.count,1))) }
    private var line: Int { match.line(at: cursor) ?? 0 }
    private var note: String {
        if !camera.message.isEmpty { return camera.message }
        if !status.isEmpty { return status }
        if mode == .voice { return speech.message }
        if mode == .pace { return "匀速滚动 · \(Int(speed)) 字/分钟" }
        if rows.isEmpty { return "" }
        if cursor > 0 { return "已暂停 · 第 \(line+1) 行，共 \(rows.count) 行" }
        return "\(match.characters.count) 字 · 点任意一行可定位"
    }
    private var actionName: String {
        if mode != nil { return "暂停" }
        if fraction == 1 { return "再读一遍" }
        return (cursor > 0 ? "继续" : "开始") + (chosen == .voice ? "跟读" : "滚动")
    }

    var body: some View {
        VStack(spacing: 0) {
            top
            HStack(spacing: 0) {
                if editing && !focus { editor }
                VStack(spacing: 0) {
                    monitor
                    controls
                }
                .frame(maxWidth: 1000)
                .frame(maxWidth: .infinity)
            }
        }
        .foregroundStyle(Color.ink)
        .background(Color.night)
        .preferredColorScheme(.dark)
        .frame(minWidth: 820, minHeight: 550)
        .tint(Color.cue)
        .onAppear { reflow() }
        .onChange(of: script) { _ in pause(); cursor = 0; elapsed = 0; progress = 0; status = ""; reflow() }
        .onChange(of: fontSize) { _ in reflow() }
        .onChange(of: locale) { _ in if mode == .voice { play(.voice) } }
        .onChange(of: offline) { _ in if mode == .voice { play(.voice) } }
        .onChange(of: speech.active) { active in
            if !active && mode == .voice { mode = nil; status = speech.message }
        }
        .onDisappear { pause(); camera.stop() }
        .onReceive(timer) { date in
            guard let mode else { return }
            let delta = min(0.5, max(0, date.timeIntervalSince(previousTick)))
            previousTick = date
            if mode == .pace || speech.listening { elapsed += delta }
            if mode == .pace {
                progress += speed / 60 * delta
                move(to: min(Int(progress), match.characters.count))
            }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.plainText], allowsMultipleSelection: false) { result in
            do {
                guard let url = try result.get().first else { return }
                let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let data = try Data(contentsOf: url)
                guard let content = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .utf16) else {
                    status = "无法读取该 TXT 编码"; return
                }
                script = content
            } catch { status = error.localizedDescription }
        }
    }

    private var top: some View {
        HStack(spacing: 26) {
            if !focus {
                HStack(spacing: 10) {
                    Image("Suisheng").resizable().frame(width: 32, height: 32).clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
                    Text("随声提词").font(.system(size: 18, weight: .semibold))
                }
                Spacer()
                Button { camera.toggle() } label: {
                    Label(camera.enabled ? "关闭预览" : "摄像头预览", systemImage: camera.enabled ? "video.fill" : "video")
                }
                Button { mirror.toggle() } label: {
                    Label("镜像", systemImage: "arrow.left.and.right").foregroundStyle(mirror ? Color.cue : Color.ink)
                }
                Button { editing.toggle(); typing = editing } label: {
                    Label(editing ? "完成编辑" : "编辑稿子", systemImage: editing ? "checkmark" : "square.and.pencil")
                        .foregroundStyle(editing ? Color.cue : Color.ink)
                }
                .keyboardShortcut("e", modifiers: .command)
            } else { Spacer() }
            Button { focus.toggle(); typing = false } label: {
                Image(systemName: focus ? "arrow.down.right.and.arrow.up.left" : "viewfinder")
                    .font(.system(size: 20, weight: .medium))
                    .accessibilityLabel(focus ? "退出专注" : "专注模式")
            }.help(focus ? "退出专注" : "专注模式")
        }
        .font(.system(size: 14, weight: .medium))
        .buttonStyle(.plain).padding(.horizontal, 34).frame(height: focus ? 44 : 66)
    }

    private var editor: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("稿件").font(.headline)
                Spacer()
                Button { importing = true } label: { Label("导入 TXT", systemImage: "square.and.arrow.down") }
                if script.isEmpty, let clearedScript {
                    Button { script = clearedScript; self.clearedScript = nil } label: {
                        Label("撤销清空", systemImage: "arrow.uturn.backward")
                    }
                } else {
                    Button { clearedScript = script; script = "" } label: {
                        Label("清空", systemImage: "trash")
                    }.disabled(script.isEmpty)
                }
            }
            .buttonStyle(.borderless)
            TextEditor(text: $script).focused($typing)
                .font(.system(size: 16))
                .lineSpacing(5)
                .scrollContentBackground(.hidden)
                .padding(10)
                .background(Color.pad, in: RoundedRectangle(cornerRadius: 12))
                .accessibilityLabel("口播稿")
            Text("\(match.characters.count) 字 · 自动保存到本机").font(.caption).foregroundStyle(Color.sub)
        }
        .padding(18)
        .frame(width: 300)
    }

    private var monitor: some View {
        GeometryReader { geo in
            ZStack {
                Color.night
                if camera.enabled {
                    CameraPreview(session: camera.session)
                    Color.black.opacity(0.56)
                }
                if rows.isEmpty {
                    Button { editing = true; typing = true } label: {
                        Label("输入或导入稿件", systemImage: "square.and.pencil")
                            .font(.title3).padding().background(Color.pad,in: RoundedRectangle(cornerRadius: 13))
                    }.buttonStyle(.plain)
                } else {
                    Readout(rows: rows, match: match, cursor: cursor, layout: layout, spacing: spacing, anchor: anchor, mirror: mirror, seek: seek)
                        .padding(.bottom,focus ? 0 : 22)
                }
                if !focus {
                    Text(note).font(.system(size: 13)).foregroundStyle(Color.sub).lineLimit(1)
                        .frame(maxWidth: .infinity,maxHeight: .infinity,alignment: .bottom).allowsHitTesting(false)
                }
            }
            .clipped()
            .onAppear { width = geo.size.width; reflow() }
            .onChange(of: geo.size.width) { w in width = w; reflow() }
        }
    }

    private var controls: some View {
        VStack(spacing: 8) {
            if !focus {
                HStack {
                    Menu {
                        ForEach(Mode.allCases, id: \.self) { option in
                            Button {
                                if chosen != option { pause(); status = ""; chosen = option }
                            } label: {
                                if chosen == option { Label(option.rawValue, systemImage: "checkmark") }
                                else { Text(option.rawValue) }
                            }
                        }
                    } label: {
                        HStack(spacing: 7) {
                            Image(systemName: chosen == .voice ? "waveform" : "metronome").foregroundStyle(Color.cue)
                            Text(chosen.rawValue)
                            Image(systemName: "chevron.down").font(.system(size: 12)).foregroundStyle(Color.sub)
                        }
                    }
                    .menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
                    .accessibilityLabel("提词模式")
                    Spacer()
                    Text(String(format: "%02d:%02d", Int(elapsed)/60,Int(elapsed)%60))
                        .foregroundStyle(Color.sub)
                    Divider().frame(height: 13).padding(.horizontal, 6)
                    Text("\(Int(fraction*100))%").frame(minWidth: 40,alignment: .trailing)
                }.font(.system(size: 15, weight: .medium)).monospacedDigit().frame(height: 26)
                Slider(value: Binding(get: { fraction }, set: { newValue in
                    cursor = min(match.characters.count,max(0,Int((newValue * Double(match.characters.count)).rounded())))
                    progress = Double(cursor)
                    status = ""
                }), in: 0...1) { sliding in
                    self.sliding = sliding
                    if sliding { resumeAfterSlide = mode; pause() }
                    else if let resumeAfterSlide, fraction < 1 { play(resumeAfterSlide) }
                }
                .controlSize(.small)
                .accessibilityLabel("提词进度")
                .disabled(rows.isEmpty)
            } else if mode == .voice && !speech.listening || !status.isEmpty {
                Text(note).font(.callout).foregroundStyle(Color.sub)
            }
            HStack(spacing: 13) {
                Button { seek(0); elapsed = 0 } label: {
                    Image(systemName: "backward.end.fill").font(.system(size: 18))
                        .frame(width: 56, height: 52).background(Color.pad, in: RoundedRectangle(cornerRadius: 15))
                }
                .help("回到开头").accessibilityLabel("回到开头")
                .disabled(rows.isEmpty)
                Button {
                    typing = false
                    if mode != nil { pause() } else { play(chosen) }
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: mode == nil ? (chosen == .voice ? "mic.fill" : "play.fill") : "pause.fill")
                        Text(actionName)
                    }
                    .font(.system(size: 17,weight: .semibold))
                    .foregroundStyle(Color.white).frame(maxWidth: .infinity).frame(height: 52)
                    .background(mode == nil ? Color.go : Color(red: 0.14,green: 0.28,blue: 0.58),in: RoundedRectangle(cornerRadius: 15))
                }
                .disabled(rows.isEmpty)
                .keyboardShortcut(.return,modifiers: .command)
                .help("开始或暂停 ⌘↩")
                Button { settings.toggle() } label: {
                    Text("Aa").font(.system(size: 21,weight: .medium))
                        .frame(width: 56,height: 52).background(Color.pad,in: RoundedRectangle(cornerRadius: 15))
                }.accessibilityLabel("字号与速度").help("字号、行距、语速与识别设置")
                    .popover(isPresented: $settings) { preferences }
            }
            .buttonStyle(.plain)
            .frame(maxWidth: focus ? 390 : .infinity)
            .padding(.top,4)
        }.padding(.horizontal, min(38,width*0.055)).padding(.top, 12).padding(.bottom, 20)
    }

    private func adjust(_ label: String, value: Binding<Double>, limits: ClosedRange<Double>, step: Double, unit: String) -> some View {
        HStack {
            Text(label).frame(width: 48,alignment: .leading)
            Slider(value: value,in: limits,step: step).accessibilityLabel(label)
            Text("\(Int(value.wrappedValue))\(unit)").monospacedDigit().foregroundStyle(Color.cue).frame(width: 86,alignment: .trailing)
        }
    }

    private var preferences: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("显示与跟读").font(.headline)
                Spacer()
                Button("完成") { settings = false }
            }
            adjust("字号", value: $fontSize, limits: 18...72,step: 2,unit: " pt")
            adjust("行距", value: $spacing,limits: 130...210,step: 5,unit: "%")
            adjust("读稿线", value: $anchor,limits: 12...62,step: 1,unit: "%")
            adjust("语速", value: $speed,limits: 45...450,step: 5,unit: " 字/分")
            Divider()
            Picker("识别语言", selection: $locale) {
                Text("普通话").tag("zh-CN")
                Text("英语").tag("en-US")
            }
            Toggle("仅本机识别", isOn: $offline)
            Button("恢复默认显示") { fontSize = 34; spacing = 160; anchor = 24; speed = 165; mirror = false }
                .buttonStyle(.borderless)
        }
        .padding(20).frame(width: 355).preferredColorScheme(.dark)
    }

    private func reflow() {
        guard width > 2 * fontSize else { return }
        rows = layout.rows(script)
        match = ScriptMatch(rows)
        cursor = min(match.characters.count, cursor)
    }

    private func seek(_ index: Int) {
        guard rows.indices.contains(index) else { return }
        cursor = match.start(of: index)
        progress = Double(cursor)
        status = ""
        if mode == .voice { play(.voice) }
    }

    private func move(to next: Int) {
        cursor = next
        if cursor >= match.characters.count { pause(); status = "已读完" }
    }

    private func pause() {
        mode = nil
        speech.stop()
    }

    private func play(_ selection: Mode) {
        guard !match.characters.isEmpty else { return }
        pause()
        if cursor >= match.characters.count { seek(0); elapsed = 0 }
        mode = selection
        previousTick = Date()
        status = ""
        if selection == .voice {
            speech.start(locale: locale, offline: offline) { transcript in
                guard mode == .voice, let next = match.position(for: transcript, after: cursor) else { return }
                move(to: next)
            }
        } else { progress = Double(cursor) }
    }
}

@main
struct BitStudyTeleprompter: App {
    var body: some Scene {
        Window("随声提词",id: "studio") { Studio() }
            .defaultSize(width: 1000, height: 720)

    }
}
