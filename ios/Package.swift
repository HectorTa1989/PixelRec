// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PixelRec",
    platforms: [
        .iOS(.v16),
    ],
    products: [
        .library(name: "PixelRec", targets: ["PixelRec"]),
    ],
    dependencies: [],
    targets: [
        .target(
            name: "PixelRec",
            dependencies: [],
            path: "PixelRec"
        ),
        .testTarget(
            name: "PixelRecTests",
            dependencies: ["PixelRec"],
            path: "PixelRecTests"
        ),
    ]
)
