import ReplayKit
import CoreImage
import ImageIO

final class SampleHandler: RPBroadcastSampleHandler {

    private let context = CIContext()

    override func broadcastStarted(
        withSetupInfo setupInfo: [String : NSObject]?
    ) {
        NSLog("ULTRON: Screen broadcast started")
    }

    override func broadcastPaused() {
        NSLog("ULTRON: Screen broadcast paused")
    }

    override func broadcastResumed() {
        NSLog("ULTRON: Screen broadcast resumed")
    }

    override func broadcastFinished() {
        NSLog("ULTRON: Screen broadcast stopped")
    }

    override func processSampleBuffer(
        _ sampleBuffer: CMSampleBuffer,
        with sampleBufferType: RPSampleBufferType
    ) {
        guard sampleBufferType == .video else { return }

        guard let pixelBuffer =
            CMSampleBufferGetImageBuffer(sampleBuffer) else {
            return
        }

        let image = CIImage(cvPixelBuffer: pixelBuffer)

        guard let jpegData = context.jpegRepresentation(
            of: image,
            colorSpace: CGColorSpaceCreateDeviceRGB(),
            options: [:]
        ) else {
            return
        }

        // Screen frame is ready for the ULTRON network sender.
        // Network transmission will be added after the extension
        // target and shared App Group are configured.
        NSLog("ULTRON: Captured frame: %d bytes", jpegData.count)
    }
}
