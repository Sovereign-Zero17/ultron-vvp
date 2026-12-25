import SwiftUI
import UIKit
import ReplayKit
import AVFoundation

@main
struct UltronApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
        }
    }
}

struct ContentView: View {
    @State private var status = "SYSTEM ONLINE"
    @State private var synthesizer = AVSpeechSynthesizer()

    var body: some View {
        ZStack {
            Color(red: 0.01, green: 0.03, blue: 0.09)
                .ignoresSafeArea()

            VStack(spacing: 24) {
                Spacer()

                Image(systemName: "cpu")
                    .font(.system(size: 75))
                    .foregroundColor(.cyan)
                    .shadow(color: .cyan, radius: 20)

                Text("ULTRON VP")
                    .font(.system(size: 34, weight: .bold))
                    .tracking(4)
                    .foregroundColor(.cyan)

                Text("YOUR PERSONAL AI ASSISTANT")
                    .font(.system(size: 12, weight: .medium))
                    .tracking(2)
                    .foregroundColor(.white.opacity(0.7))

                Text(status)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(.green)
                    .padding(.top, 10)

                Spacer()

                VStack(spacing: 16) {
                    Button {
                        speakTest()
                    } label: {
                        Label("TEST VOICE", systemImage: "speaker.wave.2.fill")
                            .frame(maxWidth: .infinity)
                            .padding()
                            .background(Color.cyan.opacity(0.15))
                            .overlay(
                                RoundedRectangle(cornerRadius: 14)
                                    .stroke(Color.cyan, lineWidth: 1)
                            )
                    }
                    .foregroundColor(.cyan)

                    BroadcastPicker()
                        .frame(height: 55)
                        .background(Color.blue.opacity(0.2))
                        .clipShape(RoundedRectangle(cornerRadius: 14))

                    Text("Screen Broadcast")
                        .font(.caption)
                        .foregroundColor(.white.opacity(0.6))
                }
                .padding(.horizontal, 28)

                Spacer()

                Text("ULTRON VP • iOS")
                    .font(.caption2)
                    .tracking(2)
                    .foregroundColor(.white.opacity(0.4))
                    .padding(.bottom, 20)
            }
            .padding()
        }
    }

    private func speakTest() {
        let utterance = AVSpeechUtterance(
            string: "System check complete. ULTRON VP is online. How can I help you?"
        )
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        utterance.rate = 0.48
        synthesizer.speak(utterance)
    }
}

struct BroadcastPicker: UIViewRepresentable {
    func makeUIView(context: Context) -> RPSystemBroadcastPickerView {
        let picker = RPSystemBroadcastPickerView(
            frame: CGRect(x: 0, y: 0, width: 300, height: 55)
        )
        picker.preferredExtension = nil
        picker.showsMicrophoneButton = true
        return picker
    }

    func updateUIView(
        _ uiView: RPSystemBroadcastPickerView,
        context: Context
    ) {}
}
