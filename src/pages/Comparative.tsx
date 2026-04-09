import { useState, useRef, useEffect, useCallback } from "react";
import {
  computeMetrics,
  type BiomechanicsMetrics,
  type Landmark,
} from "../utils/biomechanics";
import { drawGeometricSkeleton, drawHandJoints } from "../utils/skeletonDraw";
import { useVideos } from "../context/VideoContext";

type Side = "practice" | "benchmark";

interface LocalVideoState {
  metrics: BiomechanicsMetrics;
  frameCount: number;
  processing: boolean;
}


const emptyMetrics: BiomechanicsMetrics = {
  aramandi: null, leftElbow: null, rightElbow: null,
  leftShoulder: null, rightShoulder: null,
  leftWristAngle: null, rightWristAngle: null,
  leftElbowY: null, rightElbowY: null,
};

interface HolisticRef {
  practice: any;
  benchmark: any;
}

function fmt(v: number | null) {
  return v !== null ? v.toFixed(1) + "°" : "—";
}

function delta(a: number | null, b: number | null): string {
  if (a === null || b === null) return "—";
  const d = a - b;
  return (d >= 0 ? "+" : "") + d.toFixed(1) + "°";
}

function deltaColor(a: number | null, b: number | null): string {
  if (a === null || b === null) return "text-muted-foreground";
  const d = Math.abs(a - b);
  if (d < 5)  return "text-green-400";
  if (d < 15) return "gold-text";
  return "text-red-400";
}

function statusLabel(a: number | null, b: number | null): string {
  if (a === null || b === null) return "—";
  const d = Math.abs(a - b);
  if (d < 5)  return "✓ Aligned";
  if (d < 15) return "△ Minor";
  return "✗ Divergent";
}

export default function Comparative() {
  const {
    practiceFile, setPracticeFile, practiceUrl, setPracticeUrl,
    benchmarkFile, setBenchmarkFile, benchmarkUrl, setBenchmarkUrl
  } = useVideos();

  const [practiceState, setPracticeState] = useState<LocalVideoState>({
    metrics: emptyMetrics, frameCount: 0, processing: false,
  });
  const [benchmarkState, setBenchmarkState] = useState<LocalVideoState>({
    metrics: emptyMetrics, frameCount: 0, processing: false,
  });
  const [holisticLoaded, setHolisticLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const practiceVideoRef   = useRef<HTMLVideoElement>(null);
  const practiceCanvasRef  = useRef<HTMLCanvasElement>(null);
  const benchmarkVideoRef  = useRef<HTMLVideoElement>(null);
  const benchmarkCanvasRef = useRef<HTMLCanvasElement>(null);
  const holisticRef = useRef<HolisticRef>({ practice: null, benchmark: null });
  const animRef = useRef<{ practice: number | null; benchmark: number | null }>({ practice: null, benchmark: null });

  const loadMediaPipe = useCallback(async () => {
    const scripts = [
      "https://cdn.jsdelivr.net/npm/@mediapipe/holistic/holistic.js",
      "https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js",
    ];

    for (const src of scripts) {
      if (!document.querySelector(`script[src="${src}"]`)) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = src;
          s.onload  = () => resolve();
          s.onerror = () => reject(new Error(`Failed to load ${src}`));
          document.head.appendChild(s);
        });
      }
    }

    const createH = () => {
      const h = new (window as any).Holistic({
        locateFile: (f: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${f}`,
      });
      h.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      return h;
    };

    holisticRef.current.practice  = createH();
    holisticRef.current.benchmark = createH();
    setHolisticLoaded(true);
  }, []);

  useEffect(() => {
    loadMediaPipe().catch(() => setLoadError(true));
    return () => {
      if (animRef.current.practice)  cancelAnimationFrame(animRef.current.practice);
      if (animRef.current.benchmark) cancelAnimationFrame(animRef.current.benchmark);
    };
  }, [loadMediaPipe]);

  useEffect(() => {
    if (holisticLoaded) {
      if (practiceUrl) setTimeout(() => setupHolistic("practice"), 300);
      if (benchmarkUrl) setTimeout(() => setupHolistic("benchmark"), 300);
    }
  }, [holisticLoaded]);

  const setupHolistic = (side: Side) => {
    const h         = holisticRef.current[side];
    const videoRef  = side === "practice" ? practiceVideoRef  : benchmarkVideoRef;
    const canvasRef = side === "practice" ? practiceCanvasRef : benchmarkCanvasRef;
    const setState  = side === "practice" ? setPracticeState  : setBenchmarkState;
    let frame = 0;

    h.onResults((results: any) => {
      const video  = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;

      canvas.width  = video.videoWidth  || 640;
      canvas.height = video.videoHeight || 360;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const pose      = results.poseLandmarks      as Landmark[] | undefined;
      const leftHand  = results.leftHandLandmarks  as Landmark[] | undefined;
      const rightHand = results.rightHandLandmarks as Landmark[] | undefined;

      if (pose) {
        drawGeometricSkeleton(ctx, pose, canvas.width, canvas.height);
        const m = computeMetrics(pose);
        setState((prev) => ({ ...prev, metrics: m, frameCount: frame }));
      }
      if (leftHand)  drawHandJoints(ctx, leftHand,  canvas.width, canvas.height, true);
      if (rightHand) drawHandJoints(ctx, rightHand, canvas.width, canvas.height, false);
      frame++;
    });

    const processLoop = async () => {
      const video = videoRef.current;
      if (!video || video.paused || video.ended) {
        setState((prev) => ({ ...prev, processing: false }));
        return;
      }
      await h.send({ image: video });
      animRef.current[side] = requestAnimationFrame(processLoop);
    };

    const video = videoRef.current;
    if (video) video.onplay = processLoop;
  };

  const handleFileSelect = (side: Side, f: File) => {
    if (animRef.current[side]) cancelAnimationFrame(animRef.current[side]!);
    const url = URL.createObjectURL(f);
    
    if (side === "practice") {
      if (practiceUrl) URL.revokeObjectURL(practiceUrl);
      setPracticeFile(f);
      setPracticeUrl(url);
      setPracticeState({ metrics: emptyMetrics, frameCount: 0, processing: false });
    } else {
      if (benchmarkUrl) URL.revokeObjectURL(benchmarkUrl);
      setBenchmarkFile(f);
      setBenchmarkUrl(url);
      setBenchmarkState({ metrics: emptyMetrics, frameCount: 0, processing: false });
    }
    
    if (holisticLoaded) setTimeout(() => setupHolistic(side), 300);
  };

  const pm = practiceState.metrics;
  const bm = benchmarkState.metrics;

  const rows: { label: string; key: keyof BiomechanicsMetrics }[] = [
    { label: "Aramandi Depth",      key: "aramandi" },
    { label: "Left Elbow Angle",    key: "leftElbow" },
    { label: "Right Elbow Angle",   key: "rightElbow" },
    { label: "Left Shoulder",       key: "leftShoulder" },
    { label: "Right Shoulder",      key: "rightShoulder" },
    { label: "L. Wrist Alignment",  key: "leftWristAngle" },
    { label: "R. Wrist Alignment",  key: "rightWristAngle" },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-screen-2xl mx-auto">
      {/* Header */}
      <div className="fade-in">
        <h2 className="text-2xl sm:text-3xl font-bold gradient-gold mb-1">Comparative Reconstruction</h2>
        <p className="text-sm text-muted-foreground">
          Upload two videos for side-by-side skeleton overlay and synchronized metric comparison
        </p>
      </div>

      {/* Status */}
      {loadError && (
        <div className="flag-alert rounded-xl p-3 text-sm text-red-400">
          ⚠ MediaPipe failed to load. Check your internet connection.
        </div>
      )}
      {!holisticLoaded && !loadError && (
        <div className="rounded-xl p-3 flex items-center gap-3 fade-in" style={{ background: "rgba(212,175,55,0.07)", border: "1px solid rgba(212,175,55,0.2)" }}>
          <div className="w-2.5 h-2.5 rounded-full pulse-dot flex-shrink-0" style={{ background: "#D4AF37" }} />
          <p className="text-sm gold-text">Loading MediaPipe engines…</p>
        </div>
      )}

      {/* Dual video panel */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(["practice", "benchmark"] as Side[]).map((side) => {
          const state     = side === "practice" ? practiceState : benchmarkState;
          const url       = side === "practice" ? practiceUrl : benchmarkUrl;
          const videoRef  = side === "practice" ? practiceVideoRef  : benchmarkVideoRef;
          const canvasRef = side === "practice" ? practiceCanvasRef : benchmarkCanvasRef;
          const label     = side === "practice" ? "Practice" : "Benchmark";
          const accent    = side === "practice" ? "#00CED1" : "#D4AF37";

          return (
            <div key={side} className="space-y-3">
              {/* Panel label */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: accent, boxShadow: `0 0 6px ${accent}` }} />
                  <h3 className="text-sm font-bold" style={{ color: accent }}>{label} Video</h3>
                </div>
                {state.processing && (
                  <span className="text-[10px] uppercase tracking-widest" style={{ color: accent }}>
                    Frame {state.frameCount}
                  </span>
                )}
              </div>

              {!url ? (
                <div
                  className="upload-zone h-48 sm:h-56 flex flex-col items-center justify-center gap-2 cursor-pointer"
                  onClick={() => document.getElementById(`input-${side}`)?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && document.getElementById(`input-${side}`)?.click()}
                >
                  <span className="text-3xl">🎬</span>
                  <p className="text-xs text-muted-foreground">Click to upload {label} video</p>
                  <input
                    id={`input-${side}`}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(side, f); }}
                  />
                </div>
              ) : (
                <div className="video-container" style={{ minHeight: 200 }}>
                  <video
                    ref={videoRef}
                    src={url}

                    controls
                    className="w-full block rounded-xl"
                    crossOrigin="anonymous"
                  />
                  <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Delta table */}
      <div className="metric-card rounded-xl overflow-hidden fade-in">
        <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-bold gold-text">Metric Comparison — Delta (Δ) Table</h3>
          <span className="text-[10px] text-muted-foreground uppercase tracking-widest">Live</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[480px]">
            <thead>
              <tr className="border-b border-border bg-muted/20">
                <th className="text-left px-4 sm:px-5 py-3 text-muted-foreground font-medium">Metric</th>
                <th className="text-center px-3 sm:px-4 py-3 teal-text font-medium">Practice</th>
                <th className="text-center px-3 sm:px-4 py-3 gold-text font-medium">Benchmark</th>
                <th className="text-center px-3 sm:px-4 py-3 text-muted-foreground font-medium">Δ Delta</th>
                <th className="text-center px-3 sm:px-4 py-3 text-muted-foreground font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ label, key }) => {
                const pVal = pm[key] as number | null;
                const bVal = bm[key] as number | null;

                return (
                  <tr key={key} className="border-b border-border/40 hover:bg-muted/20 transition-colors">
                    <td className="px-4 sm:px-5 py-3 text-foreground font-medium">{label}</td>
                    <td className="px-3 sm:px-4 py-3 text-center teal-text">{fmt(pVal)}</td>
                    <td className="px-3 sm:px-4 py-3 text-center gold-text">{fmt(bVal)}</td>
                    <td className={`px-3 sm:px-4 py-3 text-center font-semibold ${deltaColor(pVal, bVal)}`}>
                      {delta(pVal, bVal)}
                    </td>
                    <td className={`px-3 sm:px-4 py-3 text-center ${deltaColor(pVal, bVal)}`}>
                      {statusLabel(pVal, bVal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Play both videos simultaneously for synchronized metric tracking. The table updates in real time as frames are analyzed.
      </p>
    </div>
  );
}
