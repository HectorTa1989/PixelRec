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
    dependencies: [
        .package(
            url: "https://github.com/qonversion/qonversion-ios-sdk.git",
            from: "6.0.0"
        ),
    ],
    targets: [
        .target(
            name: "PixelRec",
            dependencies: [
                .product(name: "Qonversion", package: "qonversion-ios-sdk"),
            ],
            path: "PixelRec"
        ),
        .testTarget(
            name: "PixelRecTests",
            dependencies: ["PixelRec"],
            path: "PixelRecTests"
        ),
    ]
)
