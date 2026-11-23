import XCTest

final class PaywallScreenshotTests: XCTestCase {
    func testPaywallScreenshot() {
        let app = XCUIApplication()
        app.launchArguments = ["--review-screenshot"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Unlock PixRec Pro"].waitForExistence(timeout: 15))

        let screenshot = XCUIScreen.main.screenshot()
        let output = ProcessInfo.processInfo.environment["PAYWALL_SCREENSHOT_PATH"]
            ?? "Paywall-Review.png"
        try? screenshot.pngRepresentation.write(to: URL(fileURLWithPath: output))
    }
}
