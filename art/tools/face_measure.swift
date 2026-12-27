// 초상의 얼굴 위치 · 크기 재기 — macOS Vision (얼굴 + 랜드마크). 그림 밖으로 아무것도 보내지 않는다.
// build: swiftc -O art/tools/face_measure.swift -o <어딘가>/face_measure
// usage: face_measure a.webp b.jpg ...   → 한 줄에 하나씩 JSON (좌표는 0~1, 위가 0)
//   face: 얼굴 상자, eyeY: 두 눈 중심 높이, eyeX: 두 눈 가운데, eyeDist: 눈 사이 거리,
//   chinY: 얼굴 윤곽 가장 아래(턱), browY: 눈썹 높이, noseY, mouthY, yaw · roll (라디안), n: 찾은 얼굴 수
import Foundation
import Vision
import AppKit

func centroid(_ pts: [CGPoint]) -> CGPoint {
    let n = CGFloat(max(pts.count, 1))
    return CGPoint(x: pts.reduce(0) { $0 + $1.x } / n, y: pts.reduce(0) { $0 + $1.y } / n)
}

for path in CommandLine.arguments.dropFirst() {
    var out: [String: Any] = ["file": path]
    guard let img = NSImage(contentsOfFile: path),
          let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        out["error"] = "load"; print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!); continue
    }
    let W = CGFloat(cg.width), H = CGFloat(cg.height)
    out["w"] = cg.width; out["h"] = cg.height
    let req = VNDetectFaceLandmarksRequest()
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    try? handler.perform([req])
    let faces = (req.results ?? []).sorted { $0.boundingBox.width * $0.boundingBox.height > $1.boundingBox.width * $1.boundingBox.height }
    out["n"] = faces.count
    if let f = faces.first {
        let b = f.boundingBox
        out["face"] = [b.minX, 1 - b.maxY, b.width, b.height]
        out["conf"] = f.confidence
        if let y = f.yaw { out["yaw"] = y.doubleValue }
        if let r = f.roll { out["roll"] = r.doubleValue }
        let size = CGSize(width: W, height: H)
        func pts(_ r: VNFaceLandmarkRegion2D?) -> [CGPoint] { (r?.pointsInImage(imageSize: size) ?? []).map { CGPoint(x: $0.x / W, y: 1 - $0.y / H) } }
        if let lm = f.landmarks {
            let le = centroid(pts(lm.leftEye)), re = centroid(pts(lm.rightEye))
            if !pts(lm.leftEye).isEmpty && !pts(lm.rightEye).isEmpty {
                out["eyeY"] = (le.y + re.y) / 2; out["eyeX"] = (le.x + re.x) / 2
                out["eyeDist"] = hypot(le.x - re.x, (le.y - re.y) * H / W)
            }
            let contour = pts(lm.faceContour)
            if let chin = contour.max(by: { $0.y < $1.y }) { out["chinY"] = chin.y; out["chinX"] = chin.x }
            let brows = pts(lm.leftEyebrow) + pts(lm.rightEyebrow)
            if !brows.isEmpty { out["browY"] = centroid(brows).y }
            let nose = pts(lm.nose); if !nose.isEmpty { out["noseY"] = nose.map { $0.y }.max()! }
            let lips = pts(lm.outerLips); if !lips.isEmpty { out["mouthY"] = centroid(lips).y }
        }
    }
    print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
}
