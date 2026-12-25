import SwiftUI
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
    @State private var message = "ULTRON VP online. Awaiting your command."
    @State private var isSpeaking = false

    private let speaker = AVSpeechSynthesizer()

    var body: some View {
        ZStack {
            Color(red: 0.01, green: 0.04, blue: 0.10)
                .ignoresSafeArea()

            VStack(spacing: 24) {
                Text("ULTRON VP")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundColor(.cyan)

                Text("YOUR PERSONAL AI ASSISTANT")
                    .font(.caption)
                    .foregroundColor(.white.opacity(0.7))

                Spacer()

                Image(systemName: "cpu")
                    .font(.system(size: 90))
                    .foregroundColor(.cyan)
                    .shadow(color: .cyan, radius: 25)

                Text(message)
                    .font(.title3)
                    .foregroundColor(.white)
                    .multilineTextAlignment(.center)
                    .padding()

                Spacer()

                Text("LIVE SCREEN SHARING")
                    .font(.headline)
                    .foregroundColor(.cyan)

                BroadcastPicker()
                    .frame(width: 65, height: 65)

                Text("Tap to start or stop an iOS broadcast.")
                    .font(.caption)
                    .foregroundColor(.white.opacity(0.7))

                Button(isSpeaking ? "STOP VOICE" : "TEST VOICE") {
                    if isSpeaking {
                        speaker.stopSpeaking(at: .immediate)
                        isSpeaking = false
                    } else {
                        let utterance = AVSpeechUtterance(
                            string: "ULTRON systems are ready."
                        )
                        utterance.rate = 0.48
                        speaker.speak(utterance)
                        isSpeaking = true
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(.cyan)
                .foregroundColor(.black)

                Spacer()
            }
            .padding()
        }
    }
}

struct BroadcastPicker: UIViewRepresentable {
    func makeUIView(context: Context) -> RPSystemBroadcastPickerView {
        let picker = RPSystemBroadcastPickerView(
            frame: CGRect(x: 0, y: 0, width: 65, height: 65)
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
