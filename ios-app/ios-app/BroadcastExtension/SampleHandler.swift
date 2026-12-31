import ReplayKit
import CoreImage
import ImageIO
import UniformTypeIdentifiers

final class SampleHandler: RPBroadcastSampleHandler {

    private let appGroupID = "group.com.ultronvp.shared"
    private let context = CIContext(options: [.useSoftwareRenderer: false])
    private let minFrameInterval: TimeInterval = 1.5

    private var lastSavedAt: TimeInterval = 0
    private var isWriting = false

    override func broadcastStarted(
        withSetupInfo setupInfo: [String : NSObject]?
    ) {
        NSLog("ULTRON: Screen broadcast started")
        writeStatus(active: true)
    }

    override func broadcastPaused() {
        NSLog("ULTRON: Screen broadcast paused")
        writeStatus(active: false, paused: true)
    }

    override func broadcastResumed() {
        NSLog("ULTRON: Screen broadcast resumed")
        writeStatus(active: true, paused: false)
    }

    override func broadcastFinished() {
        NSLog("ULTRON: Screen broadcast stopped")
        writeStatus(active: false, paused: false)
    }

    override func processSampleBuffer(
        _ sampleBuffer: CMSampleBuffer,
        with sampleBufferType: RPSampleBufferType
    ) {
        guard sampleBufferType == .video else { return }

        let now = ProcessInfo.processInfo.systemUptime

        guard now - lastSavedAt >= minFrameInterval,
              !isWriting else { return }

        guard let pixelBuffer =
            CMSampleBufferGetImageBuffer(sampleBuffer) else {
            return
        }

        isWriting = true
        lastSavedAt = now

        autoreleasepool {
            defer { isWriting = false }

            guard let containerURL =
                FileManager.default.containerURL(
                    forSecurityApplicationGroupIdentifier: appGroupID
                ) else {
                return
            }

            let image = CIImage(cvPixelBuffer: pixelBuffer)

            let scale = min(
                1.0,
                1280.0 / max(image.extent.width, 1.0)
            )

            let scaledImage = scale < 1.0
                ? image.transformed(
                    by: CGAffineTransform(scaleX: scale, y: scale)
                )
                : image

            guard let cgImage = context.createCGImage(
                scaledImage,
                from: scaledImage.extent
            ) else {
                return
            }

            let frameURL = containerURL.appendingPathComponent(
                "latest_frame.jpg"
            )

            let metaURL = containerURL.appendingPathComponent(
                "latest_frame.json"
            )

            guard let destination = CGImageDestinationCreateWithURL(
                frameURL as CFURL,
                UTType.jpeg.identifier as CFString,
                1,
                nil
            ) else {
                return
            }

            let options: [CFString: Any] = [
                kCGImageDestinationLossyCompressionQuality: 0.65
            ]

            CGImageDestinationAddImage(
                destination,
                cgImage,
                options as CFDictionary
            )

            guard CGImageDestinationFinalize(destination) else {
                return
            }

            let metadata: [String: Any] = [
                "capturedAt": Date().timeIntervalSince1970,
                "width": cgImage.width,
                "height": cgImage.height
            ]

            if let data = try? JSONSerialization.data(
                withJSONObject: metadata
            ) {
                try? data.write(to: metaURL, options: .atomic)
            }

            NSLog(
                "ULTRON: Captured frame: %d bytes",
                (try? Data(contentsOf: frameURL).count) ?? 0
            )
        }
    }

    private func writeStatus(
        active: Bool,
        paused: Bool = false
    ) {
        guard let containerURL =
            FileManager.default.containerURL(
                forSecurityApplicationGroupIdentifier: appGroupID
            ) else {
            return
        }

        let statusURL = containerURL.appendingPathComponent(
            "broadcast_status.json"
        )

        let payload: [String: Any] = [
            "active": active,
            "paused": paused,
            "updatedAt": Date().timeIntervalSince1970
        ]

        if let data = try? JSONSerialization.data(
            withJSONObject: payload
        ) {
            try? data.write(to: statusURL, options: .atomic)
        }
    }
}
