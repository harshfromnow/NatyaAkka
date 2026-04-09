import type { Landmark } from "./biomechanics";

const POSE_CONNECTIONS: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [24, 26], [26, 28], [27, 29], [28, 30], [29, 31],
  [30, 32], [15, 17], [15, 19], [15, 21], [16, 18],
  [16, 20], [16, 22],
];

export function drawGeometricSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark[],
  width: number,
  height: number
) {
  if (!landmarks || landmarks.length === 0) return;

  ctx.save();

  // Draw connections (cyan lines)
  ctx.strokeStyle = "#00CED1";
  ctx.lineWidth = 2.5;
  ctx.shadowColor = "#00CED1";
  ctx.shadowBlur = 6;

  for (const [start, end] of POSE_CONNECTIONS) {
    const a = landmarks[start];
    const b = landmarks[end];
    if (!a || !b) continue;
    if ((a.visibility ?? 1) < 0.3 || (b.visibility ?? 1) < 0.3) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
    ctx.stroke();
  }

  // Draw pose joints (gold dots)
  ctx.shadowColor = "#D4AF37";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#D4AF37";
  for (const lm of landmarks) {
    if ((lm.visibility ?? 1) < 0.3) continue;
    ctx.beginPath();
    ctx.arc(lm.x * width, lm.y * height, 4, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.restore();
}

export function drawHandJoints(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark[],
  width: number,
  height: number,
  isLeft: boolean
) {
  if (!landmarks || landmarks.length === 0) return;

  const HAND_CONNECTIONS: [number, number][] = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [5,9],[9,10],[10,11],[11,12],
    [9,13],[13,14],[14,15],[15,16],
    [13,17],[17,18],[18,19],[19,20],[0,17],
  ];

  ctx.save();

  ctx.strokeStyle = isLeft ? "#FF6B6B" : "#FF4444";
  ctx.lineWidth = 1.5;
  ctx.shadowColor = "#FF4444";
  ctx.shadowBlur = 4;

  for (const [s, e] of HAND_CONNECTIONS) {
    const a = landmarks[s];
    const b = landmarks[e];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
    ctx.stroke();
  }

  ctx.fillStyle = "#FF4444";
  ctx.shadowColor = "#FF4444";
  ctx.shadowBlur = 6;
  for (const lm of landmarks) {
    ctx.beginPath();
    ctx.arc(lm.x * width, lm.y * height, 3, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.restore();
}

export function drawAngleAnnotation(
  ctx: CanvasRenderingContext2D,
  landmark: Landmark,
  angle: number,
  label: string,
  width: number,
  height: number
) {
  const x = landmark.x * width;
  const y = landmark.y * height;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.strokeStyle = "#D4AF37";
  ctx.lineWidth = 1;
  const w = 80, h = 28;
  ctx.beginPath();
  ctx.roundRect(x + 8, y - 14, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#D4AF37";
  ctx.font = "bold 10px Inter, sans-serif";
  ctx.fillText(`${label}: ${angle.toFixed(1)}°`, x + 12, y + 2);
  ctx.restore();
}
