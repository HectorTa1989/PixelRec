import XCTest

final class PaywallScreenshotTests: XCTestCase {
    func testPaywallScreenshot() {
        let app = XCUIApplication()
        app.launchArguments = ["--review-screenshot"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Unlock PixRec Pro"].waitForExistence(timeout: 15))

        let screenshot = XCUIScreen.main.screenshot()
        let output = ProcessInfo.processInfo.environment["PAYWALL_SCREENSHOT_PATH"]
            ?? "/tmp/Paywall-Review.png"
        do {
            try screenshot.pngRepresentation.write(to: URL(fileURLWithPath: output), options: .atomic)
            XCTAssertTrue(FileManager.default.fileExists(atPath: output))
        } catch {
            XCTFail("Could not write paywall screenshot: \(error.localizedDescription)")
        }
    }
}
