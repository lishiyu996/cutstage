import Foundation
import ImageIO
import Vision

struct Box: Encodable {
    let x: CGFloat
    let y: CGFloat
    let w: CGFloat
    let h: CGFloat

    init(_ rect: CGRect) {
        let bounds = rect.intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        let clipped = bounds.isNull ? CGRect.zero : bounds
        x = clipped.minX
        y = 1 - clipped.maxY
        w = clipped.width
        h = clipped.height
    }
}

struct Block: Encodable {
    let text: String
    let confidence: Float
    let box: Box
    let characterBoxes: [Box?]?
}

struct Recognition: Encodable {
    let width: Int
    let height: Int
    let blocks: [Block]
}

do {
    let arguments = Array(CommandLine.arguments.dropFirst())
    let includeDetails = arguments.count == 2 && arguments[1] == "--details"
    guard (arguments.count == 1 || includeDetails),
          let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: arguments[0]) as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        throw NSError(domain: "VisionOCR", code: 1, userInfo: [
            NSLocalizedDescriptionKey: "用法：vision-ocr <图片路径> [--details]。请提供可读取的图片。"
        ])
    }

    let request = VNRecognizeTextRequest()
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.recognitionLevel = .accurate
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])

    let blocks = (request.results ?? []).compactMap { observation -> Block? in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        let text = candidate.string
        let characterBoxes = includeDetails ? text.indices.map { index -> Box? in
            let range = index..<text.index(after: index)
            guard let rectangle = try? candidate.boundingBox(for: range) else { return nil }
            return Box(rectangle.boundingBox)
        } : nil
        return Block(text: text, confidence: candidate.confidence, box: Box(observation.boundingBox),
                     characterBoxes: characterBoxes)
    }

    let encoder = JSONEncoder()
    let output = includeDetails
        ? try encoder.encode(Recognition(width: image.width, height: image.height, blocks: blocks))
        : try encoder.encode(blocks)
    FileHandle.standardOutput.write(output)
    FileHandle.standardOutput.write(Data([10]))
} catch {
    FileHandle.standardError.write(Data("\(error.localizedDescription)\n".utf8))
    exit(1)
}
