// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec iOS — Proprietary

import SwiftUI

/// DrawingAnnotationView — Transparent SwiftUI Canvas overlay for real-time annotation.
///
/// Sits over the recording UI in a ZStack.
/// Supports pen, highlighter, arrow, and eraser tools.
/// Mirrors Android DrawingAnnotationOverlay.kt.

struct AnnotationStroke: Identifiable {
    let id = UUID()
    var points: [CGPoint]
    var color: Color
    var lineWidth: CGFloat
    var alpha: Double
    var isArrow: Bool
}

enum DrawingTool: CaseIterable {
    case pen, highlighter, arrow, eraser

    var label: String {
        switch self {
        case .pen: return "Pen"
        case .highlighter: return "Highlight"
        case .arrow: return "Arrow"
        case .eraser: return "Eraser"
        }
    }

    var systemImage: String {
        switch self {
        case .pen: return "pencil"
        case .highlighter: return "highlighter"
        case .arrow: return "arrow.up.right"
        case .eraser: return "eraser"
        }
    }
}

struct DrawingAnnotationView: View {
    @State private var strokes: [AnnotationStroke] = []
    @State private var currentPoints: [CGPoint] = []
    @State private var selectedTool: DrawingTool = .pen
    @State private var selectedColor: Color = .red
    @State private var showColorPicker = false

    private let colorPalette: [Color] = [
        .red, .orange, .yellow, .green, .blue, .purple, .white, .black
    ]

    private var lineWidth: CGFloat {
        switch selectedTool {
        case .pen: return 3
        case .highlighter: return 14
        case .arrow: return 3
        case .eraser: return 24
        }
    }

    private var toolAlpha: Double {
        selectedTool == .highlighter ? 0.45 : 1.0
    }

    var body: some View {
        ZStack {
            // Full-screen drawing canvas
            Canvas { context, size in
                // Render committed strokes
                for stroke in strokes {
                    guard stroke.points.count >= 2 else { continue }
                    var path = Path()
                    path.move(to: stroke.points[0])
                    for pt in stroke.points.dropFirst() {
                        path.addLine(to: pt)
                    }
                    context.stroke(
                        path,
                        with: .color(stroke.color.opacity(stroke.alpha)),
                        style: StrokeStyle(lineWidth: stroke.lineWidth, lineCap: .round, lineJoin: .round)
                    )

                    // Arrowhead
                    if stroke.isArrow, let last = stroke.points.last, stroke.points.count >= 2 {
                        let prev = stroke.points[stroke.points.count - 2]
                        let angle = atan2(last.y - prev.y, last.x - prev.x)
                        let len: CGFloat = 18
                        let spread: CGFloat = 0.5
                        var arrow = Path()
                        arrow.move(to: last)
                        arrow.addLine(to: CGPoint(
                            x: last.x - len * cos(angle - spread),
                            y: last.y - len * sin(angle - spread)
                        ))
                        arrow.move(to: last)
                        arrow.addLine(to: CGPoint(
                            x: last.x - len * cos(angle + spread),
                            y: last.y - len * sin(angle + spread)
                        ))
                        context.stroke(arrow, with: .color(stroke.color.opacity(stroke.alpha)),
                                       style: StrokeStyle(lineWidth: stroke.lineWidth, lineCap: .round))
                    }
                }

                // In-progress stroke
                if currentPoints.count >= 2 {
                    var live = Path()
                    live.move(to: currentPoints[0])
                    for pt in currentPoints.dropFirst() { live.addLine(to: pt) }
                    context.stroke(
                        live,
                        with: .color(selectedColor.opacity(toolAlpha)),
                        style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round)
                    )
                }
            }
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        currentPoints.append(value.location)
                    }
                    .onEnded { _ in
                        if selectedTool == .eraser {
                            strokes = strokes.filter { stroke in
                                !stroke.points.contains { pt in
                                    currentPoints.contains { ep in
                                        hypot(ep.x - pt.x, ep.y - pt.y) < lineWidth
                                    }
                                }
                            }
                        } else {
                            strokes.append(AnnotationStroke(
                                points: currentPoints,
                                color: selectedColor,
                                lineWidth: lineWidth,
                                alpha: toolAlpha,
                                isArrow: selectedTool == .arrow
                            ))
                        }
                        currentPoints = []
                    }
            )

            // Annotation toolbar
            VStack {
                Spacer()

                VStack(spacing: 8) {
                    // Color picker
                    if showColorPicker {
                        HStack(spacing: 8) {
                            ForEach(colorPalette, id: \.self) { color in
                                Circle()
                                    .fill(color)
                                    .frame(width: 24, height: 24)
                                    .overlay(Circle().stroke(Color.white.opacity(0.4), lineWidth: 1))
                                    .onTapGesture {
                                        selectedColor = color
                                        showColorPicker = false
                                    }
                            }
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
                    }

                    // Main toolbar
                    HStack(spacing: 6) {
                        ForEach(DrawingTool.allCases, id: \.self) { tool in
                            Button {
                                selectedTool = tool
                            } label: {
                                Image(systemName: tool.systemImage)
                                    .font(.system(size: 14, weight: .medium))
                                    .foregroundStyle(.white)
                                    .frame(width: 34, height: 34)
                                    .background(selectedTool == tool ? Color.purple : Color.clear, in: RoundedRectangle(cornerRadius: 8))
                            }
                        }

                        Divider().frame(height: 24).opacity(0.3)

                        // Color swatch
                        Circle()
                            .fill(selectedColor)
                            .frame(width: 26, height: 26)
                            .overlay(Circle().stroke(.white.opacity(0.4), lineWidth: 1))
                            .onTapGesture { showColorPicker.toggle() }

                        // Undo
                        Button {
                            if !strokes.isEmpty { strokes.removeLast() }
                        } label: {
                            Image(systemName: "arrow.uturn.backward")
                                .font(.system(size: 14))
                                .foregroundStyle(.white)
                                .frame(width: 34, height: 34)
                        }

                        // Clear
                        Button {
                            strokes = []
                        } label: {
                            Image(systemName: "trash")
                                .font(.system(size: 14))
                                .foregroundStyle(.white)
                                .frame(width: 34, height: 34)
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 24))
                }
                .padding(.bottom, 32)
            }
        }
        .allowsHitTesting(true)
    }
}
