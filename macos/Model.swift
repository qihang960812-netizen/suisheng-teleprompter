import SwiftUI
import AppKit
import AVFoundation
import Speech
import UniformTypeIdentifiers

struct ScriptMatch {
    let characters: [Character]
    let lines: [Int]
    let starts: [Int]

    init(_ script: [String]) {
        var characters: [Character] = []
        var lines: [Int] = []
        var starts: [Int] = []
        for (index, line) in script.enumerated() {
            starts.append(characters.count)
            let normalized = Self.normalize(line)
            characters.append(contentsOf: normalized)
            lines.append(contentsOf: repeatElement(index, count: normalized.count))
        }
        self.characters = characters
        self.lines = lines
        self.starts = starts
    }

    static func rows(for script: String) -> [String] {
        var rows: [String] = []
        var buffer = ""
        func flush() {
            let text = buffer.trimmingCharacters(in: .whitespacesAndNewlines)
            if !normalize(text).isEmpty { rows.append(text) }
            buffer = ""
        }
        for character in script {
            if character.isNewline {
                flush()
            } else {
                buffer.append(character)
                if "。！？!?；;".contains(character) || (buffer.count >= 42 && "，、,:： ".contains(character)) || buffer.count >= 72 {
                    flush()
                }
            }
        }
        flush()
        return rows
    }

    static func normalize(_ string: String) -> [Character] {
        Array(string.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: nil)
            .filter { $0.isLetter || $0.isNumber })
    }

    func position(for transcript: String, after cursor: Int) -> Int? {
        let tail = Self.normalize(transcript).suffix(24)
        guard tail.count >= 2, cursor < characters.count else { return nil }
        let start = max(0, cursor - 22)
        let end = min(characters.count, cursor + 260)
        guard end > start else { return nil }
        for length in stride(from: tail.count, through: 2, by: -1) {
            let phrase = tail.suffix(length)
            if length < 4 && !phrase.allSatisfy({ $0.unicodeScalars.contains { (0x3400...0x9FFF).contains($0.value) } }) {
                continue
            }
            let limit = length <= 3 ? min(end, cursor + 16) : end
            guard limit - length >= start else { continue }
            var best: Int?
            for offset in start...(limit - length) where characters[offset..<(offset + length)].elementsEqual(phrase) {
                let next = offset + length
                if best == nil || abs(next - cursor) < abs((best ?? cursor) - cursor) { best = next }
            }
            if let best { return best > cursor ? best : nil }
        }
        return nil
    }

    func line(at cursor: Int) -> Int? {
        guard !lines.isEmpty else { return nil }
        return lines[min(cursor, lines.count - 1)]
    }

    func start(of line: Int) -> Int {
        starts.indices.contains(line) ? starts[line] : characters.count
    }
}

final class SpeechTracker: ObservableObject {
    @Published var message = "就绪"
    @Published var listening = false
    private let engine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var task: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var tapped = false
    private var generation = UUID()
    @Published private(set) var active = false

    func stop() {
        active = false
        generation = UUID()
        tearDown()
        message = "已暂停"
    }

    private func tearDown() {
        if engine.isRunning { engine.stop() }
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        request?.endAudio()
        task?.cancel()
        task = nil
        request = nil
        listening = false
    }

    func start(locale: String, offline: Bool, receive: @escaping (String) -> Void) {
        stop()
        active = true
        let token = generation
        message = "正在请求语音权限…"
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self, self.generation == token else { return }
                guard status == .authorized else {
                    self.message = "请在系统设置中允许语音识别"
                    self.active = false
                    return
                }
                AVCaptureDevice.requestAccess(for: .audio) { granted in
                    DispatchQueue.main.async {
                        guard self.generation == token else { return }
                        guard granted else {
                            self.message = "请在系统设置中允许麦克风"
                            self.active = false
                            return
                        }
                        self.recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale))
                        self.begin(offline: offline, receive: receive, retries: 0)
                    }
                }
            }
        }
    }

    private func begin(offline: Bool, receive: @escaping (String) -> Void, retries: Int) {
        guard active, let recognizer else { active = false; message = "当前语言的语音识别不可用"; return }
        if offline && !recognizer.supportsOnDeviceRecognition {
            message = "此系统不支持该语言的离线识别，可关闭「仅本机」后重试"
            active = false
            return
        }
        if !recognizer.isAvailable && !offline {
            message = "语音识别服务暂时不可用"
            active = false
            return
        }
        let token = UUID()
        generation = token
        let audio = SFSpeechAudioBufferRecognitionRequest()
        audio.shouldReportPartialResults = true
        audio.requiresOnDeviceRecognition = offline || recognizer.supportsOnDeviceRecognition
        audio.taskHint = .dictation
        request = audio
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.channelCount > 0, format.sampleRate > 0 else {
            tearDown()
            active = false
            message = "没有可用的麦克风"
            return
        }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in audio.append(buffer) }
        tapped = true
        do {
            engine.prepare()
            try engine.start()
        } catch {
            tearDown()
            active = false
            message = "麦克风启动失败：\(error.localizedDescription)"
            return
        }
        listening = true
        message = audio.requiresOnDeviceRecognition ? "实时跟读 · 本机识别" : "实时跟读 · 系统语音服务"
        task = recognizer.recognitionTask(with: audio) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self, self.generation == token, self.active else { return }
                if let result { receive(result.bestTranscription.formattedString) }
                guard self.generation == token, self.active else { return }
                guard error != nil || result?.isFinal == true else { return }
                let nextRetries = error != nil && result == nil ? retries + 1 : 0
                let nextToken = UUID()
                self.generation = nextToken
                self.tearDown()
                guard nextRetries <= 2 else {
                    self.active = false
                    self.message = "识别已中断，请检查麦克风或网络后重试"
                    return
                }
                self.message = "正在重新连接语音识别…"
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                    guard self.generation == nextToken else { return }
                    self.begin(offline: offline, receive: receive, retries: nextRetries)
                }
            }
        }
    }
}

final class Camera: ObservableObject {
    let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "camera.preview")
    @Published var enabled = false
    @Published var message = ""
    private var configured = false

    func toggle() {
        if enabled {
            stop()
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { [weak self] access in
            guard let self else { return }
            guard access else {
                DispatchQueue.main.async { self.message = "请在系统设置中允许摄像头" }
                return
            }
            self.queue.async {
                if !self.configured {
                    guard let device = AVCaptureDevice.default(for: .video),
                          let input = try? AVCaptureDeviceInput(device: device),
                          self.session.canAddInput(input) else {
                        DispatchQueue.main.async { self.message = "没有可用的摄像头" }
                        return
                    }
                    self.session.addInput(input)
                    self.configured = true
                }
                if !self.session.isRunning { self.session.startRunning() }
                DispatchQueue.main.async {
                    self.enabled = self.session.isRunning
                    self.message = self.enabled ? "" : "无法启动摄像头"
                }
            }
        }
    }

    func stop() {
        enabled = false
        queue.async { if self.session.isRunning { self.session.stopRunning() } }
    }
}

final class PreviewView: NSView {
    let preview = AVCaptureVideoPreviewLayer()
    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        preview.videoGravity = .resizeAspectFill
        layer?.addSublayer(preview)
    }
    required init?(coder: NSCoder) { nil }
    override func layout() {
        super.layout()
        preview.frame = bounds
    }
}

struct CameraPreview: NSViewRepresentable {
    let session: AVCaptureSession
    func makeNSView(context: Context) -> PreviewView {
        let view = PreviewView(frame: .zero)
        view.preview.session = session
        return view
    }
    func updateNSView(_ view: PreviewView, context: Context) {}
}

