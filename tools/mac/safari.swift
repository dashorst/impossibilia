// swift safari.swift <outdir> <page.js> : measures the live game in WebKit, the engine of Safari. The window is nearly transparent, lets every click through and never takes the focus.
import Cocoa
import WebKit

let out = CommandLine.arguments[1], source = try! String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8), env = ProcessInfo.processInfo.environment
let game = env["GAME"] ?? "http://127.0.0.1:5261/", worlds = (env["WORLDS"] ?? "1 2 3 4 5 6 7 8 9 10 11").split(separator: " ").map(String.init)

final class Bench: NSObject, NSApplicationDelegate {
  var window: NSWindow!, view: WKWebView!, i = 0, turn = 0, all: [[String: Any]] = []
  func applicationDidFinishLaunching(_ n: Notification) {
    let r = NSRect(x: 0, y: 0, width: 1512, height: 860), c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
    window = NSWindow(contentRect: r, styleMask: [.borderless], backing: .buffered, defer: false); window.alphaValue = 0.02; window.ignoresMouseEvents = true; window.level = .floating
    view = WKWebView(frame: r, configuration: c); window.contentView = view; window.orderFrontRegardless(); next()
  }
  func next() {
    guard i < worlds.count else { let d = try! JSONSerialization.data(withJSONObject: all, options: [.prettyPrinted, .sortedKeys]); try! d.write(to: URL(fileURLWithPath: out + "/safari.json")); NSApp.terminate(nil); return }
    turn += 1; let mine = turn; view.load(URLRequest(url: URL(string: "\(game)?fresh&w=\(worlds[i])")!))
    DispatchQueue.main.asyncAfter(deadline: .now() + 6) { self.measure(mine) }
    DispatchQueue.main.asyncAfter(deadline: .now() + 75) { if self.turn == mine { self.finish(["error": "no answer in 75 s: is the display asleep or the screen locked?"]) } }
  }
  func measure(_ mine: Int) {
    let js = "const NEAR = 12, WIDE = 8; while (!window.game?.ready) await new Promise((r) => setTimeout(r, 100));\n" + source
    view.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { result in
      guard self.turn == mine else { return }
      switch result {
      case .failure(let e): self.finish(["error": "\(e)"])
      case .success(let v):
        guard let s = v as? String, let d = s.data(using: .utf8), var o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { self.finish(["error": "no result"]); return }
        for (k, p) in ((o["pics"] as? [String]) ?? []).enumerated() { if let c = p.firstIndex(of: ","), let b = Data(base64Encoded: String(p[p.index(after: c)...])) { try? b.write(to: URL(fileURLWithPath: "\(out)/safari-\(worlds[self.i])-\(k == 0 ? "near" : "wide").jpg")) } }
        o["pics"] = nil; self.finish(o)
      }
    }
  }
  func finish(_ r: [String: Any]) { var o = r; o["w"] = worlds[i]; all.append(o); let d = try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys]); print(String(data: d, encoding: .utf8)!); fflush(stdout); i += 1; next() }
}
let app = NSApplication.shared; app.setActivationPolicy(.accessory); let bench = Bench(); app.delegate = bench; app.run()
