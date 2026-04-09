export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export function angleBetweenThreePoints(
  a: Landmark,
  b: Landmark,
  c: Landmark
): number {
  const radians =
    Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) angle = 360 - angle;
  return angle;
}

export interface BiomechanicsMetrics {
  aramandi: number | null;
  leftElbow: number | null;
  rightElbow: number | null;
  leftShoulder: number | null;
  rightShoulder: number | null;
  leftWristAngle: number | null;
  rightWristAngle: number | null;
  leftElbowY: number | null;
  rightElbowY: number | null;
}

export function computeMetrics(
  poseLandmarks: Landmark[] | null | undefined
): BiomechanicsMetrics {
  const empty: BiomechanicsMetrics = {
    aramandi: null,
    leftElbow: null,
    rightElbow: null,
    leftShoulder: null,
    rightShoulder: null,
    leftWristAngle: null,
    rightWristAngle: null,
    leftElbowY: null,
    rightElbowY: null,
  };

  if (!poseLandmarks || poseLandmarks.length < 33) return empty;

  const lm = poseLandmarks;
  // MediaPipe Pose landmark indices
  const LEFT_HIP = 23, RIGHT_HIP = 24;
  const LEFT_KNEE = 25, RIGHT_KNEE = 26;
  const LEFT_ANKLE = 27, RIGHT_ANKLE = 28;
  const LEFT_SHOULDER = 11, RIGHT_SHOULDER = 12;
  const LEFT_ELBOW = 13, RIGHT_ELBOW = 14;
  const LEFT_WRIST = 15, RIGHT_WRIST = 16;

  const aramandi =
    (angleBetweenThreePoints(lm[LEFT_HIP], lm[LEFT_KNEE], lm[LEFT_ANKLE]) +
      angleBetweenThreePoints(lm[RIGHT_HIP], lm[RIGHT_KNEE], lm[RIGHT_ANKLE])) /
    2;

  const leftElbow = angleBetweenThreePoints(
    lm[LEFT_SHOULDER], lm[LEFT_ELBOW], lm[LEFT_WRIST]
  );
  const rightElbow = angleBetweenThreePoints(
    lm[RIGHT_SHOULDER], lm[RIGHT_ELBOW], lm[RIGHT_WRIST]
  );
  const leftShoulder = angleBetweenThreePoints(
    lm[LEFT_HIP], lm[LEFT_SHOULDER], lm[LEFT_ELBOW]
  );
  const rightShoulder = angleBetweenThreePoints(
    lm[RIGHT_HIP], lm[RIGHT_SHOULDER], lm[RIGHT_ELBOW]
  );
  const leftWristAngle = angleBetweenThreePoints(
    lm[LEFT_ELBOW], lm[LEFT_WRIST], { x: lm[LEFT_WRIST].x + 0.1, y: lm[LEFT_WRIST].y }
  );
  const rightWristAngle = angleBetweenThreePoints(
    lm[RIGHT_ELBOW], lm[RIGHT_WRIST], { x: lm[RIGHT_WRIST].x - 0.1, y: lm[RIGHT_WRIST].y }
  );

  return {
    aramandi,
    leftElbow,
    rightElbow,
    leftShoulder,
    rightShoulder,
    leftWristAngle,
    rightWristAngle,
    leftElbowY: lm[LEFT_ELBOW]?.y ?? null,
    rightElbowY: lm[RIGHT_ELBOW]?.y ?? null,
  };
}

export function scoreAramandi(angle: number | null): number {
  if (angle === null) return 0;
  // Ideal Aramandi: deep plie, ~90° at knees
  // Score 100 if angle ~90, lower if too high (standing) or too acute
  const ideal = 90;
  const diff = Math.abs(angle - ideal);
  return Math.max(0, 100 - diff * 1.2);
}

export function scoreArmSymmetry(left: number | null, right: number | null): number {
  if (left === null || right === null) return 0;
  const diff = Math.abs(left - right);
  if (diff > 30) return 0;
  return Math.max(0, 100 - diff * 3);
}

export function scoreWristAlignment(angle: number | null): number {
  if (angle === null) return 0;
  const diff = Math.abs(angle - 180);
  return Math.max(0, 100 - diff * 2);
}

export function computeOverallScore(metrics: BiomechanicsMetrics): number {
  const s1 = scoreAramandi(metrics.aramandi);
  const s2 = scoreArmSymmetry(metrics.leftElbow, metrics.rightElbow);
  const s3 = scoreWristAlignment(metrics.leftWristAngle);
  const s4 = scoreWristAlignment(metrics.rightWristAngle);
  return Math.round((s1 * 0.35 + s2 * 0.3 + s3 * 0.175 + s4 * 0.175));
}

export function detectFootworkPeaks(yValues: number[]): number[] {
  const peaks: number[] = [];
  for (let i = 1; i < yValues.length - 1; i++) {
    if (yValues[i] < yValues[i - 1] && yValues[i] < yValues[i + 1]) {
      peaks.push(i);
    }
  }
  return peaks;
}

export function computeBPM(peaks: number[], fps: number): number {
  if (peaks.length < 2) return 0;
  const intervals = [];
  for (let i = 1; i < peaks.length; i++) {
    intervals.push((peaks[i] - peaks[i - 1]) / fps);
  }
  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  return avgInterval > 0 ? Math.round(60 / avgInterval) : 0;
}
