import SwiftUI
import AVFoundation

private let ULTRON_API = "https://ultron-vvp-app.8n6ybvj2ck.workers.dev/.netlify/functions/ultron-ai"
private let ULTRON_APP_GROUP = "group.com.ultronvp.shared"

@main
struct UltronApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
        }
    }
}

struct ChatLine: Identifiable {
    let id = UUID()
    let role: String
    let text: String
}

struct ContentView: View {
    @State private var message = ""
    @State private var messages: [ChatLine] = [
        ChatLine(role: "model", text: "System online. I am ULTRON VP. How can I help you?")
    ]
    @State private var history: [[String: String]] = []
    @State private var isSending = false
    @State private var status = "SYSTEM ONLINE"
    @State private var voiceEnabled = true
    @State private var synthesizer = AVSpeechSynthesizer()

    var body: some View {
        ZStack {
            Color(red: 0.01, green: 0.03, blue: 0.09)
                .ignoresSafeArea()

            VStack(spacing: 14) {
                VStack(spacing: 8) {
                    Image(systemName: "cpu")
                        .font(.system(size: 48))
                        .foregroundColor(.cyan)
                        .shadow(color: .cyan, radius: 15)

                    Text("ULTRON VP")
                        .font(.system(size: 30, weight: .bold))
                        .tracking(4)
                        .foregroundColor(.cyan)

                    Text("YOUR PERSONAL AI ASSISTANT")
                        .font(.system(size: 11, weight: .medium))
                        .tracking(2)
                        .foregroundColor(.white.opacity(0.7))

                    Text(status)
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(.green)
                }
                .padding(.top, 12)

                Divider()
                    .overlay(Color.cyan.opacity(0.4))

                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(spacing: 14) {
                            ForEach(messages) { item in
                                HStack {
                                    if item.role == "model" {
                                        messageBubble(item, isAI: true)
                                        Spacer(minLength: 35)
                                    } else {
                                        Spacer(minLength: 35)
                                        messageBubble(item, isAI: false)
                                    }
                                }
                                .id(item.id)
                            }

                            if isSending {
                                HStack {
                                    Text("ULTRON is thinking...")
                                        .font(.caption)
                                        .foregroundColor(.cyan)
                                    Spacer()
                                }
                            }
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                    }
                    .onChange(of: messages.count) { _ in
                        if let last = messages.last {
                            withAnimation {
                                proxy.scrollTo(last.id, anchor: .bottom)
                            }
                        }
                    }
                }

                HStack(spacing: 10) {
                    Button {
                        voiceEnabled.toggle()
                        if !voiceEnabled {
                            synthesizer.stopSpeaking(at: .immediate)
                        }
                    } label: {
                        Image(systemName: voiceEnabled ? "speaker.wave.2.fill" : "speaker.slash.fill")
                            .foregroundColor(.cyan)
                            .font(.system(size: 20))
                    }

                    TextField("Message ULTRON...", text: $message, axis: .vertical)
                        .lineLimit(1...4)
                        .padding(12)
                        .background(Color.white.opacity(0.07))
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .foregroundColor(.white)
                        .disabled(isSending)

                    // Screen Vision button
                    Button {
                        Task {
                            await analyzeScreen()
                        }
                    } label: {
                        Image(systemName: "viewfinder")
                            .font(.system(size: 18))
                            .foregroundColor(.black)
                            .padding(13)
                            .background(Color.green)
                            .clipShape(Circle())
                    }
                    .disabled(isSending)
                    .opacity(isSending ? 0.5 : 1)

                    // Existing normal chat button
                    Button {
                        Task {
                            await sendMessage()
                        }
                    } label: {
                        Image(systemName: "paperplane.fill")
                            .font(.system(size: 18))
                            .foregroundColor(.black)
                            .padding(13)
                            .background(Color.cyan)
                            .clipShape(Circle())
                    }
                    .disabled(isSending || message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .opacity(isSending ? 0.5 : 1)
                }
                .padding(.horizontal, 14)
                .padding(.bottom, 12)
            }
        }
    }

    private func messageBubble(_ item: ChatLine, isAI: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(isAI ? "ULTRON VP" : "YOU")
                .font(.system(size: 10, weight: .bold))
                .tracking(1)
                .foregroundColor(isAI ? .cyan : .white.opacity(0.6))

            Text(item.text)
                .font(.system(size: 15))
                .foregroundColor(.white)
                .textSelection(.enabled)
        }
        .padding(13)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(isAI ? Color.cyan.opacity(0.10) : Color.blue.opacity(0.20))
        .overlay(
            RoundedRectangle(cornerRadius: 14)
                .stroke(isAI ? Color.cyan.opacity(0.5) : Color.blue.opacity(0.5), lineWidth: 1)
        )
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }

    @MainActor
    private func sendMessage() async {
        let question = message.trimmingCharacters(in: .whitespacesAndNewlines)

        guard !question.isEmpty else { return }

        message = ""
        messages.append(ChatLine(role: "user", text: question))
        isSending = true
        status = "CONNECTING TO AI..."

        defer {
            isSending = false
        }

        do {
            guard let url = URL(string: ULTRON_API) else {
                throw URLError(.badURL)
            }

            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.timeoutInterval = 60
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")

            let body: [String: Any] = [
                "action": "chat",
                "message": question,
                "history": history
            ]

            request.httpBody = try JSONSerialization.data(withJSONObject: body)

            let (data, response) = try await URLSession.shared.data(for: request)

            guard let httpResponse = response as? HTTPURLResponse else {
                throw URLError(.badServerResponse)
            }

            guard (200...299).contains(httpResponse.statusCode) else {
                let serverError = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
                let detail = serverError?["error"] as? String ?? "Server error \(httpResponse.statusCode)"
                throw NSError(domain: "ULTRON", code: httpResponse.statusCode,
                              userInfo: [NSLocalizedDescriptionKey: detail])
            }

            guard let result = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let reply = result["reply"] as? String else {
                throw URLError(.cannotParseResponse)
            }

            messages.append(ChatLine(role: "model", text: reply))

            history.append(["role": "user", "text": question])
            history.append(["role": "model", "text": reply])

            if history.count > 40 {
                history.removeFirst(history.count - 40)
            }

            status = "SYSTEM ONLINE"

            if voiceEnabled {
                speak(reply)
            }

        } catch {
            status = "CONNECTION ERROR"
            messages.append(
                ChatLine(role: "model", text: "I couldn't connect to my AI brain. \(error.localizedDescription)")
            )
        }
    }

    // Reads the latest screen frame saved by the Broadcast Extension.
    private func readLatestScreenFrame() throws -> Data {
        guard let containerURL = FileManager.default.containerURL(
            forSecurityApplicationGroupIdentifier: ULTRON_APP_GROUP
        ) else {
            throw NSError(
                domain: "ULTRON",
                code: 1001,
                userInfo: [NSLocalizedDescriptionKey: "App Group container unavailable. Check App Group entitlements."]
            )
        }

        let frameURL = containerURL.appendingPathComponent("latest_frame.jpg")

        guard FileManager.default.fileExists(atPath: frameURL.path) else {
            throw NSError(
                domain: "ULTRON",
                code: 1002,
                userInfo: [NSLocalizedDescriptionKey: "No screen frame found. Start the ULTRON screen broadcast first."]
            )
        }

        let imageData = try Data(contentsOf: frameURL)

        guard !imageData.isEmpty else {
            throw NSError(
                domain: "ULTRON",
                code: 1003,
                userInfo: [NSLocalizedDescriptionKey: "The saved screen image is empty. Please try again."]
            )
        }

        return imageData
    }

    // Sends the latest screen image to the existing Cloudflare Vision endpoint.
    @MainActor
    private func analyzeScreen() async {
        let typedQuestion = message.trimmingCharacters(in: .whitespacesAndNewlines)
        let question = typedQuestion.isEmpty
            ? "Describe what is visible on my screen and help me understand it."
            : typedQuestion

        message = ""
        messages.append(ChatLine(role: "user", text: "Screen analysis: \(question)"))
        isSending = true
        status = "CAPTURING SCREEN..."

        defer {
            isSending = false
        }

        do {
            let imageData = try readLatestScreenFrame()
            let base64Image = imageData.base64EncodedString()

            guard let url = URL(string: ULTRON_API) else {
                throw URLError(.badURL)
            }

            status = "ANALYZING SCREEN..."

            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.timeoutInterval = 90
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")

            let body: [String: Any] = [
                "action": "vision",
                "message": question,
                "image": base64Image,
                "mimeType": "image/jpeg",
                "screenContext": "This image was captured from the iPhone screen using the ULTRON VP ReplayKit broadcast.",
                "history": history
            ]

            request.httpBody = try JSONSerialization.data(withJSONObject: body)

            let (data, response) = try await URLSession.shared.data(for: request)

            guard let httpResponse = response as? HTTPURLResponse else {
                throw URLError(.badServerResponse)
            }

            guard (200...299).contains(httpResponse.statusCode) else {
                let serverError = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
                let detail = serverError?["error"] as? String ?? "Server error \(httpResponse.statusCode)"

                throw NSError(
                    domain: "ULTRON",
                    code: httpResponse.statusCode,
                    userInfo: [NSLocalizedDescriptionKey: detail]
                )
            }

            guard let result = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let reply = result["reply"] as? String else {
                throw URLError(.cannotParseResponse)
            }

            messages.append(ChatLine(role: "model", text: reply))

            history.append(["role": "user", "text": question])
            history.append(["role": "model", "text": reply])

            if history.count > 40 {
                history.removeFirst(history.count - 40)
            }

            status = "SYSTEM ONLINE"

            if voiceEnabled {
                speak(reply)
            }

        } catch {
            status = "VISION ERROR"
            messages.append(
                ChatLine(role: "model", text: "Screen analysis failed. \(error.localizedDescription)")
            )
        }
    }

    private func speak(_ text: String) {
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        utterance.rate = 0.48
        synthesizer.speak(utterance)
    }
}
